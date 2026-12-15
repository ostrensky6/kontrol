import { describe, expect, it } from "vitest";

import {
  CATEGORIAS_CURTAS,
  FORA_DA_LISTA_CATEGORIA_CURTA,
  atendeFiltroCategoriaCurta,
  categoriaCurtaDaLista,
  ehCategoriaCurta,
  opcoesFiltroCategoriaCurta,
} from "./categorias-curtas";

describe("categorias curtas do insumo (lista fixa)", () => {
  it("a lista é a confirmada em 15/12/2026", () => {
    expect([...CATEGORIAS_CURTAS]).toEqual([
      "Consumíveis",
      "Reagente molecular",
      "Reagente de uso geral",
      "Plástico",
      "EPI",
      "Produto de limpeza",
      "Exclusivos",
    ]);
  });

  it("reconhece a categoria sem depender de acento, caixa ou plural", () => {
    expect(categoriaCurtaDaLista("plastico")).toBe("Plástico");
    expect(categoriaCurtaDaLista("  PLÁSTICOS ")).toBe("Plástico");
    expect(categoriaCurtaDaLista("Reagentes moleculares")).toBe("Reagente molecular");
    expect(categoriaCurtaDaLista("reagente  de uso   geral")).toBe("Reagente de uso geral");
    expect(categoriaCurtaDaLista("epis")).toBe("EPI");
    expect(categoriaCurtaDaLista("Material de limpeza")).toBe("Produto de limpeza");
    expect(categoriaCurtaDaLista("consumivel")).toBe("Consumíveis");
    expect(categoriaCurtaDaLista("Exclusivo")).toBe("Exclusivos");
  });

  it("o que não é da lista não é adivinhado", () => {
    expect(categoriaCurtaDaLista("Enzimas")).toBeNull();
    expect(categoriaCurtaDaLista("")).toBeNull();
    expect(categoriaCurtaDaLista(null)).toBeNull();
    expect(ehCategoriaCurta("Plástico")).toBe(true);
    expect(ehCategoriaCurta("plastico")).toBe(false);
    expect(ehCategoriaCurta(null)).toBe(false);
  });

  it("o filtro da compra mostra sempre a lista; 'Sem categoria da lista' só quando há insumo assim", () => {
    expect(opcoesFiltroCategoriaCurta(["Plástico", "EPI"]).map((o) => o.value)).toEqual([...CATEGORIAS_CURTAS]);
    const comAntigo = opcoesFiltroCategoriaCurta(["Plástico", "Ladder", null]);
    expect(comAntigo.map((o) => o.value)).toEqual([...CATEGORIAS_CURTAS, FORA_DA_LISTA_CATEGORIA_CURTA]);
    expect(comAntigo.at(-1)?.label).toBe("Sem categoria da lista");
  });

  it("filtra o insumo só pela categoria curta", () => {
    expect(atendeFiltroCategoriaCurta("Plásticos", "Plástico")).toBe(true);
    expect(atendeFiltroCategoriaCurta("EPI", "Plástico")).toBe(false);
    expect(atendeFiltroCategoriaCurta("Ladder", FORA_DA_LISTA_CATEGORIA_CURTA)).toBe(true);
    expect(atendeFiltroCategoriaCurta(null, FORA_DA_LISTA_CATEGORIA_CURTA)).toBe(true);
    expect(atendeFiltroCategoriaCurta("EPI", FORA_DA_LISTA_CATEGORIA_CURTA)).toBe(false);
    expect(atendeFiltroCategoriaCurta("qualquer", "")).toBe(true);
  });
});
