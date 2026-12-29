import { criarModeloBens } from "@/lib/equipamentos/bens-planilha";
import { lerContextoBens } from "@/lib/equipamentos/bens-banco";
import { respostaXlsx } from "@/lib/equipamentos/resposta-xlsx";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Planilha padrão em branco, com as listas de projetos, locais e proprietários de hoje. */
export async function GET() {
  const { contexto, erro } = await lerContextoBens(await createClientUntyped());
  if (erro) return new Response(erro, { status: 500 });
  return respostaXlsx(criarModeloBens(contexto.listas), "modelo-bens-patrimoniais.xlsx");
}
