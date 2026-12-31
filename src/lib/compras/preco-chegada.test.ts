import { describe, expect, it } from "vitest";

import { avisoPrecoChegada, frasePrecoDoCadastro, lerPrecoDigitado, rotuloPrecoNota } from "./preco-chegada";

const frasco = { emEmbalagens: true, tipoEmbalagem: "frasco", unidade: "g", conteudo: 500, custoUnitarioCadastro: 2 };
const semNbsp = (texto: string) => texto.replace(/\u00a0/g, " ");
const aviso = (preco: number | null, base: Partial<typeof frasco> | Record<string, unknown> = {}) => {
  const lido = avisoPrecoChegada({ ...frasco, ...base, preco });
  return { ...lido, texto: semNbsp(lido.texto) };
};

describe("preço na chegada da compra", () => {
  it("pede o preço na medida em que o item foi comprado", () => {
    expect(rotuloPrecoNota(frasco)).toBe("Preço de cada frasco na nota (R$)");
    expect(rotuloPrecoNota({ emEmbalagens: true, tipoEmbalagem: null, unidade: "g" })).toBe("Preço de cada embalagem na nota (R$)");
    expect(rotuloPrecoNota({ emEmbalagens: false, tipoEmbalagem: null, unidade: "mL" })).toBe("Preço por mL na nota (R$)");
    expect(rotuloPrecoNota({ emEmbalagens: false, tipoEmbalagem: null, unidade: null })).toBe("Preço por unidade na nota (R$)");
  });

  it("diz de quanto para quanto o cadastro vai", () => {
    expect(aviso(1200)).toEqual({ texto: "No cadastro: R$ 1.000,00. Ao confirmar, passa a R$ 1.200,00.", conferir: false });
  });

  it("não anuncia mudança quando o preço é o mesmo", () => {
    expect(aviso(1000)).toEqual({ texto: "Igual ao preço do cadastro.", conferir: false });
  });

  it("sem preço, avisa que o cadastro não muda", () => {
    expect(aviso(null).texto).toBe("Sem o preço, o cadastro do insumo não muda.");
  });

  it("compara no conteúdo que chegou, não no do cadastro", () => {
    // 250 g ao preço do cadastro (R$ 2 por g) sairiam por R$ 500
    expect(aviso(700, { conteudo: 250 }).texto).toBe("No cadastro: R$ 500,00. Ao confirmar, passa a R$ 700,00.");
  });

  it("pede conferência quando o preço dobra ou cai pela metade", () => {
    expect(aviso(16.71, { custoUnitarioCadastro: 3.342 })).toEqual({
      texto: "No cadastro: R$ 1.671,00. Ao confirmar, passa a R$ 16,71. A diferença é grande: confira o valor.",
      conferir: true,
    });
    expect(aviso(2000).conferir).toBe(true);
    expect(aviso(1999).conferir).toBe(false);
    expect(aviso(501).conferir).toBe(false);
    expect(aviso(500).conferir).toBe(true);
  });

  it("mostra as casas que faltam no preço por unidade", () => {
    const porVolume = { emEmbalagens: false, unidade: "mL", conteudo: 1000, custoUnitarioCadastro: 0.1 };
    expect(aviso(0.125, porVolume).texto).toBe("No cadastro: R$ 0,10. Ao confirmar, passa a R$ 0,125.");
  });

  it("insumo sem preço no cadastro ganha o primeiro", () => {
    expect(aviso(1200, { custoUnitarioCadastro: null })).toEqual({
      texto: "O insumo está sem preço no cadastro. Ao confirmar, passa a R$ 1.200,00.",
      conferir: false,
    });
  });

  it("sem o conteúdo da embalagem, o cadastro fica como está", () => {
    expect(aviso(1200, { conteudo: null }).texto).toBe(
      "Vale só para este lote: sem o conteúdo da embalagem, o cadastro do insumo não muda.",
    );
  });

  it("lê o que foi digitado: vazio é sem preço, zero e texto são recusados", () => {
    expect(lerPrecoDigitado("")).toEqual({ ok: true, preco: null });
    expect(lerPrecoDigitado(null)).toEqual({ ok: true, preco: null });
    expect(lerPrecoDigitado("1200.5")).toEqual({ ok: true, preco: 1200.5 });
    for (const errado of ["0", "-3", "abc"]) {
      expect(lerPrecoDigitado(errado)).toEqual({
        ok: false,
        message: "O preço deve ser maior que zero. Se não souber, deixe em branco.",
      });
    }
  });

  it("conta a mudança gravada, pelo preço da embalagem", () => {
    const anterior = { custo_unitario: 2, custo_total_embalagem: 1000 };
    const novo = { custo_unitario: 2.4, custo_total_embalagem: 1200 };
    expect(semNbsp(frasePrecoDoCadastro(anterior, novo) ?? "")).toBe("preço do cadastro de R$ 1.000,00 para R$ 1.200,00");
    expect(frasePrecoDoCadastro(anterior, anterior)).toBeNull();
    expect(frasePrecoDoCadastro(null, novo)).toBeNull();
    expect(semNbsp(frasePrecoDoCadastro({ custo_unitario: null, custo_total_embalagem: null }, novo) ?? "")).toBe(
      "preço do cadastro agora R$ 1.200,00",
    );
    expect(semNbsp(frasePrecoDoCadastro({ custo_unitario: 0.1, custo_total_embalagem: null }, { custo_unitario: 0.125, custo_total_embalagem: null }) ?? "")).toBe(
      "preço do cadastro de R$ 0,10 para R$ 0,125",
    );
  });
});
