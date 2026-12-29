import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { mensagemDoBanco } from "@/lib/erros";
import { semLinhasAfetadas } from "@/lib/supabase/escrita";
import type { LinhaPatrimonio, PlanoPatrimonios, UnidadePatrimonio } from "@/lib/equipamentos/patrimonios";

/** Unidades ativas do equipamento, na ordem em que foram cadastradas. */
export async function lerUnidadesPatrimonio(
  supabase: SupabaseClient,
  equipamentoId: number,
): Promise<{ unidades: UnidadePatrimonio[]; erro: string | null }> {
  const { data, error } = await supabase
    .from("equipamento_unidades")
    .select("id, codigo_patrimonio, numero_serie")
    .eq("equipamento_id", equipamentoId)
    .eq("ativo", true)
    .order("id");
  if (error) return { unidades: [], erro: mensagemDoBanco(error) };
  return { unidades: (data ?? []) as UnidadePatrimonio[], erro: null };
}

/**
 * O número do patrimônio é único no laboratório inteiro (regra do banco). Diz
 * de qual equipamento é a unidade que já usa um dos números informados.
 */
export async function conflitoPatrimonio(supabase: SupabaseClient, linhas: readonly LinhaPatrimonio[]): Promise<string | null> {
  const comNumero = linhas.filter((linha) => linha.codigo.trim() !== "");
  if (comNumero.length === 0) return null;
  const { data, error } = await supabase
    .from("equipamento_unidades")
    .select("id, codigo_patrimonio, descricao, equipamentos(nome)")
    .in("codigo_patrimonio", comNumero.map((linha) => linha.codigo));
  if (error) return mensagemDoBanco(error);
  type Achado = { id: number; codigo_patrimonio: string | null; descricao?: string | null; equipamentos: { nome: string | null } | { nome: string | null }[] | null };
  for (const achado of (data ?? []) as unknown as Achado[]) {
    const dona = comNumero.find((linha) => linha.codigo === achado.codigo_patrimonio);
    // a própria unidade, que já tinha esse número, não é conflito
    if (!dona || dona.unidadeId === Number(achado.id)) continue;
    const equipamento = Array.isArray(achado.equipamentos) ? achado.equipamentos[0] : achado.equipamentos;
    const nome = achado.descricao || equipamento?.nome;
    return `O número ${achado.codigo_patrimonio} já está em outra unidade${nome ? ` (${nome})` : ""}.`;
  }
  return null;
}

/** Grava o plano: troca os números das unidades e cria uma unidade para cada número novo. */
export async function gravarPatrimonios(
  supabase: SupabaseClient,
  equipamentoId: number,
  plano: PlanoPatrimonios,
): Promise<string | null> {
  for (const troca of plano.atualizar) {
    const { data, error } = await supabase
      .from("equipamento_unidades")
      .update({ codigo_patrimonio: troca.codigo })
      .eq("id", troca.id)
      .eq("equipamento_id", equipamentoId)
      .select("id");
    if (error) return mensagemDoBanco(error);
    // o RLS recusa sem erro (0 linhas)
    if (semLinhasAfetadas(data)) return "seu perfil não pode alterar as unidades do equipamento";
  }
  if (plano.inserir.length > 0) {
    const { data, error } = await supabase
      .from("equipamento_unidades")
      // `ativo` é o padrão do banco, escrito aqui porque é por ele que o cadastro lê as unidades
      .insert(plano.inserir.map((codigo) => ({ equipamento_id: equipamentoId, codigo_patrimonio: codigo, ativo: true })))
      .select("id");
    if (error) return mensagemDoBanco(error);
    if (semLinhasAfetadas(data)) return "seu perfil não pode cadastrar unidades do equipamento";
  }
  return null;
}
