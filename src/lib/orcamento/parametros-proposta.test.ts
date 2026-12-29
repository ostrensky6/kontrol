import { describe, expect, it } from "vitest";

import {
  avisoPercentuaisEmBranco,
  avisoPercentuaisZerados,
  padroesDeParametrosGlobais,
  percentuaisZerados,
  ratesDosTextos,
  resolverParametrosProposta,
  textosDosPercentuais,
} from "./parametros-proposta";

const padroes = padroesDeParametrosGlobais([
  { chave: "impostos", valor: 16.33 },
  { chave: "taxas", valor: 7 },
  { chave: "taxa_incubacao", valor: 2.5 },
  { chave: "fundo_reserva", valor: 5 },
  { chave: "fundo_investimento", valor: "5" },
  { chave: "margem_lucro", valor: 20 },
  { chave: "dias_uteis_ano", valor: 222 },
]);

describe("parâmetros econômicos da proposta", () => {
  it("taxa e fundos têm padrão; imposto e lucro são de cada orçamento (dono, 29/12/2026)", () => {
    // "Taxas administrativas" não é a taxa de incubação
    expect(padroes).toEqual({ impostos_legacy: 0, incubacao: 2.5, reserva: 5, investimentos: 5, lucro: 0 });
  });

  it("taxa de incubação padrão é 2% quando não cadastrada", () => {
    expect(padroesDeParametrosGlobais([]).incubacao).toBe(2);
  });

  it("com projeto, usa os percentuais do projeto (comportamento de sempre)", () => {
    const r = resolverParametrosProposta({
      projeto: { impostos: 10, incubacao: 1, reserva: 2, investimentos: 3, margem_lucro: 4 },
      proposta: { param_lucro: 50 },
      padroes,
    });
    expect(r.origem).toBe("projeto");
    expect(r.rates).toEqual({ impostos_legacy: 10, incubacao: 1, reserva: 2, investimentos: 3, lucro: 4 });
  });

  it("apenas análises: usa os percentuais gravados na proposta", () => {
    const r = resolverParametrosProposta({
      projeto: null,
      proposta: { param_impostos: 16.33, param_incubacao: 0, param_reserva: null, param_investimentos: null, param_lucro: 30 },
      padroes,
    });
    expect(r.origem).toBe("proposta");
    expect(r.rates).toEqual({ impostos_legacy: 16.33, incubacao: 0, reserva: 0, investimentos: 0, lucro: 30 });
  });

  it("apenas análises sem nada gravado: imposto e lucro ficam em branco, o resto usa os padrões", () => {
    const r = resolverParametrosProposta({ projeto: null, proposta: {}, padroes });
    expect(r.origem).toBe("padrao");
    expect(r.rates).toEqual(padroes);
    expect(r.emBranco).toEqual(["imposto", "lucro"]);
  });
});

describe("imposto e lucro em branco", () => {
  const projeto = (impostos_legacy: number, lucro: number) => ({ impostos_legacy, incubacao: 2, reserva: 0, investimentos: 0, lucro });
  const emBranco = (p: ReturnType<typeof projeto> | null, proposta: Record<string, number | null>) =>
    resolverParametrosProposta({ projeto: p, proposta, padroes }).emBranco;

  it("preenchidos não ficam em branco, com ou sem projeto", () => {
    expect(emBranco(projeto(10, 20), {})).toEqual([]);
    expect(emBranco(null, { param_impostos: 10, param_lucro: 20 })).toEqual([]);
  });

  it("só um preenchido: o outro continua em branco", () => {
    expect(emBranco(null, { param_impostos: 10, param_lucro: null })).toEqual(["lucro"]);
    expect(emBranco(projeto(0, 20), {})).toEqual(["imposto"]);
  });

  it("zero escrito pela pessoa vale; zero de coluna sem preencher não", () => {
    expect(emBranco(projeto(0, 0), {})).toEqual(["imposto", "lucro"]);
    expect(emBranco(projeto(0, 0), { param_impostos: 0, param_lucro: 0 })).toEqual([]);
    expect(emBranco(null, { param_impostos: 0, param_lucro: 0 })).toEqual([]);
  });

  it("diz o que falta informar", () => {
    expect(avisoPercentuaisEmBranco(["imposto", "lucro"])).toBe("Falta informar o imposto e o lucro");
    expect(avisoPercentuaisEmBranco(["lucro"])).toBe("Falta informar o lucro");
    expect(avisoPercentuaisEmBranco([])).toBeNull();
  });

  it("o campo em branco aparece vazio na tela e vale 0 só na prévia", () => {
    const textos = textosDosPercentuais({ impostos_legacy: 0, incubacao: 2.5, reserva: 0, investimentos: 0, lucro: 0 }, ["imposto"]);
    expect(textos).toEqual({ impostos_legacy: "", incubacao: "2.5", reserva: "0", investimentos: "0", lucro: "0" });
    expect(ratesDosTextos({ ...textos, lucro: "12.5" })).toEqual({ impostos_legacy: 0, incubacao: 2.5, reserva: 0, investimentos: 0, lucro: 12.5 });
  });
});

describe("imposto e lucro zerados", () => {
  const cheios = { impostos_legacy: 21, incubacao: 2, reserva: 0, investimentos: 0, lucro: 20 };

  it("não acusa nada quando imposto e lucro têm valor", () => {
    expect(percentuaisZerados(cheios)).toEqual([]);
    expect(avisoPercentuaisZerados(cheios)).toBeNull();
  });

  it("acusa os dois mesmo com a taxa de incubação preenchida", () => {
    const rates = { ...cheios, impostos_legacy: 0, lucro: 0 };
    expect(percentuaisZerados(rates)).toEqual(["imposto", "lucro"]);
    expect(avisoPercentuaisZerados(rates)).toBe("Imposto e lucro estão em 0%.");
  });

  it("diz qual dos dois está zerado", () => {
    expect(avisoPercentuaisZerados({ ...cheios, impostos_legacy: 0 })).toBe("Imposto está em 0%.");
    expect(avisoPercentuaisZerados({ ...cheios, lucro: 0 })).toBe("Lucro está em 0%.");
  });
});
