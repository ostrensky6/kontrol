import "server-only";
import type { Leitura } from "@/lib/supabase/leitura";
import { createClient } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/auth/roles";

export type Entidade =
  | "orcamento"
  | "orcamento_projeto"
  | "orcamento_final"
  | "orcamento_fundos"
  | "orcamento_parametros"
  | "orcamento_template"
  | "orcamento_catalogo"
  | "pedido_compra"
  | "pedido_interno";

/** Registra uma transição de status na linha do tempo (quem/quando). */
export async function registrarEvento(
  entidade: Entidade,
  entidadeId: number,
  de: string | null,
  para: string,
  observacao?: string | null,
) {
  const supabase = await createClient();
  const u = await usuarioAtual();
  await supabase.from("eventos_status").insert({
    entidade,
    entidade_id: entidadeId,
    de_status: de,
    para_status: para,
    usuario: u?.email ?? null,
    observacao: observacao ?? null,
  });
}

/** Lê a linha do tempo de uma entidade (mais recente primeiro). */
export async function listarEventos(entidade: Entidade, entidadeId: number, leitura: Leitura) {
  const supabase = await createClient();
  const { data } = await leitura.de("histórico", supabase
    .from("eventos_status")
    .select("id, de_status, para_status, usuario, observacao, criado_em")
    .eq("entidade", entidade)
    .eq("entidade_id", entidadeId)
    .order("criado_em", { ascending: false }));
  return data ?? [];
}
