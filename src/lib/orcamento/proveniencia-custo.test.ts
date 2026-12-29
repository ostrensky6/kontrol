import { describe, expect, it } from "vitest";
import { analisesComCustoIncompleto, mensagemCustoIncompleto } from "./proveniencia-custo";

const insumo = {
  insumo_id: 9, unidade_estoque: "un", unidade_consumo: "un", fator_conversao: 1,
  quantidade_consumo: 2, quantidade_estoque: 2, fonte_custo: "custo_padrao",
  custo_unitario_estoque: 5, custo_unitario_consumo: 5, referencia_custo: "insumos:9",
};
const orcamento = (proveniencia: unknown[], reagentes = 10) => ({
  custo_snapshot: { linhas: [{ codigo_analise: "16S", reagentes, proveniencia_dimensional: proveniencia }] },
  orcamento_itens: [{ codigo_analise: "16S", valor_snapshot: { composicao: { reagentes }, proveniencia_dimensional: proveniencia } }],
});

describe("custo reconstruível das análises", () => {
  it("aceita linha de receita com quantidade zero: ela não custa nada", () => {
    const zerado = { ...insumo, insumo_id: 60, quantidade_consumo: 0, quantidade_estoque: 0 };
    expect(analisesComCustoIncompleto([orcamento([insumo, zerado])])).toEqual([]);
  });

  it("aponta a análise com insumo sem referência de custo, uma vez só", () => {
    expect(analisesComCustoIncompleto([orcamento([{ ...insumo, referencia_custo: "" }])])).toEqual(["16S"]);
  });

  it("aponta a análise com reagente e nenhuma origem gravada", () => {
    expect(analisesComCustoIncompleto([orcamento([])])).toEqual(["16S"]);
  });

  it("não vale só com linhas zeradas quando há custo de reagente", () => {
    expect(analisesComCustoIncompleto([orcamento([{ ...insumo, quantidade_consumo: 0, quantidade_estoque: 0 }])])).toEqual(["16S"]);
  });

  it("aponta o módulo sem custo gravado", () => {
    expect(analisesComCustoIncompleto([{ custo_snapshot: null, orcamento_itens: [{ codigo_analise: "qPCR", valor_snapshot: null }] }])).toEqual(["qPCR"]);
  });

  it("a mensagem diz qual análise e o que fazer, sem termo técnico", () => {
    const texto = mensagemCustoIncompleto(["16S"]);
    expect(texto).toContain("16S");
    expect(texto).toContain("Recalcular preços");
    expect(texto).not.toMatch(/snapshot|reconstru/i);
  });
});
