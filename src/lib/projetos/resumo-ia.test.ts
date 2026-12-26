import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import type { DadosDoPainel } from "./painel-leitura";
import { fatosDoProjeto, interpretarResumo } from "./resumo-ia";

const DADOS: DadosDoPainel = {
  pedidos: [
    { id: 1, projeto_id: 7, status: "aguardando_area" },
    { id: 2, projeto_id: 7, status: "cancelado" },
  ],
  compras: [],
  propostas: [{ projeto_id: 7, total_final: 15000, total_laboratorio_custo: 6000, total_projeto_custo: 4000 }],
  consumos: [{ projeto_id: 7, insumo_id: 3, insumo: "Kit sigiloso", quantidade_consumida: 2, custo_unitario: 150 }],
  lancamentos: [{ projeto_id: 7, origem: "pedido", id: 1, data: "2026-11-10", valor: 2500.5, fonte: "previo" }],
};
const PROJETO = { id: 7, situacao: "Ativo", encerrado: false, data_inicio: "2026-11-01", data_fim: "2027-01-30" };
const fatos = (projeto = PROJETO, dados = DADOS) => fatosDoProjeto(projeto, dados, "2026-12-16").replace(/\u00a0/g, " ");

describe("fatosDoProjeto", () => {
  it("leva os totais do painel, com o projeto pelo código e sem nomes", () => {
    const linhas = fatos().split("\n");
    expect(linhas).toEqual(
      expect.arrayContaining([
        "Projeto: P-7",
        "Prazo decorrido: 50%",
        "Custo previsto: R$ 10.000,00",
        "Comprometido em pedidos e compras: R$ 2.500,50",
        "Parte do custo previsto já comprometida: 25%",
        "Saldo do previsto: R$ 7.499,50",
        "Consumido do estoque: R$ 300,00",
        "Pedidos em andamento: 1",
        "Comprometido por mês: nov/26: R$ 2.500,50",
      ]),
    );
    expect(fatos()).not.toContain("sigiloso");
  });

  it("acima do previsto diz quanto passou; sem proposta não inventa saldo nem uso", () => {
    const acima = { ...DADOS, lancamentos: [{ ...DADOS.lancamentos[0], valor: 12000 }] };
    expect(fatos(PROJETO, acima)).toContain("Comprometido acima do previsto em: R$ 2.000,00");
    const semProposta = fatos({ ...PROJETO, encerrado: true }, { ...DADOS, propostas: [] });
    expect(semProposta).not.toMatch(/Saldo|Parte do custo|Prazo decorrido/);
  });
});

describe("interpretarResumo", () => {
  it("aceita o texto que copia os números", () => {
    const resumo = "O projeto usou 25% do custo previsto de R$ 10.000,00, com 50% do prazo decorrido, e termina em 30/01/2027. O gasto foi em nov/26 e há 1 pedido em andamento.";
    expect(interpretarResumo({ resumo }, fatos())).toBe(resumo);
  });

  it("descarta o texto com número que não está no painel, vazio ou fora do formato", () => {
    for (const resumo of ["O projeto usou 26% do custo previsto.", "Faltam R$ 7.500.", "O projeto gastou R$ 25.", "Termina em 30 dias.", "", null, 5]) {
      expect(interpretarResumo({ resumo }, fatos())).toBeNull();
    }
    expect(interpretarResumo({}, fatos())).toBeNull();
  });
});
