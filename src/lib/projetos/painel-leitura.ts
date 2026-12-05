import "server-only";

import type { createClient } from "@/lib/supabase/server";
import type { Leitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import {
  lancamentosComprometidos,
  type CompraDoPainel,
  type ConsumoDoPainel,
  type LancamentoComprometido,
  type PedidoDoPainel,
  type PropostaDoPainel,
} from "./painel";

const SEL_PEDIDOS =
  "id, projeto_id, status, natureza, aprovacao_area_em, pedido_compra_id, orcamento_previo_total, criado_em, pedidos_internos_itens(quantidade, orcamento_previo)";
const SEL_COMPRAS =
  "id, projeto_id, status, data_solicitacao, pedidos_compra_itens!pedidos_compra_itens_pedido_id_fkey(quantidade, custo_unitario_estimado)";
const SEL_PROPOSTAS = "projeto_id, total_final, total_laboratorio_custo, total_projeto_custo";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type DadosDoPainel = {
  pedidos: PedidoDoPainel[];
  compras: CompraDoPainel[];
  propostas: PropostaDoPainel[];
  consumos: ConsumoDoPainel[];
  lancamentos: LancamentoComprometido[];
};

/**
 * Lê só o que o app já registra (pedido de Antonio em 05/12/2026: o painel
 * apresenta o que existe, sem pedir dado novo). Com `projetoId`, só daquele
 * projeto; sem ele, de todos os projetos.
 */
export async function lerDadosDoPainel(
  supabase: Supabase,
  leitura: Leitura,
  projetoId?: number,
): Promise<DadosDoPainel> {
  // com projeto: só ele; sem projeto: tudo o que tem projeto
  const umProjeto = projetoId ?? -1;
  const todos = projetoId == null;

  const [pedidosR, comprasR, propostasR, planosR] = await Promise.all([
    leitura.de("pedidos", lerTudo<Record<string, unknown>>((de, ate) =>
      (todos
        ? supabase.from("pedidos_internos").select(SEL_PEDIDOS).not("projeto_id", "is", null)
        : supabase.from("pedidos_internos").select(SEL_PEDIDOS).eq("projeto_id", umProjeto))
        .order("id")
        .range(de, ate),
    )),
    leitura.de("compras", lerTudo<Record<string, unknown>>((de, ate) =>
      (todos
        ? supabase.from("pedidos_compra").select(SEL_COMPRAS).not("projeto_id", "is", null)
        : supabase.from("pedidos_compra").select(SEL_COMPRAS).eq("projeto_id", umProjeto))
        .order("id")
        .range(de, ate),
    )),
    leitura.de("propostas aprovadas", todos
      ? supabase.from("v_proposta_aprovada_vigente").select(SEL_PROPOSTAS).not("projeto_id", "is", null)
      : supabase.from("v_proposta_aprovada_vigente").select(SEL_PROPOSTAS).eq("projeto_id", umProjeto)),
    leitura.de("planejamentos", todos
      ? supabase.from("planejamento").select("id, projeto_id").not("projeto_id", "is", null)
      : supabase.from("planejamento").select("id, projeto_id").eq("projeto_id", umProjeto)),
  ]);

  const pedidos: PedidoDoPainel[] = (pedidosR.data ?? []).map((p) => ({
    id: Number(p.id),
    projeto_id: p.projeto_id == null ? null : Number(p.projeto_id),
    status: (p.status as string | null) ?? null,
    natureza: (p.natureza as string | null) ?? null,
    aprovacao_area_em: (p.aprovacao_area_em as string | null) ?? null,
    pedido_compra_id: p.pedido_compra_id == null ? null : Number(p.pedido_compra_id),
    orcamento_previo_total: p.orcamento_previo_total as number | null,
    criado_em: (p.criado_em as string | null) ?? null,
    itens: (p.pedidos_internos_itens as PedidoDoPainel["itens"]) ?? [],
  }));
  const compras: CompraDoPainel[] = (comprasR.data ?? []).map((c) => ({
    id: Number(c.id),
    projeto_id: c.projeto_id == null ? null : Number(c.projeto_id),
    status: (c.status as string | null) ?? null,
    data_solicitacao: (c.data_solicitacao as string | null) ?? null,
    itens: (c.pedidos_compra_itens as CompraDoPainel["itens"]) ?? [],
  }));
  const propostas = (propostasR.data ?? []) as PropostaDoPainel[];

  // cotação escolhida de cada pedido (0189/0190): o valor que a compra vai ter
  const idsPedidos = pedidos.map((p) => p.id);
  const cotacaoPorPedido = new Map<number, number>();
  for (let i = 0; i < idsPedidos.length; i += 300) {
    const { data } = await leitura.de("cotações", supabase
      .from("pedidos_internos_cotacoes")
      .select("pedido_interno_id, valor_total")
      .eq("escolhida", true)
      .in("pedido_interno_id", idsPedidos.slice(i, i + 300)));
    for (const c of data ?? []) {
      if (c.valor_total != null) cotacaoPorPedido.set(Number(c.pedido_interno_id), Number(c.valor_total));
    }
  }

  // consumo do estoque: o que os planejamentos do projeto já baixaram
  const projetoDoPlano = new Map(
    ((planosR.data ?? []) as { id: number; projeto_id: number | null }[]).map((p) => [Number(p.id), p.projeto_id]),
  );
  const idsPlanos = [...projetoDoPlano.keys()];
  const reservas: { planejamento_id: number; insumo_id: number; lote_id: number | null; quantidade_consumida: unknown }[] = [];
  for (let i = 0; i < idsPlanos.length; i += 300) {
    const { data } = await leitura.de("consumo do estoque", lerTudo<(typeof reservas)[number]>((de, ate) =>
      supabase
        .from("reservas_estoque")
        .select("id, planejamento_id, insumo_id, lote_id, quantidade_consumida")
        .in("planejamento_id", idsPlanos.slice(i, i + 300))
        .gt("quantidade_consumida", 0)
        .order("id")
        .range(de, ate),
    ));
    reservas.push(...(data ?? []));
  }
  const idsLotes = [...new Set(reservas.map((r) => r.lote_id).filter((id): id is number => id != null))];
  const idsInsumos = [...new Set(reservas.map((r) => Number(r.insumo_id)))];
  const custoDoLote = new Map<number, number | null>();
  const insumoInfo = new Map<number, { nome: string; custo: number | null }>();
  for (let i = 0; i < idsLotes.length; i += 300) {
    const { data } = await leitura.de("lotes", supabase
      .from("lotes_estoque")
      .select("id, custo_unitario")
      .in("id", idsLotes.slice(i, i + 300)));
    for (const l of data ?? []) custoDoLote.set(Number(l.id), l.custo_unitario == null ? null : Number(l.custo_unitario));
  }
  for (let i = 0; i < idsInsumos.length; i += 300) {
    const { data } = await leitura.de("insumos", supabase
      .from("insumos")
      .select("id, especificacao, nome_item, custo_unitario")
      .in("id", idsInsumos.slice(i, i + 300)));
    for (const ins of data ?? []) {
      insumoInfo.set(Number(ins.id), {
        nome: ins.nome_item || ins.especificacao || `Insumo ${ins.id}`,
        custo: ins.custo_unitario == null ? null : Number(ins.custo_unitario),
      });
    }
  }
  const consumos: ConsumoDoPainel[] = reservas.map((r) => {
    const info = insumoInfo.get(Number(r.insumo_id));
    const doLote = r.lote_id != null ? custoDoLote.get(r.lote_id) : null;
    return {
      projeto_id: projetoDoPlano.get(Number(r.planejamento_id)) ?? null,
      insumo_id: Number(r.insumo_id),
      insumo: info?.nome ?? `Insumo ${r.insumo_id}`,
      quantidade_consumida: r.quantidade_consumida,
      custo_unitario: doLote ?? info?.custo ?? 0,
    };
  });

  return {
    pedidos,
    compras,
    propostas,
    consumos,
    lancamentos: lancamentosComprometidos(pedidos, compras, cotacaoPorPedido),
  };
}
