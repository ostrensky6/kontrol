import { describe, expect, it } from "vitest";
import { calcularAnaliseOrcamento, type Parametros } from "@/lib/costing/engine";
import { itemDoCusteio, resumoCorridas } from "./item-custeio";

const params: Parametros = { dias_uteis_ano: 222, margem_lucro: 0, impostos: 0, taxas: 0, fundo_reserva: 0, fundo_investimento: 0 };

/** Kit de R$ 1.000 por corrida de 20 amostras + R$ 10 por amostra; 2 h de bancada por corrida a R$ 50. */
const custear = (numeroAmostras: number) => calcularAnaliseOrcamento({
  codigo: "A1",
  etapas: [{ nome_etapa: "PCR", nome_atividade: "Placa", execucoes_por_dia: 1, amostras_por_execucao: 20, tempo_maquina_h: 0, tempo_bancada_h: 2 }],
  equip: [],
  insumos: [
    { nome_etapa: "PCR", nome_atividade: "Placa", especificacao_insumo: "Kit", grupo_escolha: null, quantidade_por_amostra: 1, modo_cobranca: "por_execucao", custo_unitario: 1000 },
    { nome_etapa: "PCR", nome_atividade: "Placa", especificacao_insumo: "Ponteira", grupo_escolha: null, quantidade_por_amostra: 1, modo_cobranca: "por_amostra", custo_unitario: 10 },
  ],
  valorHoraPessoal: 50,
  custoHoraOverhead: 0,
  params,
  numeroAmostras,
});

describe("custo gravado no item do orçamento", () => {
  it("cobra a corrida inteira quando o pedido é menor que o lote", () => {
    const item = itemDoCusteio(custear(5), "custo_padrao");
    // 1 corrida: 1.000 + 5 × 10 + 2 h × 50 = 1.150 (lote cheio daria 5 × 65 = 325)
    expect(item.n_amostras * item.custo_unitario).toBeCloseTo(1150, 6);
    expect(item.valor_snapshot.numero_execucoes).toBe(1);
    expect(item.valor_snapshot.composicao_totais.reagentes).toBeCloseTo(1050, 6);
    expect(item.valor_snapshot.composicao_totais.pessoal).toBeCloseTo(100, 6);
    expect(item.valor_snapshot.composicao_totais.custo_total).toBeCloseTo(1150, 6);
  });

  it("dá o mesmo valor do lote cheio quando o lote está cheio", () => {
    const item = itemDoCusteio(custear(20), "custo_padrao");
    expect(item.custo_unitario).toBeCloseTo(65, 6);
  });

  it("abre outra corrida quando passa do lote", () => {
    const item = itemDoCusteio(custear(21), "custo_padrao");
    expect(item.valor_snapshot.numero_execucoes).toBe(2);
    // 2 × 1.000 + 210 + 4 h × 50
    expect(item.n_amostras * item.custo_unitario).toBeCloseTo(2410, 6);
  });

  it("grava quais insumos não estão ligados ao cadastro", () => {
    expect(itemDoCusteio(custear(5), "custo_padrao").valor_snapshot.insumos_sem_vinculo).toEqual(["Kit", "Ponteira"]);
  });

  it("guarda a fonte do custo e a composição por amostra", () => {
    const item = itemDoCusteio(custear(5), "custo_medio_ponderado");
    expect(item.valor_snapshot.fonte_custo_insumos).toBe("custo_medio_ponderado");
    expect(item.valor_snapshot.composicao.custo_total).toBeCloseTo(230, 6);
  });
});

describe("aviso de corrida incompleta", () => {
  it("diz quantas amostras ainda cabem", () => {
    expect(resumoCorridas(5, 20)).toBe("1 corrida de 20 · cabem mais 15");
    expect(resumoCorridas(21, 20)).toBe("2 corridas de 20 · cabem mais 19");
  });
  it("não fala em sobra quando o lote está cheio", () => {
    expect(resumoCorridas(40, 20)).toBe("2 corridas de 20 cheias");
    expect(resumoCorridas(20, 20)).toBe("1 corrida de 20 cheia");
  });
  it("fica em branco sem lote conhecido", () => {
    expect(resumoCorridas(5, null)).toBe("");
  });
});
