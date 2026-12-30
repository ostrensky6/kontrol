import { describe, expect, it } from "vitest";
import type { Etapa, InsumoLinha } from "@/lib/costing/engine";
import { consumoEstimado, reagentesParaEstimativa as paraEstimativa } from "./reagentes-estimativa";

const etapa = (nome_etapa: string, nome_atividade: string, amostras_por_execucao: number): Etapa => ({
  nome_etapa, nome_atividade, execucoes_por_dia: 1, amostras_por_execucao, tempo_maquina_h: 1, tempo_bancada_h: 1,
});
const ETAPAS = [etapa("Extração", "Colunas", 24), etapa("PCR", "Placa", 96)];
const reagentesParaEstimativa = (linhas: InsumoLinha[]) => paraEstimativa(linhas, ETAPAS);

const linha = (extra: Partial<InsumoLinha>): InsumoLinha => ({
  nome_etapa: "PCR", nome_atividade: "Placa", especificacao_insumo: "Taq", grupo_escolha: null,
  quantidade_por_amostra: 2, modo_cobranca: "por_amostra", custo_unitario: 500, insumo_id: 9,
  unidade_estoque: "frasco", unidade_consumo: "reação", custo_unitario_consumo: 5, ...extra,
});

describe("reagentes da estimativa do novo orçamento", () => {
  it("usa o custo na unidade de consumo, não o do frasco inteiro", () => {
    expect(reagentesParaEstimativa([linha({})])).toEqual([{
      especificacao: "Taq", unidade: "reação", quantidade_por_amostra: 2, custo_unitario: 5, sem_vinculo: false, modo_cobranca: "por_amostra", lote: 96,
    }]);
  });

  it("conta as corridas pelo lote da etapa do insumo, e não pela etapa mais lenta", () => {
    const [kit] = reagentesParaEstimativa([linha({ modo_cobranca: "por_execucao" })]);
    expect(consumoEstimado(kit, 96)).toBe(2);
    expect(consumoEstimado(kit, 97)).toBe(4);
  });

  it("sem lote na etapa do insumo, vale o da etapa mais lenta", () => {
    const [kit] = reagentesParaEstimativa([linha({ modo_cobranca: "por_execucao", nome_atividade: "Outra" })]);
    expect(kit.lote).toBe(24);
    expect(consumoEstimado(kit, 48)).toBe(4);
  });

  it("marca o insumo da receita que não está ligado ao cadastro", () => {
    const [solto] = reagentesParaEstimativa([linha({ insumo_id: null, custo_unitario: null, custo_unitario_consumo: null, unidade_consumo: null })]);
    expect(solto).toMatchObject({ sem_vinculo: true, custo_unitario: null, unidade: "un" });
  });

  it("deixa de fora a linha com quantidade zero", () => {
    expect(reagentesParaEstimativa([linha({ quantidade_por_amostra: 0 })])).toEqual([]);
  });
});
