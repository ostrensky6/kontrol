import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { mensagemDoBanco } from "@/lib/erros";
import {
  COLUNAS_BEM,
  valoresEmUso,
  type BemPatrimonial,
  type CatalogosBem,
  type LinhaBemBanco,
  type Nomeado,
} from "@/lib/equipamentos/bens";
import type { ItemImportacao } from "@/lib/equipamentos/bens-importacao";
import type { ListasBens } from "@/lib/equipamentos/bens-planilha";
import { semLinhasAfetadas } from "@/lib/supabase/escrita";
import { lerTudo } from "@/lib/supabase/ler-tudo";

type Falha = { message: string; code?: string } | null;

/** A base inteira, na ordem de cadastro (a view junta nome, projeto e local). */
export function lerBens(supabase: SupabaseClient): Promise<{ data: BemPatrimonial[]; error: Falha }> {
  return lerTudo<BemPatrimonial>((de, ate) => supabase.from("v_patrimonio_bens").select(COLUNAS_BEM).order("id").range(de, ate));
}

/** Tabela com `id` e `nome`, em ordem alfabética. */
export async function lerNomes(
  supabase: SupabaseClient,
  tabela: "projetos" | "locais" | "equipamentos" | "tecnicos",
): Promise<{ data: Nomeado[]; error: Falha }> {
  const { data, error } = await lerTudo<{ id: number | string; nome: string | null }>((de, ate) =>
    supabase.from(tabela).select("id, nome").order("nome").order("id").range(de, ate),
  );
  return { data: data.map((item) => ({ id: Number(item.id), nome: item.nome ?? "" })), error };
}

export type ContextoBens = { bens: BemPatrimonial[]; catalogos: CatalogosBem; listas: ListasBens };

/**
 * Tudo o que a tela, a conferência, o modelo e a exportação precisam. A tela
 * mostra o que veio e avisa o que faltou (`falhas`); quem grava ou gera arquivo
 * para em qualquer falha (`erro`).
 */
export async function lerContextoBens(
  supabase: SupabaseClient,
): Promise<{ contexto: ContextoBens; falhas: { rotulo: string; erro: Falha }[]; erro: string | null }> {
  const [bens, projetos, locais, equipamentos, tecnicos] = await Promise.all([
    lerBens(supabase),
    lerNomes(supabase, "projetos"),
    lerNomes(supabase, "locais"),
    lerNomes(supabase, "equipamentos"),
    lerNomes(supabase, "tecnicos"),
  ]);
  const falhas = [
    { rotulo: "bens", erro: bens.error },
    { rotulo: "projetos", erro: projetos.error },
    { rotulo: "locais", erro: locais.error },
    { rotulo: "equipamentos", erro: equipamentos.error },
    { rotulo: "técnicos", erro: tecnicos.error },
  ].filter((leitura) => leitura.erro);
  const proprietarios = valoresEmUso(bens.data.map((bem) => bem.proprietario));
  return {
    falhas,
    erro: falhas.length > 0 ? mensagemDoBanco(falhas[0].erro, "Não foi possível ler os bens do Kontrol. Tente de novo.") : null,
    contexto: {
      bens: bens.data,
      catalogos: { projetos: projetos.data, locais: locais.data, equipamentos: equipamentos.data, proprietarios },
      listas: {
        projetos: projetos.data,
        locais: locais.data,
        proprietarios,
        tipos: valoresEmUso(bens.data.map((bem) => bem.tipo_bem)),
        // quem já guarda algum bem e a equipe cadastrada em Técnicos
        responsaveis: valoresEmUso([...bens.data.map((bem) => bem.responsavel_guarda), ...tecnicos.data.map((tecnico) => tecnico.nome)]),
      },
    },
  };
}

const SEM_PERMISSAO = "seu perfil não pode alterar os bens";

/** Uma mudança por bem; o RLS recusa sem erro (0 linhas). */
export async function atualizarBem(supabase: SupabaseClient, id: number, valores: Partial<LinhaBemBanco>): Promise<string | null> {
  if (Object.keys(valores).length === 0) return null;
  const { data, error } = await supabase.from("equipamento_unidades").update(valores).eq("id", id).select("id");
  if (error) return mensagemDoBanco(error);
  return semLinhasAfetadas(data) ? SEM_PERMISSAO : null;
}

/** Os bens novos entram num comando só: ou entram todos, ou nenhum. */
export async function inserirBens(supabase: SupabaseClient, linhas: Partial<LinhaBemBanco>[]): Promise<{ ids: number[]; erro: string | null }> {
  if (linhas.length === 0) return { ids: [], erro: null };
  const { data, error } = await supabase
    .from("equipamento_unidades")
    // `ativo` é o padrão do banco, escrito aqui porque é por ele que o cadastro lê as unidades
    .insert(linhas.map((linha) => ({ ...linha, ativo: true })))
    .select("id");
  if (error) return { ids: [], erro: mensagemDoBanco(error) };
  if (semLinhasAfetadas(data)) return { ids: [], erro: SEM_PERMISSAO };
  return { ids: (data as { id: number }[]).map((item) => Number(item.id)), erro: null };
}

const POR_VEZ = 10;

/** Atualiza os bens que já existem, alguns por vez. Devolve o que não deu certo, por linha. */
export async function atualizarBens(supabase: SupabaseClient, itens: readonly ItemImportacao[]): Promise<{ feitos: number; erros: string[] }> {
  const erros: string[] = [];
  let feitos = 0;
  for (let inicio = 0; inicio < itens.length; inicio += POR_VEZ) {
    const lote = itens.slice(inicio, inicio + POR_VEZ);
    const respostas = await Promise.all(lote.map((item) => atualizarBem(supabase, Number(item.id), item.gravar ?? {})));
    respostas.forEach((erro, indice) => {
      if (erro) erros.push(`Linha ${lote[indice].linha}: ${erro}`);
      else feitos += 1;
    });
  }
  return { feitos, erros };
}
