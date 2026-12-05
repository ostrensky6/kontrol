import { describe, expect, it } from "vitest";
import {
  comprometidoPorMes,
  insumosMaisCaros,
  lancamentosComprometidos,
  numerosPorProjeto,
  pedidosPorEtapa,
  prazoDecorrido,
  usoDoPrevisto,
  valorDoPedido,
  type CompraDoPainel,
  type PedidoDoPainel,
} from "./painel";

const pedido = (p: Partial<PedidoDoPainel> & { id: number }): PedidoDoPainel => ({
  projeto_id: 1,
  status: "aguardando_area",
  ...p,
});

describe("painel de Projetos", () => {
  it("pedido vale a cotação escolhida; sem ela, o orçamento prévio", () => {
    const p = pedido({ id: 1, orcamento_previo_total: 500, itens: [{ quantidade: 2, orcamento_previo: 100 }] });
    expect(valorDoPedido(p, 420)).toEqual({ valor: 420, fonte: "cotacao" });
    expect(valorDoPedido(p, null)).toEqual({ valor: 500, fonte: "previo" });
    expect(valorDoPedido(pedido({ id: 2, itens: [{ quantidade: 3, orcamento_previo: "10" }] }), undefined).valor).toBe(30);
  });

  it("não conta cancelado nem a compra que nasceu de pedido", () => {
    const pedidos = [
      pedido({ id: 1, orcamento_previo_total: 100, pedido_compra_id: 77, criado_em: "2026-11-03T10:00:00Z" }),
      pedido({ id: 2, status: "cancelado", orcamento_previo_total: 999 }),
    ];
    const compras: CompraDoPainel[] = [
      { id: 77, projeto_id: 1, status: "aprovado", itens: [{ quantidade: 1, custo_unitario_estimado: 100 }] },
      { id: 78, projeto_id: 1, status: "aprovado", data_solicitacao: "2026-12-01", itens: [{ quantidade: 2, custo_unitario_estimado: 25 }] },
      { id: 79, projeto_id: 1, status: "cancelado", itens: [{ quantidade: 1, custo_unitario_estimado: 1000 }] },
    ];
    const l = lancamentosComprometidos(pedidos, compras, new Map([[1, 90]]));
    expect(l.map((x) => [x.origem, x.id, x.valor])).toEqual([
      ["pedido", 1, 90],
      ["compra", 78, 50],
    ]);
    const n = numerosPorProjeto(
      [{ projeto_id: 1, total_final: 1000, total_laboratorio_custo: 300, total_projeto_custo: 200 }],
      l,
      [{ projeto_id: 1, insumo_id: 5, insumo: "Etanol", quantidade_consumida: 2, custo_unitario: 15 }],
    ).get(1)!;
    expect(n).toEqual({ orcado: 1000, custoPrevisto: 500, propostas: 1, comprometido: 140, consumido: 30 });
    expect(usoDoPrevisto(n)).toBeCloseTo(0.28);
    expect(usoDoPrevisto({ custoPrevisto: 0, comprometido: 10 })).toBeNull();
  });

  it("prazo decorrido fica entre 0 e 1 e precisa das duas datas", () => {
    expect(prazoDecorrido("2026-01-01", "2026-12-31", "2026-07-02")).toBeCloseTo(0.5, 1);
    expect(prazoDecorrido("2026-01-01", "2026-06-30", "2026-12-05")).toBe(1);
    expect(prazoDecorrido("2027-01-01", "2027-06-30", "2026-12-05")).toBe(0);
    expect(prazoDecorrido(null, "2026-06-30", "2026-12-05")).toBeNull();
  });

  it("pedidos por etapa seguem a ordem do fluxo", () => {
    const e = pedidosPorEtapa([pedido({ id: 1 }), pedido({ id: 2, status: "aguardando_cotacao" }), pedido({ id: 3 })]);
    expect(e.map((x) => x.rotulo)).toEqual(["Solicitação", "Aprovação", "Administrativo", "Cotação", "Fechamento de compra", "Pagamento"]);
    expect(e.find((x) => x.etapa === "aprovacao")?.total).toBe(2);
    expect(e.find((x) => x.etapa === "cotacao")?.total).toBe(1);
  });

  it("comprometido por mês tem os 12 meses, inclusive os vazios", () => {
    const meses = comprometidoPorMes(
      [
        { projeto_id: 1, origem: "pedido", id: 1, data: "2026-12-02T10:00:00Z", valor: 10, fonte: "previo" },
        { projeto_id: 1, origem: "compra", id: 2, data: "2026-01-15", valor: 5, fonte: "estimativa" },
        { projeto_id: 1, origem: "compra", id: 3, data: "2025-11-30", valor: 99, fonte: "estimativa" },
      ],
      "2026-12-05",
    );
    expect(meses).toHaveLength(12);
    expect(meses[0]).toMatchObject({ mes: "2026-01", rotulo: "jan/26", valor: 5 });
    expect(meses[11]).toMatchObject({ mes: "2026-12", rotulo: "dez/26", valor: 10 });
  });

  it("insumos mais caros somam o mesmo insumo e ordenam do maior", () => {
    const r = insumosMaisCaros([
      { projeto_id: 1, insumo_id: 1, insumo: "A", quantidade_consumida: 1, custo_unitario: 10 },
      { projeto_id: 1, insumo_id: 2, insumo: "B", quantidade_consumida: 3, custo_unitario: 10 },
      { projeto_id: 1, insumo_id: 1, insumo: "A", quantidade_consumida: 1, custo_unitario: 30 },
      { projeto_id: 1, insumo_id: 3, insumo: "C", quantidade_consumida: 5, custo_unitario: 0 },
    ]);
    expect(r).toEqual([
      { insumo: "A", valor: 40 },
      { insumo: "B", valor: 30 },
    ]);
  });
});
