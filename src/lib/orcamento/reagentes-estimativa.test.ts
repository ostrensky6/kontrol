import { describe, expect, it } from "vitest";
import type { InsumoLinha } from "@/lib/costing/engine";
import { reagentesParaEstimativa } from "./reagentes-estimativa";

const linha = (extra: Partial<InsumoLinha>): InsumoLinha => ({
  nome_etapa: "PCR", nome_atividade: "Placa", especificacao_insumo: "Taq", grupo_escolha: null,
  quantidade_por_amostra: 2, modo_cobranca: "por_amostra", custo_unitario: 500, insumo_id: 9,
  unidade_estoque: "frasco", unidade_consumo: "reação", custo_unitario_consumo: 5, ...extra,
});

describe("reagentes da estimativa do novo orçamento", () => {
  it("usa o custo na unidade de consumo, não o do frasco inteiro", () => {
    expect(reagentesParaEstimativa([linha({})])).toEqual([{
      especificacao: "Taq", unidade: "reação", quantidade_por_amostra: 2, custo_unitario: 5, sem_vinculo: false, modo_cobranca: "por_amostra",
    }]);
  });

  it("marca o insumo da receita que não está ligado ao cadastro", () => {
    const [solto] = reagentesParaEstimativa([linha({ insumo_id: null, custo_unitario: null, custo_unitario_consumo: null, unidade_consumo: null })]);
    expect(solto).toMatchObject({ sem_vinculo: true, custo_unitario: null, unidade: "un" });
  });

  it("deixa de fora a linha com quantidade zero", () => {
    expect(reagentesParaEstimativa([linha({ quantidade_por_amostra: 0 })])).toEqual([]);
  });
});
