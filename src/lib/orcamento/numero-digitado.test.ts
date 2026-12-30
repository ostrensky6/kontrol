import { describe, expect, it } from "vitest";
import { numeroDigitado, validadeDigitada } from "./numero-digitado";

describe("número digitado nos formulários de orçamento", () => {
  it.each([
    ["1.234,56", 1234.56],
    ["1234.56", 1234.56],
    ["R$ 10,50", 10.5],
    ["7,5%", 7.5],
    ["0", 0],
    ["-3", -3],
  ])("lê %s", (texto, esperado) => {
    expect(numeroDigitado(texto)).toBe(esperado);
  });

  it("separa campo vazio de texto que não é número", () => {
    expect(numeroDigitado("  ")).toBeNull();
    expect(numeroDigitado(null)).toBeNull();
    expect(numeroDigitado("abc")).toBeUndefined();
    expect(numeroDigitado("1,2,3")).toBeUndefined();
  });

  it("aceita validade só em dias inteiros, de 1 a 365", () => {
    expect(validadeDigitada("45")).toBe(45);
    expect(validadeDigitada("")).toBe(30);
    for (const ruim of ["0", "-5", "1,5", "4000", "x"]) expect(validadeDigitada(ruim)).toHaveProperty("erro");
  });
});
