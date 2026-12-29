import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { ItemComparado } from "@/lib/pedido/linhas-do-documento";
import { itensParaComparar } from "@/lib/pedido/itens-comparados";

export async function lerItensDoPedido(supabase: SupabaseClient, pedidoId: number): Promise<{ data: ItemComparado[]; error: { message: string } | null }> {
  const { data, error } = await supabase
    .from("pedidos_internos_itens")
    .select("id, especificacao, quantidade, quantidade_em, conteudo_embalagem, unidade, insumos(especificacao, unidade, tipo_embalagem)")
    .eq("pedido_interno_id", pedidoId)
    .order("id");
  return { data: itensParaComparar((data ?? []) as unknown as Parameters<typeof itensParaComparar>[0]), error };
}
