import { describe, expect, it } from "vitest";
import { dataLida, inteiroLido, lerJson, lista, listaLida, molde, numero, numeroLido, objeto, opcao, opcaoLida, texto, textoLido, textoLongoLido, textosLidos } from "./esquema";

describe("leitura do que o motor devolveu", () => {
  it("JSON com cercas de código; lista solta, texto e espaços não servem", () => {
    expect(lerJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    for (const ruim of ["[1]", "ok", "   ", '{"a":', "null"]) expect(lerJson(ruim)).toBeNull();
  });

  it.each([
    [1234.56, 1234.56],
    ["R$ 1.234,56", 1234.56],
    ["1234.56", 1234.56],
    ["1.500", 1500],
    ["sob consulta", null],
    [null, null],
    [Number.NaN, null],
  ])("número %j vira %j", (valor, esperado) => expect(numeroLido(valor)).toBe(esperado));

  it("inteiro não arredonda", () => {
    expect(inteiroLido(10)).toBe(10);
    expect(inteiroLido(10.5)).toBeNull();
  });

  it.each([
    ["2026-12-05", "2026-12-05"],
    ["05/12/2026", "2026-12-05"],
    ["2026-02-30", null],
    ["1926-12-05", null],
    [46000, null],
    ["30 dias", null],
  ])("data %j vira %j", (valor, esperado) => expect(dataLida(valor)).toBe(esperado));

  it("texto limpo, curto e sem “não informado”", () => {
    expect(textoLido("  Frete \n CIF ")).toBe("Frete CIF");
    expect(textoLido("Não informado")).toBeNull();
    expect(textoLido({ a: 1 })).toBeNull();
    expect(textoLido("a".repeat(50), 10)).toHaveLength(10);
  });

  it("texto longo mantém as linhas e aceita lista", () => {
    expect(textoLongoLido("1)  a\r\n\n2) b ")).toBe("1) a\n2) b");
    expect(textoLongoLido(["1) a", null, "2) b"])).toBe("1) a\n2) b");
    expect(textoLongoLido({ a: 1 })).toBeNull();
    expect(textosLidos(["a", 2, null, ""])).toEqual(["a", "2"]);
    expect(textosLidos("a")).toEqual([]);
  });

  it("lista só de objetos e opção só da lista", () => {
    expect(listaLida([{ a: 1 }, "x", null, [1]])).toEqual([{ a: 1 }]);
    expect(listaLida("x")).toEqual([]);
    expect(opcaoLida("BRL", ["BRL", "USD"], "USD")).toBe("BRL");
    expect(opcaoLida("real", ["BRL", "USD"], "USD")).toBe("USD");
  });
});

describe("formato pedido ao motor", () => {
  const no = objeto({ nome: texto("nome"), tipo: opcao(["a", "b"], "tipo"), itens: lista(objeto({ qtd: numero("quantidade") }), "itens") });

  it("todo campo é obrigatório e nenhum outro é aceito", () => {
    expect(no).toMatchObject({ required: ["nome", "tipo", "itens"], additionalProperties: false });
  });

  it("vira um modelo de JSON para o DeepSeek", () => {
    expect(molde(no)).toEqual({
      nome: "texto ou null: nome",
      tipo: "um destes: a, b (tipo)",
      itens: [{ qtd: "número ou null: quantidade" }],
    });
  });
});
