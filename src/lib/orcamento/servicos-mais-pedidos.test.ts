import { describe, expect, it } from "vitest";

import { servicosMaisPedidos, type OrcamentoAnterior } from "./servicos-mais-pedidos";

const orcamento = (id: number, codigos: string[], extra: Partial<OrcamentoAnterior> = {}): OrcamentoAnterior => ({
  id,
  status: "nova",
  demanda_analises: codigos.map((codigo_analise) => ({ codigo_analise })),
  orcamento_final_versoes: [],
  ...extra,
});
const CATALOGO = ["16S", "qPCR", "COI"];

describe("servicosMaisPedidos", () => {
  it("junta orçamentos com as mesmas análises, em qualquer ordem e com repetição por grupo", () => {
    expect(servicosMaisPedidos([orcamento(1, ["16S", "qPCR"]), orcamento(2, ["qPCR", "16S", "16S"])], CATALOGO)).toEqual([
      { copiarDe: 2, codigos: ["16S", "qPCR"], vezes: 2, aprovados: 0 },
    ]);
  });

  it("parte do aprovado mais recente e põe os mais aprovados primeiro", () => {
    const aprovado = { orcamento_final_versoes: [{ status: "substituido" }, { status: "aprovado" }] };
    const lista = servicosMaisPedidos(
      [orcamento(1, ["COI"], aprovado), orcamento(2, ["COI"], aprovado), orcamento(3, ["COI"]), orcamento(4, ["16S"]), orcamento(5, ["16S"]), orcamento(6, ["16S"])],
      CATALOGO,
    );
    expect(lista.map((s) => [s.copiarDe, s.vezes, s.aprovados])).toEqual([[2, 3, 2], [6, 3, 0]]);
  });

  it("deixa de fora o que só saiu uma vez sem aprovação, o cancelado e o que perdeu análise do catálogo", () => {
    expect(
      servicosMaisPedidos(
        [
          orcamento(1, ["16S"]),
          orcamento(2, ["qPCR"], { status: "cancelada" }),
          orcamento(3, ["qPCR"], { status: "cancelada" }),
          orcamento(4, ["ANTIGA"], { status: "aprovada" }),
          orcamento(5, []),
          orcamento(6, []),
        ],
        CATALOGO,
      ),
    ).toEqual([]);
  });
});
