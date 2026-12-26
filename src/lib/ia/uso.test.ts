import { describe, expect, it } from "vitest";

import { formatarGasto, mesesDeUso, periodoDoMes, resumirUso } from "./uso";

describe("quadro de uso e gasto", () => {
  it("soma por função, motor e pessoa, com o maior gasto primeiro", () => {
    const resumo = resumirUso([
      { usuario_id: "a", funcao: "teste", provedor: "deepseek", ok: true, custo_brl: "0.001" },
      { usuario_id: "b", funcao: "ler_orcamento", provedor: "openai", ok: true, custo_brl: 0.5 },
      { usuario_id: "a", funcao: "ler_orcamento", provedor: "deepseek", ok: false, custo_brl: null },
      { usuario_id: null, funcao: "teste", provedor: "deepseek", ok: true, custo_brl: 0.002 },
    ]);
    expect(resumo.consultas).toBe(4);
    expect(resumo.falhas).toBe(1);
    expect(resumo.reais).toBeCloseTo(0.503, 9);
    expect(resumo.porFuncao.map((g) => [g.chave, g.consultas])).toEqual([["ler_orcamento", 2], ["teste", 2]]);
    expect(resumo.porMotor.map((g) => [g.chave, g.consultas, g.falhas])).toEqual([["openai", 1, 0], ["deepseek", 3, 1]]);
    expect(resumo.porPessoa.map((g) => g.chave)).toEqual(["b", "", "a"]);
  });

  it("o mês começa à meia-noite de Brasília e mês inválido vira o atual", () => {
    // 01/01 às 01h UTC ainda é 31/12 em Brasília
    const agora = new Date("2027-01-01T01:00:00Z");
    expect(mesesDeUso(agora)[0]).toEqual({ valor: "2026-12", rotulo: "dezembro de 2026" });
    expect(mesesDeUso(agora)).toHaveLength(12);
    expect(periodoDoMes("2026-12", agora)).toMatchObject({ de: "2026-12-01T03:00:00.000Z", ate: "2027-01-01T03:00:00.000Z" });
    expect(periodoDoMes("lixo", agora).mes.valor).toBe("2026-12");
  });

  it("gasto pequeno não aparece como zero", () => {
    expect(formatarGasto(0)).toMatch(/0,00$/);
    expect(formatarGasto(0.0012)).toMatch(/0,0012$/);
    expect(formatarGasto(0.00003)).toMatch(/^menos de R\$\s0,0001$/); // um teste de chave
    expect(formatarGasto(12.345)).toMatch(/12,3[45]$/);
  });
});
