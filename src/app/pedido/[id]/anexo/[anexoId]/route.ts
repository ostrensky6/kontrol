import type { NextRequest } from "next/server";
import { redirecionarParaArquivo, textoSimples } from "@/lib/supabase/abrir-arquivo";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Relatório de 27/11/2026, bug 2: "Abrir arquivo" abria um link assinado
 * gerado quando a página do pedido foi montada, válido por uma hora. Depois
 * disso o Supabase respondia "InvalidJWT: exp claim timestamp check failed".
 * Agora o link é gerado no clique, por esta rota, e vale só o tempo de abrir.
 * A leitura do anexo passa pela permissão de quem clica (RLS).
 */
const FALHA = "Não foi possível abrir o arquivo agora. Volte ao pedido e tente de novo.";

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string; anexoId: string }> },
) {
  const { id, anexoId } = await ctx.params;
  const pedidoId = Number(id);
  const anexoNumero = Number(anexoId);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0 || !Number.isInteger(anexoNumero) || anexoNumero <= 0) {
    return textoSimples("Documento não encontrado.", 404);
  }

  const supabase = await createClientUntyped();
  const { data: anexo, error: anexoError } = await supabase
    .from("pedidos_internos_anexos")
    .select("storage_bucket, storage_path, arquivo_nome")
    .eq("id", anexoNumero)
    .eq("pedido_interno_id", pedidoId)
    .maybeSingle();
  if (anexoError) return textoSimples(FALHA, 502);
  const linha = anexo as { storage_bucket: string | null; storage_path: string | null; arquivo_nome: string | null } | null;
  if (!linha?.storage_bucket || !linha.storage_path) {
    return textoSimples("Documento não encontrado, ou seu perfil não pode abri-lo.", 404);
  }

  return redirecionarParaArquivo(
    request,
    supabase,
    { bucket: linha.storage_bucket, path: linha.storage_path, nome: linha.arquivo_nome },
    FALHA,
  );
}
