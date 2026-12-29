import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { gravarPercentuaisDaDemanda, lerPercentuais } from "./gravar-percentuais";

const formulario = (campos: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ impostos_legacy: "10", incubacao: "2", reserva: "0", investimentos: "0", lucro: "20", ...campos })) fd.set(k, v);
  return fd;
};

describe("lerPercentuais", () => {
  it("lê os cinco, com vírgula ou ponto", () => {
    expect(lerPercentuais(formulario({ impostos_legacy: "16,33" }))).toEqual({
      valores: { impostos_legacy: 16.33, incubacao: 2, reserva: 0, investimentos: 0, lucro: 20 },
    });
  });

  it("imposto e lucro em branco não viram zero: a pessoa tem de escrever", () => {
    expect(lerPercentuais(formulario({ impostos_legacy: "", lucro: " " }))).toEqual({
      erro: "Falta informar o imposto e o lucro. Se for isento, escreva 0.",
    });
    expect(lerPercentuais(formulario({ lucro: "" }))).toEqual({ erro: "Falta informar o lucro. Se for isento, escreva 0." });
  });

  it("zero escrito passa; taxa e fundos em branco valem zero", () => {
    expect(lerPercentuais(formulario({ impostos_legacy: "0", reserva: "" }))).toMatchObject({ valores: { impostos_legacy: 0, reserva: 0 } });
  });

  it("recusa negativo e soma de 100% ou mais", () => {
    const erro = "Use percentuais positivos com soma menor que 100%.";
    expect(lerPercentuais(formulario({ lucro: "-1" }))).toEqual({ erro });
    expect(lerPercentuais(formulario({ lucro: "88" }))).toEqual({ erro });
  });
});

describe("gravarPercentuaisDaDemanda", () => {
  const valores = { impostos_legacy: 0, incubacao: 2, reserva: 1, investimentos: 3, lucro: 20 };
  let projeto: { id: number } | null;
  let semPermissaoEm: string | null;
  const gravados: { tabela: string; payload: Record<string, number>; id: number }[] = [];

  const cliente = {
    from: (tabela: string) => {
      const consulta = {
        select: () => consulta, eq: () => consulta, neq: () => consulta, order: () => consulta, limit: () => consulta,
        maybeSingle: async () => ({ data: projeto, error: null }),
        update: (payload: Record<string, number>) => ({
          eq: (_coluna: string, id: number) => ({
            select: async () => {
              if (semPermissaoEm === tabela) return { data: [], error: null };
              gravados.push({ tabela, payload, id });
              return { data: [{ id }], error: null };
            },
          }),
        }),
      };
      return consulta;
    },
  } as never;

  beforeEach(() => {
    projeto = { id: 7 };
    semPermissaoEm = null;
    gravados.length = 0;
  });

  const naProposta = { param_impostos: 0, param_incubacao: 2, param_reserva: 1, param_investimentos: 3, param_lucro: 20 };

  it("sem projeto, grava na proposta", async () => {
    projeto = null;
    expect(await gravarPercentuaisDaDemanda(cliente, 1, valores)).toBeNull();
    expect(gravados).toEqual([{ tabela: "demandas_propostas", payload: naProposta, id: 1 }]);
  });

  it("com projeto, grava nos dois: a proposta guarda que o zero foi escrito", async () => {
    expect(await gravarPercentuaisDaDemanda(cliente, 1, valores)).toBeNull();
    expect(gravados).toEqual([
      { tabela: "demandas_propostas", payload: naProposta, id: 1 },
      { tabela: "orcamento_projetos", payload: valores, id: 7 },
    ]);
  });

  it("sem permissão na proposta, nada é gravado no projeto", async () => {
    semPermissaoEm = "demandas_propostas";
    expect(await gravarPercentuaisDaDemanda(cliente, 1, valores)).toMatch(/não tem permissão/);
    expect(gravados).toEqual([]);
  });
});
