import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { abrirDocumentoDoPedido } from "@/lib/pedido/documento-guardado";
import { guardarLeitura, type TipoLeitura } from "@/lib/pedido/leituras-dados";

type Leitura = { ok: true; leitura: object } | { ok: false; message: string };

/** Além disso, a espera passaria do limite da página. */
export const MAXIMO_DE_LEITURAS = 6;

/**
 * Lê documentos do pedido ao mesmo tempo e guarda cada leitura. Devolve o que
 * não deu certo, em frases que começam pelo nome do documento.
 */
export async function lerEGuardarDocumentos(
  { supabase, pedidoId, tipo, usuarioId }: { supabase: SupabaseClient; pedidoId: number; tipo: TipoLeitura; usuarioId: string | null },
  documentos: readonly { anexoId: number; nome: string }[],
  ler: (documento: { conteudo: Blob; nome: string }) => Promise<Leitura>,
): Promise<string[]> {
  const falhas = await Promise.all(
    documentos.map(async ({ anexoId, nome }) => {
      const documento = await abrirDocumentoDoPedido(supabase, pedidoId, anexoId);
      const lido = documento.ok ? await ler(documento) : documento;
      if (!lido.ok) return `${nome}: ${lido.message}`;
      return (await guardarLeitura(tipo, anexoId, lido.leitura, usuarioId)) ? null : `${nome}: a leitura não foi guardada. Tente de novo.`;
    }),
  );
  return falhas.filter((falha) => falha !== null);
}
