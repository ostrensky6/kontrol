/**
 * Cálculos do painel de Projetos (pedido de Antonio em 05/12/2026: a aba
 * Projetos vira um painel com orçamento, compras e consumo de cada projeto).
 *
 * Três valores, sempre os mesmos na visão geral e no projeto aberto:
 * - Custo previsto: custo técnico das propostas aprovadas em vigor
 *   (laboratório + custos do projeto), sem impostos nem margem.
 * - Comprometido: o que já se pediu para o projeto. Pedido com cotação
 *   escolhida vale a cotação; sem cotação, o orçamento prévio. Compra com
 *   fornecedor que não nasceu de um pedido entra pela estimativa dos itens.
 *   Pedido e compra cancelados não entram; a compra que nasceu de um pedido
 *   não conta duas vezes.
 * - Consumido do estoque: o que os planejamentos do projeto já baixaram do
 *   estoque, pelo custo do lote (ou do insumo, quando o lote não tem custo).
 *
 * O app não guarda o valor pago na nota fiscal: o "comprometido" é a melhor
 * leitura do gasto que existe hoje.
 */

import { ETAPAS_PEDIDO, etapaDoPedido, type EtapaAtivaId } from "@/lib/pedido/etapas";

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export type PedidoDoPainel = {
  id: number;
  projeto_id: number | null;
  status: string | null;
  natureza?: string | null;
  aprovacao_area_em?: string | null;
  pedido_compra_id?: number | null;
  orcamento_previo_total?: number | string | null;
  criado_em?: string | null;
  itens?: { quantidade: unknown; orcamento_previo: unknown }[] | null;
};

export type CompraDoPainel = {
  id: number;
  projeto_id: number | null;
  status: string | null;
  data_solicitacao?: string | null;
  itens?: { quantidade: unknown; custo_unitario_estimado: unknown }[] | null;
};

export type PropostaDoPainel = {
  projeto_id: number | null;
  total_final: unknown;
  total_laboratorio_custo: unknown;
  total_projeto_custo: unknown;
};

export type ConsumoDoPainel = {
  projeto_id: number | null;
  insumo_id: number;
  insumo: string;
  quantidade_consumida: unknown;
  /** custo do lote; quando falta, o custo do cadastro do insumo */
  custo_unitario: unknown;
};

/** Valor de um pedido: a cotação escolhida ou, sem ela, o orçamento prévio. */
export function valorDoPedido(
  pedido: PedidoDoPainel,
  cotacaoEscolhida: number | null | undefined,
): { valor: number; fonte: "cotacao" | "previo" } {
  if (cotacaoEscolhida != null && Number.isFinite(cotacaoEscolhida)) {
    return { valor: cotacaoEscolhida, fonte: "cotacao" };
  }
  const pelosItens = (pedido.itens ?? []).reduce((a, it) => a + num(it.quantidade) * num(it.orcamento_previo), 0);
  const total = pedido.orcamento_previo_total != null ? num(pedido.orcamento_previo_total) : 0;
  return { valor: total > 0 ? total : pelosItens, fonte: "previo" };
}

export function valorDaCompra(compra: CompraDoPainel): number {
  return (compra.itens ?? []).reduce((a, it) => a + num(it.quantidade) * num(it.custo_unitario_estimado), 0);
}

export const pedidoCancelado = (p: PedidoDoPainel) => etapaDoPedido(p) === "cancelado";

/** Uma linha de gasto: de um pedido ou de uma compra avulsa, com data e valor. */
export type LancamentoComprometido = {
  projeto_id: number;
  origem: "pedido" | "compra";
  id: number;
  data: string | null;
  valor: number;
  fonte: "cotacao" | "previo" | "estimativa";
};

/**
 * Tudo o que está comprometido, sem contar duas vezes: compra que nasceu de
 * pedido fica de fora (o pedido já conta). Cancelados não entram.
 */
export function lancamentosComprometidos(
  pedidos: PedidoDoPainel[],
  compras: CompraDoPainel[],
  cotacaoPorPedido: Map<number, number>,
): LancamentoComprometido[] {
  const comprasDePedido = new Set(pedidos.map((p) => p.pedido_compra_id).filter((id): id is number => id != null));
  const linhas: LancamentoComprometido[] = [];
  for (const p of pedidos) {
    if (p.projeto_id == null || pedidoCancelado(p)) continue;
    const { valor, fonte } = valorDoPedido(p, cotacaoPorPedido.get(p.id));
    linhas.push({ projeto_id: p.projeto_id, origem: "pedido", id: p.id, data: p.criado_em ?? null, valor, fonte });
  }
  for (const c of compras) {
    if (c.projeto_id == null || c.status === "cancelado" || comprasDePedido.has(c.id)) continue;
    linhas.push({
      projeto_id: c.projeto_id,
      origem: "compra",
      id: c.id,
      data: c.data_solicitacao ?? null,
      valor: valorDaCompra(c),
      fonte: "estimativa",
    });
  }
  return linhas;
}

export type NumerosDoProjeto = {
  orcado: number;
  custoPrevisto: number;
  propostas: number;
  comprometido: number;
  consumido: number;
};

/** Os números de cada projeto, pelo id. */
export function numerosPorProjeto(
  propostas: PropostaDoPainel[],
  lancamentos: LancamentoComprometido[],
  consumos: ConsumoDoPainel[],
): Map<number, NumerosDoProjeto> {
  const m = new Map<number, NumerosDoProjeto>();
  const de = (id: number) => {
    let n = m.get(id);
    if (!n) {
      n = { orcado: 0, custoPrevisto: 0, propostas: 0, comprometido: 0, consumido: 0 };
      m.set(id, n);
    }
    return n;
  };
  for (const p of propostas) {
    if (p.projeto_id == null) continue;
    const n = de(p.projeto_id);
    n.orcado += num(p.total_final);
    n.custoPrevisto += num(p.total_laboratorio_custo) + num(p.total_projeto_custo);
    n.propostas += 1;
  }
  for (const l of lancamentos) de(l.projeto_id).comprometido += l.valor;
  for (const c of consumos) {
    if (c.projeto_id == null) continue;
    de(c.projeto_id).consumido += num(c.quantidade_consumida) * num(c.custo_unitario);
  }
  return m;
}

/** Parte do custo previsto já comprometida (0 a 1+); null sem custo previsto. */
export function usoDoPrevisto(n: Pick<NumerosDoProjeto, "custoPrevisto" | "comprometido">): number | null {
  if (n.custoPrevisto <= 0) return null;
  return n.comprometido / n.custoPrevisto;
}

/** Parte do prazo do projeto que já passou (0 a 1); null sem as duas datas. */
export function prazoDecorrido(inicio: string | null | undefined, fim: string | null | undefined, hoje: string): number | null {
  if (!inicio || !fim) return null;
  const i = Date.parse(inicio);
  const f = Date.parse(fim);
  const h = Date.parse(hoje);
  if (!Number.isFinite(i) || !Number.isFinite(f) || !Number.isFinite(h) || f <= i) return null;
  return Math.min(1, Math.max(0, (h - i) / (f - i)));
}

/** Pedidos em andamento em cada etapa do fluxo, na ordem das etapas. */
export function pedidosPorEtapa(pedidos: PedidoDoPainel[]): { etapa: EtapaAtivaId; rotulo: string; total: number }[] {
  const contagem = new Map<string, number>();
  for (const p of pedidos) {
    const e = etapaDoPedido(p);
    contagem.set(e, (contagem.get(e) ?? 0) + 1);
  }
  return ETAPAS_PEDIDO.map((e) => ({ etapa: e.id, rotulo: e.rotulo, total: contagem.get(e.id) ?? 0 }));
}

/** Comprometido por mês (AAAA-MM), dos últimos `meses` meses até o mês de `hoje`, com os meses vazios. */
export function comprometidoPorMes(
  lancamentos: LancamentoComprometido[],
  hoje: string,
  meses = 12,
): { mes: string; rotulo: string; valor: number }[] {
  const [ano, mes] = hoje.slice(0, 7).split("-").map(Number);
  const lista: { mes: string; rotulo: string; valor: number }[] = [];
  const NOMES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  for (let k = meses - 1; k >= 0; k -= 1) {
    const d = new Date(Date.UTC(ano, mes - 1 - k, 1));
    const chave = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    lista.push({ mes: chave, rotulo: `${NOMES[d.getUTCMonth()]}/${String(d.getUTCFullYear()).slice(2)}`, valor: 0 });
  }
  const porMes = new Map(lista.map((l) => [l.mes, l]));
  for (const l of lancamentos) {
    const linha = l.data ? porMes.get(l.data.slice(0, 7)) : undefined;
    if (linha) linha.valor += l.valor;
  }
  return lista;
}

/** Os insumos que mais custaram no consumo do estoque, do maior para o menor. */
export function insumosMaisCaros(consumos: ConsumoDoPainel[], limite = 10): { insumo: string; valor: number }[] {
  const m = new Map<number, { insumo: string; valor: number }>();
  for (const c of consumos) {
    const valor = num(c.quantidade_consumida) * num(c.custo_unitario);
    if (valor <= 0) continue;
    const atual = m.get(c.insumo_id) ?? { insumo: c.insumo, valor: 0 };
    atual.valor += valor;
    m.set(c.insumo_id, atual);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor).slice(0, limite);
}
