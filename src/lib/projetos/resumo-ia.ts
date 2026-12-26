import { formatCurrency, formatDate, formatPercent } from "@/lib/formatters";
import { objeto, texto, textoLido, type EsquemaIa } from "@/lib/ia/esquema";
import { etapaDoPedido, etapaEmAndamento } from "@/lib/pedido/etapas";
import type { DadosDoPainel } from "./painel-leitura";
import { comprometidoPorMes, numerosPorProjeto, pedidosPorEtapa, prazoDecorrido, usoDoPrevisto } from "./painel";

/**
 * Resumo do projeto em um parágrafo. A IA recebe os números já calculados e
 * escritos como no painel, com o projeto pelo código; não faz conta. O texto
 * que trouxer um número fora dos dados é descartado.
 */
export const ESQUEMA_RESUMO: EsquemaIa = {
  nome: "resumo_projeto",
  schema: objeto({ resumo: texto("um parágrafo de 40 a 90 palavras") }),
};

export const INSTRUCOES_RESUMO = `Você escreve o resumo de um projeto para quem o coordena, num laboratório brasileiro de genética ambiental, em português claro e direto.
Um parágrafo: como está o gasto em relação ao custo previsto e ao prazo, onde estão os pedidos em andamento e o que merece atenção, se houver.
Copie valores, percentuais e datas exatamente como estão nos dados. Não calcule, não arredonde e não cite número que não esteja nos dados.
Não explique causas nem dê recomendações: os dados não as mostram. Chame-o de "o projeto", sem o código.`;

export type ProjetoDoResumo = { id: number; situacao: string; encerrado: boolean; data_inicio: string | null; data_fim: string | null };

/** Os mesmos números do painel do projeto, um por linha. */
export function fatosDoProjeto(projeto: ProjetoDoResumo, dados: DadosDoPainel, hoje: string): string {
  const numeros = numerosPorProjeto(dados.propostas, dados.lancamentos, dados.consumos).get(projeto.id);
  const { orcado = 0, custoPrevisto = 0, propostas = 0, comprometido = 0, consumido = 0 } = numeros ?? {};
  const uso = usoDoPrevisto({ custoPrevisto, comprometido });
  const prazo = projeto.encerrado ? null : prazoDecorrido(projeto.data_inicio, projeto.data_fim, hoje);
  const saldo = custoPrevisto - comprometido;
  const andamento = dados.pedidos.filter((pedido) => etapaEmAndamento(etapaDoPedido(pedido)));
  const etapas = pedidosPorEtapa(andamento).filter((etapa) => etapa.total > 0);
  const meses = comprometidoPorMes(dados.lancamentos, hoje, 6).filter((mes) => mes.valor > 0);
  const linhas: [string, string | null][] = [
    ["Projeto", `P-${projeto.id}`],
    ["Situação", projeto.situacao],
    ["Hoje", formatDate(hoje)],
    ["Início", projeto.data_inicio && formatDate(projeto.data_inicio)],
    ["Fim", projeto.data_fim && formatDate(projeto.data_fim)],
    ["Prazo decorrido", prazo === null ? null : formatPercent(prazo * 100, 0)],
    ["Propostas aprovadas", String(propostas)],
    ["Orçado (aprovado)", formatCurrency(orcado)],
    ["Custo previsto", formatCurrency(custoPrevisto)],
    ["Comprometido em pedidos e compras", formatCurrency(comprometido)],
    ["Parte do custo previsto já comprometida", uso === null ? null : formatPercent(uso * 100, 0)],
    [saldo < 0 ? "Comprometido acima do previsto em" : "Saldo do previsto", custoPrevisto > 0 ? formatCurrency(Math.abs(saldo)) : null],
    ["Consumido do estoque", formatCurrency(consumido)],
    ["Pedidos em andamento", String(andamento.length)],
    ["Em cada etapa", etapas.map((etapa) => `${etapa.rotulo}: ${etapa.total}`).join("; ") || null],
    ["Comprometido por mês", meses.map((mes) => `${mes.rotulo}: ${formatCurrency(mes.valor)}`).join("; ") || null],
  ];
  return linhas.flatMap(([rotulo, valor]) => (valor ? [`${rotulo}: ${valor}`] : [])).join("\n");
}

/** "R$ 10,00", "26%", "nov/26" e "26" são coisas diferentes: o número vai com o que diz o que ele é. */
const numerosDe = (valor: string) =>
  (valor.match(/(?:R\$\s*|\p{L}{3}\/)?\d+(?:[.,/]\d+)*(?:\s*%)?/gu) ?? []).map((numero) => numero.replace(/\s/g, "").toLowerCase());

/** O parágrafo, ou null se veio vazio ou com algum número que não está nos dados. */
export function interpretarResumo(dados: Record<string, unknown>, fatos: string): string | null {
  const resumo = textoLido(dados.resumo, 1_500);
  const conhecidos = new Set(numerosDe(fatos));
  return resumo && numerosDe(resumo).every((numero) => conhecidos.has(numero)) ? resumo : null;
}
