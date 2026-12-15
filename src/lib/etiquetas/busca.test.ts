import { describe, expect, it } from "vitest";

import { etiquetaCasaBusca, textoBuscaEtiquetas } from "./busca";

describe("busca da tela de Etiquetas", () => {
  const lote = ["DNA Safe Tube 1.5 mL", "SPL", "67015", "L2026-11", 42, "#42"];

  it("mostra tudo quando a busca está vazia", () => {
    expect(etiquetaCasaBusca(lote, "")).toBe(true);
    expect(etiquetaCasaBusca(lote, "   ")).toBe(true);
    expect(etiquetaCasaBusca(lote, null)).toBe(true);
  });

  it("acha pelo nome do insumo, sem acento e sem diferença de maiúsculas", () => {
    expect(etiquetaCasaBusca(["Ácido acético glacial"], "acido ACETICO")).toBe(true);
    expect(etiquetaCasaBusca(lote, "safe tube")).toBe(true);
  });

  it("acha pelo código do fabricante, pelo lote e pelo ID", () => {
    expect(etiquetaCasaBusca(lote, "67015")).toBe(true);
    expect(etiquetaCasaBusca(lote, "l2026")).toBe(true);
    expect(etiquetaCasaBusca(lote, "#42")).toBe(true);
  });

  it("exige todas as palavras digitadas", () => {
    expect(etiquetaCasaBusca(lote, "tube spl")).toBe(true);
    expect(etiquetaCasaBusca(lote, "tube qiagen")).toBe(false);
  });

  it("limpa o texto que vem da URL", () => {
    expect(textoBuscaEtiquetas("  dna   safe ")).toBe("dna safe");
    expect(textoBuscaEtiquetas(["tubo", "outro"])).toBe("tubo");
    expect(textoBuscaEtiquetas(undefined)).toBe("");
    expect(textoBuscaEtiquetas("x".repeat(200))).toHaveLength(80);
  });
});
