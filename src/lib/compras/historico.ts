import { formatDate, formatPeriodo } from "@/lib/formatters";
import { quantos } from "@/lib/plural";

/**
 * Apagar o histórico de compras (Antonio, 29/12/2026): tudo ou um período. As
 * contas daqui decidem o que a tela mostra e manda apagar; quem apaga, copia e
 * confere é o banco (0201).
 *
 * Um "processo" é o que só sai junto: o pedido, a compra ligada a ele e a
 * compra que nasceu de uma pendência dela.
 */
export type ProcessoCompra = {
  chave: string;
  /** dia em que o pedido foi aberto (aaaa-mm-dd, Brasília); na compra sem pedido, o da solicitação */
  data: string | null;
  /** pedido concluído ou cancelado e compra recebida ou cancelada */
  encerrado: boolean;
  pedidos: { id: number; titulo: string | null; status: string }[];
  compras: { id: number; status: string; fornecedor: string | null }[];
  solicitante: string | null;
  projeto: string | null;
  documentos: number;
  /** lotes que entraram no estoque por este processo (continuam lá) */
  lotes: number;
};

export type EscopoHistorico = {
  tudo: boolean;
  de: string;
  ate: string;
  incluirAndamento: boolean;
};

export type ResumoHistorico = {
  processos: number;
  pedidos: number;
  compras: number;
  emAndamento: number;
  documentos: number;
  lotes: number;
  de: string | null;
  ate: string | null;
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;
export const PALAVRA_DE_CONFIRMACAO = "APAGAR";

type Linha = Record<string, unknown>;
const texto = (valor: unknown) => (typeof valor === "string" && valor.trim() ? valor : null);
const inteiro = (valor: unknown) => (Number.isSafeInteger(Number(valor)) ? Number(valor) : 0);
const lista = (valor: unknown): Linha[] => (Array.isArray(valor) ? (valor as Linha[]) : []);

/** Resposta de `previa_historico_compras()` no formato da tela. */
export function lerProcessos(resposta: unknown): ProcessoCompra[] {
  return lista(resposta).map((linha) => ({
    chave: String(linha.chave),
    data: texto(linha.data),
    encerrado: linha.encerrado === true,
    pedidos: lista(linha.pedidos).map((p) => ({ id: inteiro(p.id), titulo: texto(p.titulo), status: String(p.status) })),
    compras: lista(linha.compras).map((c) => ({ id: inteiro(c.id), status: String(c.status), fornecedor: texto(c.fornecedor) })),
    solicitante: texto(linha.solicitante),
    projeto: texto(linha.projeto),
    documentos: inteiro(linha.documentos),
    lotes: inteiro(linha.lotes),
  }));
}

/** O que falta no período escolhido, ou null quando dá para seguir. */
export function problemaDoPeriodo(escopo: Pick<EscopoHistorico, "tudo" | "de" | "ate">): string | null {
  if (escopo.tudo) return null;
  if (!escopo.de && !escopo.ate) return "Escolha a data inicial, a final ou as duas.";
  if ((escopo.de && !DIA.test(escopo.de)) || (escopo.ate && !DIA.test(escopo.ate))) return "Confira as datas do período.";
  if (escopo.de && escopo.ate && escopo.de > escopo.ate) return "A data final vem antes da inicial.";
  return null;
}

/** Processos do período (ou todos), encerrados e em andamento. Os dois dias das pontas entram. */
export function processosDoPeriodo(processos: ProcessoCompra[], escopo: Pick<EscopoHistorico, "tudo" | "de" | "ate">) {
  if (escopo.tudo) return processos;
  if (problemaDoPeriodo(escopo)) return [];
  return processos.filter(
    (p) => p.data !== null && (!escopo.de || p.data >= escopo.de) && (!escopo.ate || p.data <= escopo.ate),
  );
}

export function resumirProcessos(processos: ProcessoCompra[]): ResumoHistorico {
  const datas = processos.flatMap((p) => (p.data ? [p.data] : [])).sort();
  const soma = (conta: (p: ProcessoCompra) => number) => processos.reduce((total, p) => total + conta(p), 0);
  return {
    processos: processos.length,
    pedidos: soma((p) => p.pedidos.length),
    compras: soma((p) => p.compras.length),
    emAndamento: processos.filter((p) => !p.encerrado).length,
    documentos: soma((p) => p.documentos),
    lotes: soma((p) => p.lotes),
    de: datas[0] ?? null,
    ate: datas.at(-1) ?? null,
  };
}

/** "12 pedidos e 9 compras", "1 pedido", "2 compras". */
export function quantosSaem({ pedidos, compras }: { pedidos: number; compras: number }): string {
  const partes = [pedidos > 0 && quantos(pedidos, "pedido"), compras > 0 && quantos(compras, "compra")].filter(Boolean);
  return partes.join(" e ") || "nada";
}

/** "de 03/08/2026 a 28/12/2026" ou "de 03/08/2026", pelas datas do que vai sair. */
export function periodoDoResumo({ de, ate }: Pick<ResumoHistorico, "de" | "ate">): string {
  if (!de || !ate) return "";
  return de === ate ? `de ${formatDate(de)}` : `de ${formatPeriodo(de, ate)}`;
}

/** "3 lotes dessas compras continuam no estoque." */
export function fraseDosLotes(lotes: number): string {
  if (lotes === 0) return "Nada disso entrou no estoque.";
  return lotes === 1
    ? "1 lote que veio dessas compras continua no estoque."
    : `${lotes} lotes que vieram dessas compras continuam no estoque.`;
}

/** Período escolhido numa limpeza já feita: "Todo o período", "Desde 01/08/2026", "Até 30/09/2026" ou os dois dias. */
export function rotuloDoPeriodo(de: string | null, ate: string | null): string {
  if (!de && !ate) return "Todo o período";
  if (!ate) return `Desde ${formatDate(de)}`;
  if (!de) return `Até ${formatDate(ate)}`;
  return formatPeriodo(de, ate);
}

export type LoteDeExclusao = { pedidos: number[]; compras: number[] };

/**
 * O banco dá 8 segundos por chamada; centenas de processos de uma vez passariam
 * disso. Cada parte leva processos inteiros e é uma limpeza completa, com a
 * própria cópia.
 */
export const PROCESSOS_POR_CHAMADA = 200;

export function emPartes(processos: LoteDeExclusao[], tamanho = PROCESSOS_POR_CHAMADA): LoteDeExclusao[] {
  const partes: LoteDeExclusao[] = [];
  for (let i = 0; i < processos.length; i += tamanho) {
    const parte = processos.slice(i, i + tamanho);
    partes.push({ pedidos: parte.flatMap((p) => p.pedidos), compras: parte.flatMap((p) => p.compras) });
  }
  return partes;
}

/** O que a tela manda no formulário: só os números de cada processo marcado. */
export function paraFormulario(processos: ProcessoCompra[]): string {
  return JSON.stringify(processos.map((p) => [p.pedidos.map((x) => x.id), p.compras.map((x) => x.id)]));
}

/** Lê de volta o que veio do formulário; qualquer coisa fora do formato devolve null. */
export function doFormulario(valor: unknown): LoteDeExclusao[] | null {
  if (typeof valor !== "string") return null;
  try {
    const lido: unknown = JSON.parse(valor);
    if (!Array.isArray(lido)) return null;
    const ids = (parte: unknown): parte is number[] =>
      Array.isArray(parte) && parte.every((id) => Number.isSafeInteger(id) && (id as number) > 0);
    const processos: LoteDeExclusao[] = [];
    for (const item of lido) {
      if (!Array.isArray(item) || !ids(item[0]) || !ids(item[1]) || item[0].length + item[1].length === 0) return null;
      processos.push({ pedidos: item[0], compras: item[1] });
    }
    return processos;
  } catch {
    return null;
  }
}
