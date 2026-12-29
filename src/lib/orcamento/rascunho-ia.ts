import { lista, objeto, texto, textoLido, textosLidos, type EsquemaIa } from "@/lib/ia/esquema";
import { docDeTextoPlano, type DocTexto } from "./texto-rico";

/**
 * Rascunho da descrição da proposta. Para a IA vão só os nomes das análises do
 * catálogo e o número de amostras. Cliente, projeto, título e valores nunca vão.
 */
export type AnaliseDoRascunho = { nome: string; amostras: number };

export const ESQUEMA_RASCUNHO: EsquemaIa = {
  nome: "rascunho_proposta",
  schema: objeto({
    apresentacao: texto("um parágrafo de 40 a 80 palavras: o que será analisado e para que serve"),
    etapas: lista({ type: "string" }, "3 a 6 etapas do trabalho no laboratório, uma frase curta cada, na ordem"),
    entrega: texto("uma frase: o que o cliente recebe no fim"),
  }),
};

export const INSTRUCOES_RASCUNHO = `Você escreve a descrição técnica de propostas de um laboratório brasileiro de genética ambiental, em português claro, para um cliente que não é da área.
Use só as análises listadas. Explique em palavras simples o que cada uma mostra.
Não escreva preço, prazo, norma, marca, equipamento, porcentagem, garantia de resultado, nome de cliente, nome de lugar nem origem da amostra: nada disso foi informado.
O único número permitido é o de amostras, copiado como está, além dos que fazem parte do nome da análise.
Escreva de forma impessoal ("serão analisadas"). Sem títulos, sem lacunas para preencher.`;

/** Soma as amostras de cada análise. Código fora do catálogo ou sem quantidade não entra. */
export function analisesDoRascunho(
  itens: readonly { codigo_analise: string | null; n_amostras: number | string | null }[],
  nomes: ReadonlyMap<string, string>,
): AnaliseDoRascunho[] {
  const amostras = new Map<string, number>();
  for (const { codigo_analise: codigo, n_amostras: quantidade } of itens) {
    const nome = codigo && nomes.get(codigo);
    if (nome && Number(quantidade) > 0) amostras.set(nome, (amostras.get(nome) ?? 0) + Number(quantidade));
  }
  return [...amostras].map(([nome, total]) => ({ nome, amostras: total }));
}

export function mensagemRascunho(analises: readonly AnaliseDoRascunho[]): string {
  return `Análises contratadas:\n${analises.map(({ nome, amostras }) => `- ${nome}: ${amostras} ${amostras === 1 ? "amostra" : "amostras"}`).join("\n")}`;
}

/** Números do texto que não estão no que foi enviado: a pessoa confere antes de salvar. */
function numerosDeFora(escrito: string, enviado: string): string[] {
  const conhecidos = new Set(enviado.match(/\d+/g));
  return [...new Set(escrito.match(/\d+/g))].filter((numero) => !conhecidos.has(numero));
}

export type Rascunho = { texto: DocTexto; conferir: string[] };

/** Null quando a resposta veio sem a apresentação ou sem as etapas. */
export function interpretarRascunho(dados: Record<string, unknown>, analises: readonly AnaliseDoRascunho[]): Rascunho | null {
  const apresentacao = textoLido(dados.apresentacao, 1_500);
  const etapas = textosLidos(dados.etapas, 300).map((etapa) => etapa.replace(/^(?:[-•]|\d+[.)])\s*/, "")).slice(0, 8);
  const entrega = textoLido(dados.entrega, 500);
  const documento = docDeTextoPlano([apresentacao, etapas.map((etapa) => `- ${etapa}`).join("\n"), entrega].filter(Boolean).join("\n\n"));
  if (!apresentacao || !etapas.length || !documento) return null;
  return { texto: documento, conferir: numerosDeFora([apresentacao, ...etapas, entrega].join(" "), mensagemRascunho(analises)) };
}
