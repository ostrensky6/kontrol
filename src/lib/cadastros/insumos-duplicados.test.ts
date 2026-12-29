import { describe, expect, it } from "vitest";

import { chaveDoPar, mensagemDuplicados, paresDaIa, paresPorRegra, type InsumoComparavel } from "./insumos-duplicados";

const insumo = (id: number, especificacao: string, resto: Partial<InsumoComparavel> = {}): InsumoComparavel => ({ id, especificacao, ...resto });
const nada = new Set<string>();
const resumo = (pares: ReturnType<typeof paresPorRegra>) => pares.map(({ a, b, motivo }) => `${a.id}-${b.id} ${motivo}`);

describe("paresPorRegra", () => {
  it("aponta o mesmo código do fabricante, com ou sem a marca escrita", () => {
    const lista = [
      insumo(9, "Kit de extração", { fabricante: "Qiagen", codigo_fabricante: "69504" }),
      insumo(4, "DNeasy Blood & Tissue", { fabricante: null, codigo_fabricante: "69 504" }),
      insumo(5, "Outro kit", { fabricante: "Zymo", codigo_fabricante: "69504" }),
    ];
    expect(resumo(paresPorRegra(lista, nada))).toEqual(["4-9 Mesmo código do fabricante", "4-5 Mesmo código do fabricante"]);
  });

  it("código curto só vale com a mesma marca", () => {
    expect(paresPorRegra([insumo(1, "Luva", { codigo_fabricante: "10" }), insumo(2, "Tubo", { codigo_fabricante: "10" })], nada)).toEqual([]);
    expect(paresPorRegra([insumo(1, "Luva", { fabricante: "X", codigo_fabricante: "10" }), insumo(2, "Luva P", { fabricante: "x", codigo_fabricante: "10" })], nada)).toHaveLength(1);
  });

  it("aponta o mesmo nome sem ligar para acento e maiúscula, menos quando a marca ou o código diferem", () => {
    const par = (a: Partial<InsumoComparavel>, b: Partial<InsumoComparavel>) => resumo(paresPorRegra([insumo(1, "Álcool 70%", a), insumo(2, "alcool 70%", b)], nada));
    expect(par({}, { fabricante: "Itajá" })).toEqual(["1-2 Mesmo nome"]);
    expect(par({ fabricante: "Rioquímica" }, { fabricante: "Itajá" })).toEqual([]);
    expect(par({ codigo_fabricante: "A1" }, { codigo_fabricante: "B2" })).toEqual([]);
  });

  it("nome parecido, mas com tamanho diferente, não é repetido", () => {
    expect(paresPorRegra([insumo(1, "Ponteira 200 µL"), insumo(2, "Ponteira 1000 µL")], nada)).toEqual([]);
  });

  it("não repete o par já conferido como diferente", () => {
    expect(paresPorRegra([insumo(8, "Etanol"), insumo(3, "Etanol")], new Set([chaveDoPar(8, 3)]))).toEqual([]);
  });
});

describe("com a IA", () => {
  const lista = [insumo(3, "Etanol absoluto", { fabricante: "Merck", codigo_fabricante: "1009", quantidade_embalagem: "1000", unidade: "mL" }), insumo(8, "Álcool etílico absoluto"), insumo(9, "Luva P")];

  it("manda só o que identifica o produto", () => {
    const mensagem = mensagemDuplicados([{ ...lista[0], custo_unitario: 99.9, fornecedor: "Loja sigilosa" } as InsumoComparavel, lista[1]]);
    expect(mensagem).toContain("3. Etanol absoluto | marca Merck | código 1009 | embalagem 1000 mL");
    expect(mensagem).toContain("8. Álcool etílico absoluto");
    expect(mensagem).not.toMatch(/99|sigilosa/);
  });

  it("aceita só pares de insumos da lista, uma vez cada, e nunca os já apontados ou conferidos", () => {
    const pares = [
      { a: 8, b: 3, motivo: "mesmo produto com outro nome" },
      { a: 3, b: 8, motivo: "de novo" },
      { a: 3, b: 3, motivo: "o mesmo" },
      { a: 3, b: 777, motivo: "não existe" },
      { a: 8, b: 9, motivo: "já conferido" },
      { a: "x", b: null },
      null,
    ];
    expect(resumo(paresDaIa({ pares }, lista, new Set(["8-9"])))).toEqual(["3-8 mesmo produto com outro nome"]);
    expect(paresDaIa({}, lista, nada)).toEqual([]);
    expect(paresDaIa({ pares: "nenhum" }, lista, nada)).toEqual([]);
  });
});
