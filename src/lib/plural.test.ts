import { describe, expect, it } from "vitest";

import { formatQuantidade } from "@/lib/formatters";
import { acertarPlurais, quantos, rotuloSemFiltro, unidadePara } from "./plural";

describe("quantos", () => {
  it("usa o singular só para 1", () => {
    expect(quantos(1, "registro")).toBe("1 registro");
    expect(quantos(0, "registro")).toBe("0 registros");
    expect(quantos(12, "registro")).toBe("12 registros");
  });

  it("aceita plural irregular", () => {
    expect(quantos(1, "item", "itens")).toBe("1 item");
    expect(quantos(2, "item", "itens")).toBe("2 itens");
    expect(quantos(3, "mês", "meses")).toBe("3 meses");
  });
});

describe("acertarPlurais", () => {
  it("escreve certo o que o banco manda entre parênteses", () => {
    expect(acertarPlurais("Há 1 item(ns) contado(s) com diferença.")).toBe("Há 1 item contado com diferença.");
    expect(acertarPlurais("3 item(ns) contado(s), 2 notificação(ões) e 1 lote(s)")).toBe("3 itens contados, 2 notificações e 1 lote");
    expect(acertarPlurais("Restam 0 reserva(s); prazo de 2 mês(es)")).toBe("Restam 0 reservas; prazo de 2 meses");
    expect(acertarPlurais("6 pacote(s) de 200 Un")).toBe("6 pacotes de 200 Un");
    expect(acertarPlurais("1.500 unidade(s) e 1,00 frasco(s)")).toBe("1.500 unidades e 1,00 frasco");
  });

  it("sem número na frente, não mexe", () => {
    expect(acertarPlurais("Lote(s) sem validade: L1, L2")).toBe("Lote(s) sem validade: L1, L2");
    expect(acertarPlurais("Anticorpo IgG(s) 2 mL")).toBe("Anticorpo IgG(s) 2 mL");
  });
});

describe("unidadePara e formatQuantidade", () => {
  it("põe a unidade de embalagem no número certo", () => {
    expect(unidadePara(1, "pacote(s) de 200 Un")).toBe("pacote de 200 Un");
    expect(unidadePara(40, "embalagem(ns)")).toBe("embalagens");
    expect(formatQuantidade(0, "caixa(s) de 50 Un")).toBe("0 caixas de 50 Un");
    expect(formatQuantidade("1", "embalagem(ns)")).toBe("1 embalagem");
  });

  it("não mexe em unidade física nem em unidade vazia", () => {
    expect(formatQuantidade(1.5, "mL")).toBe("1,5 mL");
    expect(formatQuantidade(2, "un")).toBe("2 un");
    expect(formatQuantidade(3, null)).toBe("3");
    expect(unidadePara(1, "")).toBe("");
  });
});

describe("rotuloSemFiltro", () => {
  it("segue o gênero do campo", () => {
    for (const campo of ["Situação", "Função", "Modalidade", "Etapa", "Tabela", "Natureza/Rubrica", "Categoria de compra"]) expect(rotuloSemFiltro(campo)).toBe(`${campo}: todas`);
    for (const campo of ["Projeto", "Fornecedor", "Tipo de embalagem", "Produto controlado", "Cliente"]) expect(rotuloSemFiltro(campo)).toBe(`${campo}: todos`);
  });
});
