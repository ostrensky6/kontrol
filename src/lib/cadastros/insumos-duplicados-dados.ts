import type { SupabaseClient } from "@supabase/supabase-js";

import type { InsumoComparavel } from "@/lib/cadastros/insumos-duplicados";

export type ParConferido = { a: InsumoComparavel; b: InsumoComparavel };

/** Insumos ativos e os pares já conferidos como diferentes. Null quando a leitura falhou. */
export async function lerInsumosParaComparar(supabase: SupabaseClient): Promise<{ insumos: InsumoComparavel[]; distintos: ParConferido[] } | null> {
  const [insumos, pares] = await Promise.all([
    supabase.from("insumos").select("id, especificacao, nome_item, fabricante, codigo_fabricante, quantidade_embalagem, unidade").eq("ativo", true).order("especificacao"),
    supabase.from("insumos_pares_distintos").select("insumo_a, insumo_b").order("marcado_em", { ascending: false }),
  ]);
  if (insumos.error || pares.error) return null;
  const lista = (insumos.data ?? []) as InsumoComparavel[];
  const porId = new Map(lista.map((insumo) => [insumo.id, insumo]));
  const distintos = ((pares.data ?? []) as { insumo_a: number; insumo_b: number }[]).flatMap((par) => {
    const [a, b] = [porId.get(par.insumo_a), porId.get(par.insumo_b)];
    return a && b ? [{ a, b }] : [];
  });
  return { insumos: lista, distintos };
}
