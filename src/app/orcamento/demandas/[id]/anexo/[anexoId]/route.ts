import type { NextRequest } from "next/server";
import { redirecionarParaArquivo, textoSimples } from "@/lib/supabase/abrir-arquivo";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FALHA = "Não foi possível abrir o arquivo agora. Volte ao orçamento e tente de novo.";

/** Abre um anexo dos custos do projeto. A leitura passa pela permissão de quem clica (RLS). */
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; anexoId: string }> },
) {
  const { id, anexoId } = await ctx.params;
  const demandaId = Number(id);
  const anexoNumero = Number(anexoId);
  if (!Number.isInteger(demandaId) || demandaId <= 0 || !Number.isInteger(anexoNumero) || anexoNumero <= 0) {
    return textoSimples("Anexo não encontrado.", 404);
  }

  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("orcamento_projeto_anexos")
    .select("path, nome_arquivo, orcamento_projetos!inner(demanda_id)")
    .eq("id", anexoNumero)
    .eq("orcamento_projetos.demanda_id", demandaId)
    .maybeSingle();
  if (error) return textoSimples(FALHA, 502);
  const anexo = data as { path: string | null; nome_arquivo: string | null } | null;
  if (!anexo?.path) return textoSimples("Anexo não encontrado, ou seu perfil não pode abri-lo.", 404);

  return redirecionarParaArquivo(
    request,
    supabase,
    { bucket: "orcamento-anexos", path: anexo.path, nome: anexo.nome_arquivo },
    FALHA,
  );
}
