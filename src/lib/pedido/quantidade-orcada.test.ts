import { describe, expect, it } from "vitest";

import { mesmaQuantidade, quantidadeEscrita, quantidadeOrcada, unidadeNormalizada } from "./quantidade-orcada";

const pacotes = { quantidade: 3, conteudo: 100, unidade: "Un" };
const frascos = { quantidade: 2, conteudo: 500, unidade: "mL" };
const solto = { quantidade: 2, conteudo: null, unidade: "caixa" };

describe("quantidadeOrcada", () => {
  it.each([
    ["3 pacotes", 3, "PCT", pacotes, 3],
    ["3 UN como embalagem", 3, "UN", pacotes, 3],
    ["300 unidades", 300, "un", pacotes, 3],
    ["2 caixas para 3 pacotes: as embalagens contam", 2, "CX", pacotes, 2],
    ["200 UN pode ser peça ou pacote: não supõe", 200, "UN", pacotes, null],
    ["1000 mL são 2 frascos", 1000, "mL", frascos, 2],
    ["1500 mL são 3 frascos", 1500, "ml", frascos, 3],
    ["1 L não está na unidade do cadastro", 1, "L", frascos, null],
    ["µL não vira L", 1500, "µL", { ...frascos, unidade: "L" }, null],
    ["caixa com caixa", 5, "cx", solto, 5],
    ["100 unidades para um pedido em caixas", 100, "un", solto, null],
    ["sem unidade no documento", 5, null, solto, 5],
  ])("%s", (_, quantidade, unidade, item, esperado) => {
    expect(quantidadeOrcada([{ quantidade, unidade }], item)).toBe(esperado);
  });

  it("soma linhas da mesma unidade e converte antes de somar unidades diferentes", () => {
    expect(quantidadeOrcada([{ quantidade: 1, unidade: "pct" }, { quantidade: 2, unidade: "PCT" }], pacotes)).toBe(3);
    expect(quantidadeOrcada([{ quantidade: 1, unidade: "frasco" }, { quantidade: 500, unidade: "mL" }], frascos)).toBe(2);
    expect(quantidadeOrcada([{ quantidade: 2, unidade: "pct" }, { quantidade: 50, unidade: "un" }], pacotes)).toBe(2.5);
    // caixa e pacote não se somam, e 50 µL avulsos não são parte do pacote
    expect(quantidadeOrcada([{ quantidade: 2, unidade: "pct" }, { quantidade: 1, unidade: "cx" }], pacotes)).toBeNull();
    expect(quantidadeOrcada([{ quantidade: 2, unidade: "pct" }, { quantidade: 50, unidade: "µL" }], pacotes)).toBeNull();
  });

  it("sem linha ou com quantidade ilegível, não há quantidade", () => {
    expect(quantidadeOrcada([], pacotes)).toBeNull();
    expect(quantidadeOrcada([{ quantidade: 3, unidade: "pct" }, { quantidade: null, unidade: "pct" }], pacotes)).toBeNull();
    expect(mesmaQuantidade(null, pacotes)).toBe(false);
  });
});

it("a quantidade aparece como o fornecedor escreveu", () => {
  expect(quantidadeEscrita([{ quantidade: 2, unidade: "cx" }, { quantidade: 50, unidade: "un" }])).toBe("2 cx + 50 un");
  expect(quantidadeEscrita([{ quantidade: 1, unidade: "PCT" }, { quantidade: 1, unidade: "pct" }])).toBe("2 PCT");
  expect(quantidadeEscrita([{ quantidade: null, unidade: "cx" }])).toBe("");
  expect(["CX", "caixas", "Pcts.", "galões"].map(unidadeNormalizada)).toEqual(["caixa", "caixa", "pacote", "galao"]);
});
