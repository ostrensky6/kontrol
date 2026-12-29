import { describe, expect, it } from "vitest";
import { valorPorExtenso } from "./valor-extenso";

describe("valorPorExtenso", () => {
  it.each([
    [0, "zero reais"],
    [1, "um real"],
    [0.01, "um centavo"],
    [0.5, "cinquenta centavos"],
    [21, "vinte e um reais"],
    [100, "cem reais"],
    [101.1, "cento e um reais e dez centavos"],
    [1000, "mil reais"],
    [1100, "mil e cem reais"],
    [1015, "mil e quinze reais"],
    [8750, "oito mil setecentos e cinquenta reais"],
    [17614.38, "dezessete mil seiscentos e quatorze reais e trinta e oito centavos"],
    [200000, "duzentos mil reais"],
    [1000000, "um milhão de reais"],
    [2500000, "dois milhões e quinhentos mil reais"],
    [1234567.89, "um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete reais e oitenta e nove centavos"],
  ])("%s", (valor, esperado) => {
    expect(valorPorExtenso(valor)).toBe(esperado);
  });

  it("arredonda ao centavo e não escreve valor negativo ou fora do alcance", () => {
    expect(valorPorExtenso(9.999)).toBe("dez reais");
    expect(valorPorExtenso(-1)).toBeNull();
    expect(valorPorExtenso(Number.NaN)).toBeNull();
    expect(valorPorExtenso(1_000_000_000)).toBeNull();
  });
});
