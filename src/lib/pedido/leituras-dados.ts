import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { registrarErro } from "@/lib/monitoramento/erros";
import { clienteServico } from "@/lib/supabase/servico";

/** O que já foi lido de cada documento do pedido (0199). Quem vê o pedido vê a leitura; só o servidor grava. */
export type TipoLeitura = "orcamento" | "nota_fiscal";
export type LeituraDoDocumento = { anexoId: number; dados: unknown; lidaEm: string | null };

/** Null quando o banco não respondeu: a tela avisa em vez de dizer que nada foi lido. */
export async function lerLeituras(supabase: SupabaseClient, tipo: TipoLeitura, anexoIds: readonly number[]): Promise<LeituraDoDocumento[] | null> {
  if (!anexoIds.length) return [];
  const { data, error } = await supabase
    .from("pedidos_internos_leituras")
    .select("anexo_id, dados, lida_em")
    .eq("tipo", tipo)
    .in("anexo_id", [...anexoIds]);
  if (error) return null;
  return (data ?? []).map((linha) => ({ anexoId: Number(linha.anexo_id), dados: linha.dados, lidaEm: linha.lida_em ?? null }));
}

/** Guarda ou troca a leitura. Quem chama já conferiu que a pessoa vê o documento e pode usar a IA. */
export async function guardarLeitura(tipo: TipoLeitura, anexoId: number, dados: object, usuarioId: string | null): Promise<boolean> {
  const supabase = await clienteServico();
  const { error } = await supabase
    .from("pedidos_internos_leituras")
    .upsert({ anexo_id: anexoId, tipo, dados, lida_em: new Date().toISOString(), lida_por: usuarioId }, { onConflict: "anexo_id,tipo" });
  if (error) await registrarErro({ origem: "banco", mensagem: `Leitura do documento não guardada: ${error.message}`, codigo: error.code ?? null });
  return !error;
}
