import { describe, expect, it } from "vitest";

import { FORMAS_COMPRA_FEITA, formaDaCompraPelaFonte } from "./compra-feita";

/** Ajuste 6 de 02/12/2026: um botão só no fechamento; a forma vem da fonte de pagamento. */
describe("Registrar compra feita: forma sugerida pela fonte de pagamento", () => {
  it("Funpar compra pela fundação e Ineo pela instituição, já com o nome preenchido", () => {
    expect(formaDaCompraPelaFonte("Funpar")).toEqual({ forma: "fundacao", instituicao: "Funpar" });
    expect(formaDaCompraPelaFonte(" Ineo ")).toEqual({ forma: "outra", instituicao: "Ineo" });
    expect(formaDaCompraPelaFonte("UFPR")).toEqual({ forma: "universidade", instituicao: "UFPR" });
  });

  it("ATGC, CNPq e pedido sem fonte: direto com o fornecedor", () => {
    for (const fonte of ["ATGC", "CNPq", "", null, undefined]) {
      expect(formaDaCompraPelaFonte(fonte)).toEqual({ forma: "compra_direta", instituicao: null });
    }
  });

  it("produto controlado só sai pela FUNPAR, qualquer que seja a fonte", () => {
    expect(formaDaCompraPelaFonte("ATGC", true)).toEqual({ forma: "fundacao", instituicao: "FUNPAR" });
    expect(formaDaCompraPelaFonte(null, true)).toEqual({ forma: "fundacao", instituicao: "FUNPAR" });
  });

  it("as formas são as que o banco aceita (compra direta e as três modalidades de instituição)", () => {
    expect(FORMAS_COMPRA_FEITA.map((f) => f.valor)).toEqual(["compra_direta", "fundacao", "universidade", "outra"]);
  });
});
