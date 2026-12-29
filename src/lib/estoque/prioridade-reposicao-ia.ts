import { formatDate } from "@/lib/formatters";
import { objeto, texto, type EsquemaIa } from "@/lib/ia/esquema";
import { textosDaPrioridade, type PrioridadeReposicao } from "./prioridade-reposicao";

const MAXIMO_NO_RESUMO = 15;

export const ESQUEMA_PRIORIDADE: EsquemaIa = {
  nome: "prioridade_reposicao",
  schema: objeto({ resumo: texto("um parágrafo de 40 a 90 palavras") }),
};

export const INSTRUCOES_PRIORIDADE = `Você ajuda quem compra os insumos de um laboratório brasileiro de genética ambiental, em português claro e direto.
A lista já está na ordem de urgência e com as contas feitas. Escreva um parágrafo dizendo o que pedir primeiro, o que pode ir no mesmo pedido e o que deve ser usado antes de vencer.
Copie nomes, quantidades e datas exatamente como estão na lista. Não calcule, não some, não conte itens e não cite número que não esteja nela.
Não invente causa, preço nem fornecedor.`;

export function fatosDaPrioridade(lista: readonly PrioridadeReposicao[], hoje: string): string {
  const linhas = lista.slice(0, MAXIMO_NO_RESUMO).map((item) => {
    const { pedir, acaba, vence } = textosDaPrioridade(item, hoje);
    return `- ${[item.especificacao, pedir, acaba, vence].filter(Boolean).join("; ")}`;
  });
  return `Hoje: ${formatDate(hoje)}\n${linhas.join("\n")}`;
}
