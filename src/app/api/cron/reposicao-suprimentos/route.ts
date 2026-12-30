import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { dispatchPendingNotificationEmails } from "@/lib/notifications/email";
import { gerarResumoSemanal, type ClienteResumo } from "@/lib/notifications/resumo-semanal";
import { registrarErro } from "@/lib/monitoramento/erros";

const ROTA = "/api/cron/reposicao-suprimentos";

const mensagemDe = (erro: unknown) => (erro instanceof Error ? erro.message : "falha");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return Response.json(
      { ok: false, error: "Missing Supabase environment variables" },
      { status: 500 },
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  // As três partes são independentes: a falha de uma fica em Erros do app e não
  // impede as outras (antes, reposição com erro deixava o dia sem nenhum e-mail).
  const falhas: string[] = [];
  const registrarFalha = async (parte: string, mensagem: string) => {
    falhas.push(mensagem);
    await registrarErro({ origem: "servidor", rota: ROTA, mensagem: `${parte}: ${mensagem}` });
  };

  const { data, error } = await supabase.rpc("gerar_reposicao_automatica");
  if (error) await registrarFalha("Reposição automática", error.message);

  // Segunda-feira: resumo da semana para Coordenador ou acima (vai junto no e-mail abaixo).
  let resumoSemanal: { gerado: boolean; motivo?: string };
  try {
    resumoSemanal = await gerarResumoSemanal(supabase as unknown as ClienteResumo);
  } catch (erro) {
    resumoSemanal = { gerado: false, motivo: mensagemDe(erro) };
    await registrarFalha("Resumo da semana", mensagemDe(erro));
  }

  let email: Awaited<ReturnType<typeof dispatchPendingNotificationEmails>> | null = null;
  try {
    email = await dispatchPendingNotificationEmails(
      supabase as unknown as Parameters<typeof dispatchPendingNotificationEmails>[0],
    );
  } catch (erro) {
    await registrarFalha("Envio de e-mails", mensagemDe(erro));
  }

  revalidatePath("/");
  revalidatePath("/suprimentos");
  revalidatePath("/compras");
  revalidatePath("/estoque");
  revalidatePath("/estoque/situacao");
  revalidatePath("/notificacoes");

  return Response.json(
    {
      ok: falhas.length === 0,
      ...(falhas.length > 0 ? { error: falhas.join("; ") } : {}),
      job: "reposicao-suprimentos",
      executed_at: new Date().toISOString(),
      result: data ?? null,
      resumo_semanal: resumoSemanal,
      email,
    },
    { status: falhas.length === 0 ? 200 : 500 },
  );
}
