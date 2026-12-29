import { describe, expect, it, vi } from "vitest";
import { buscaPorLinha, contemBusca, contemBuscaEm, normalizarBusca } from "./busca";

describe("palavras em qualquer ordem (auditoria de 29/12)", () => {
  const ponteira = "Ponteira 200 µL com filtro Kasvi";

  it.each(["ponteira kasvi", "kasvi ponteira", "  KASVI   filtro ", "pont 200", "ponteira 200 µL com filtro"])(
    "“%s” acha a ponteira",
    (termo) => expect(contemBusca(ponteira, termo)).toBe(true),
  );

  it("todas as palavras precisam estar lá", () => {
    expect(contemBusca(ponteira, "ponteira axygen")).toBe(false);
  });

  it("as palavras podem estar em campos diferentes", () => {
    expect(contemBuscaEm(["Ponteira 200 µL", null, "Kasvi", 4512], "kasvi 4512 ponteira")).toBe(true);
    expect(contemBuscaEm(["Ponteira 200 µL", "Kasvi"], "tubo kasvi")).toBe(false);
  });

  it("na tabela, junta as colunas da linha uma vez só", () => {
    const textos = vi.fn((linha: { nome: string; marca: string }) => [linha.nome, linha.marca]);
    const casa = buscaPorLinha(textos);
    const linha = { nome: "Ponteira 200 µL", marca: "Kasvi" };
    expect(casa(linha, "")).toBe(true);
    expect(casa(linha, "kasvi ponteira")).toBe(true);
    expect(casa(linha, "kasvi tubo")).toBe(false);
    expect(textos).toHaveBeenCalledTimes(1);
  });
});

describe("busca sem acento", () => {
  it("ignora acento e maiúsculas nos dois lados", () => {
    expect(contemBusca("Ácido clorídrico", "acido")).toBe(true);
    expect(contemBusca("acido cloridrico", "ÁCIDO CLORÍDRICO")).toBe(true);
    expect(contemBusca("Ponteira 10 µL", "ponteira")).toBe(true);
    expect(contemBusca("Tubo", "frasco")).toBe(false);
  });

  it("termo vazio casa com tudo; objeto e nulo viram texto vazio", () => {
    expect(contemBusca("x", "  ")).toBe(true);
    expect(normalizarBusca(null)).toBe("");
    expect(normalizarBusca({ a: 1 })).toBe("");
    expect(normalizarBusca(12.5)).toBe("12.5");
  });
});
