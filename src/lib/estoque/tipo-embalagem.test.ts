import { describe, expect, it } from "vitest";

import {
  OPCOES_TIPO_EMBALAGEM,
  TIPOS_EMBALAGEM,
  nomeEmbalagem,
  nomeEmbalagemMaiusculo,
  nomeEmbalagemVariavel,
  rotuloTipoEmbalagem,
  tipoEmbalagemValido,
  unidadeEmEmbalagens,
} from "./tipo-embalagem";

describe("tipo de embalagem do insumo", () => {
  it("a lista do formulário é a mesma da regra do banco (0192)", () => {
    const valores = TIPOS_EMBALAGEM.map((tipo) => tipo.valor);
    expect([...valores].sort()).toEqual(
      ["ampola", "caixa", "cartela", "fardo", "frasco", "galao", "kit", "lata", "pacote", "rolo", "saco", "tubo", "unidade"],
    );
    expect(OPCOES_TIPO_EMBALAGEM.map((opcao) => opcao.value)).toEqual(valores);
  });

  it("reconhece só os tipos da lista", () => {
    expect(tipoEmbalagemValido("pacote")).toBe(true);
    expect(tipoEmbalagemValido("Pacote")).toBe(false);
    expect(tipoEmbalagemValido("garrafa")).toBe(false);
    expect(tipoEmbalagemValido(null)).toBe(false);
  });

  it("escreve o nome no singular e no plural; sem tipo, 'embalagem'", () => {
    expect(nomeEmbalagem("pacote", 1)).toBe("pacote");
    expect(nomeEmbalagem("pacote", 6)).toBe("pacotes");
    expect(nomeEmbalagem("galao", 1)).toBe("galão");
    expect(nomeEmbalagem("galao", 2)).toBe("galões");
    expect(nomeEmbalagem(null, 1)).toBe("embalagem");
    expect(nomeEmbalagem(undefined, 3)).toBe("embalagens");
    expect(nomeEmbalagem("fora da lista", 2)).toBe("embalagens");
  });

  it("a forma variável é a mesma do banco: pacote(s), galão(ões), embalagem(ns)", () => {
    expect(nomeEmbalagemVariavel("pacote")).toBe("pacote(s)");
    expect(nomeEmbalagemVariavel("frasco")).toBe("frasco(s)");
    expect(nomeEmbalagemVariavel("galao")).toBe("galão(ões)");
    expect(nomeEmbalagemVariavel(null)).toBe("embalagem(ns)");
  });

  it("descreve a embalagem com o conteúdo, como no estoque", () => {
    expect(unidadeEmEmbalagens("pacote", 200, "Un")).toBe("pacote(s) de 200 Un");
    expect(unidadeEmEmbalagens(null, 500, "mL")).toBe("embalagem(ns) de 500 mL");
  });

  it("rótulos para tela", () => {
    expect(rotuloTipoEmbalagem("kit")).toBe("Kit");
    expect(nomeEmbalagemMaiusculo("pacote")).toBe("Pacotes");
    expect(nomeEmbalagemMaiusculo("pacote", 1)).toBe("Pacote");
    expect(nomeEmbalagemMaiusculo(null)).toBe("Embalagens");
  });
});
