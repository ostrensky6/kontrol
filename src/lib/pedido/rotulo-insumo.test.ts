import { describe, expect, it } from "vitest";

import { rotuloInsumoNaBusca, rotuloInsumoNaLista } from "./rotulo-insumo";

const ponteira = {
  id: 1,
  especificacao: "Ponteira 1000 µL com filtro (pacote com 1000)",
  nomeItem: "Plástico",
  fabricante: "Kasvi",
  codigoFabricante: "K69-1000F",
};

describe("rótulo do insumo na lista de escolha", () => {
  it("mostra item, marca e código, com a marca antes do código", () => {
    expect(rotuloInsumoNaLista(ponteira)).toBe("Ponteira 1000 µL com filtro (pacote com 1000) · Kasvi · cód. K69-1000F");
  });

  it("não deixa separador sobrando quando falta marca ou código", () => {
    const nome = ponteira.especificacao;
    expect(rotuloInsumoNaLista({ ...ponteira, codigoFabricante: null })).toBe(`${nome} · Kasvi`);
    expect(rotuloInsumoNaLista({ ...ponteira, fabricante: "  " })).toBe(`${nome} · cód. K69-1000F`);
    expect(rotuloInsumoNaLista({ ...ponteira, fabricante: null, codigoFabricante: null })).toBe(nome);
  });

  it("sem especificação, usa a categoria ou o número do insumo", () => {
    expect(rotuloInsumoNaLista({ id: 7, especificacao: null, nomeItem: "EPI", fabricante: "3M" })).toBe("EPI · 3M");
    expect(rotuloInsumoNaLista({ id: 7, especificacao: null })).toBe("Insumo #7");
  });
});

describe("rótulo do insumo nas sugestões da busca", () => {
  it("traz a marca logo depois do nome, para a busca do navegador achar por ela", () => {
    expect(
      rotuloInsumoNaBusca({ id: 2, especificacao: "Agarose 500g", nomeItem: "Reagente molecular", fabricante: "Kasvi", codigoFabricante: "K9-9500" }),
    ).toBe("Agarose 500g | Kasvi | cód. K9-9500 | Reagente molecular");
  });

  it("sem marca, continua como antes, sem separador sobrando", () => {
    expect(
      rotuloInsumoNaBusca({ id: 2, especificacao: "Agarose 500g", nomeItem: "reagentes moleculares", codigoFabricante: "K9-9500" }),
    ).toBe("Agarose 500g | cód. K9-9500 | Reagente molecular");
  });

  it("mantém os nomes equivalentes no fim", () => {
    expect(rotuloInsumoNaBusca({ ...ponteira, tipoInsumo: "Consumível", sinonimos: ["tip", "pipette tip"] })).toBe(
      "Ponteira 1000 µL com filtro (pacote com 1000) | Kasvi | cód. K69-1000F | Consumível | Plástico | também: tip, pipette tip",
    );
  });

  it("distingue o mesmo item de marcas diferentes", () => {
    const semCodigo = { ...ponteira, codigoFabricante: null };
    expect(rotuloInsumoNaBusca(semCodigo)).not.toBe(rotuloInsumoNaBusca({ ...semCodigo, fabricante: "Axygen" }));
  });
});
