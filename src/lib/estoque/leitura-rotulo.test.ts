import { describe, expect, it } from "vitest";

import { interpretarRotulo, mensagemRotulo } from "./leitura-rotulo";

const ESPERADO = { nome: "Taq DNA polimerase 500 U", codigoFabricante: "M0273-S", conteudo: 500, unidade: "mL" };
const LIDO = { lote: "10147382", validade: "2028-04-15", fabricacao: "2026-04-15", produto: "Taq DNA Polymerase", codigo: "M0273S", conteudo: 500, unidade: "mL", mesmo_produto: "sim", duvida: null };
const ler = (mudou: object = {}, esperado = {}) => interpretarRotulo({ ...LIDO, ...mudou }, { ...ESPERADO, ...esperado }, "2026-12-29");

describe("rótulo na chegada", () => {
  it("rótulo que confere preenche lote e validade, sem aviso", () => {
    expect(ler()).toEqual({ campos: { codigo: "10147382", validade: "2028-04-15" }, avisos: [] });
  });

  it.each([["2028-02", "2028-02-29"], ["2027-06", "2027-06-30"], ["2027-12", "2027-12-31"]])("só mês e ano (%s) vale até o último dia (%s)", (validade, dia) => {
    expect(ler({ validade })).toEqual({ campos: { codigo: "10147382", validade: dia }, avisos: ["O rótulo só traz mês e ano: preenchi o último dia do mês."] });
  });

  it("data impossível, ausente ou anterior à fabricação fica para a pessoa", () => {
    for (const validade of ["2028-13", "2028-02-31", "abril de 2028", null, 2028]) expect(ler({ validade }).campos.validade).toBe("");
    const trocadas = ler({ validade: "2026-04-15", fabricacao: "2028-04-15" });
    expect(trocadas.campos.validade).toBe("");
    expect(trocadas.avisos).toEqual(["A validade lida não é depois da fabricação. Preencha a validade à mão."]);
  });

  it("material vencido entra com a data e com o aviso", () => {
    expect(ler({ validade: "2026-12-28", fabricacao: null })).toEqual({ campos: { codigo: "10147382", validade: "2026-12-28" }, avisos: ["O material venceu em 28/12/2026."] });
    expect(ler({ validade: "2026-12-29", fabricacao: null }).avisos).toEqual([]);
  });

  it("código do fabricante: sufixo de embalagem confere; outro código avisa", () => {
    expect(ler({ codigo: "M0273" }).avisos).toEqual([]);
    expect(ler({ codigo: "M0491S" }).avisos).toEqual(["Código no rótulo: M0491S. No cadastro: M0273-S. Confira se é o mesmo produto."]);
    // com o código igual, a dúvida da IA sobre o nome em inglês não atrapalha
    expect(ler({ mesmo_produto: "não" }).avisos).toEqual([]);
  });

  it("sem código para comparar, vale o que a IA achou do nome", () => {
    expect(ler({ codigo: null, mesmo_produto: "não", produto: "Agarose" }).avisos).toEqual(["O rótulo parece de outro produto: Agarose. Confira antes de registrar."]);
    expect(ler({ codigo: null, mesmo_produto: "talvez" }).avisos).toEqual([]);
  });

  it("conteúdo diferente avisa só quando a unidade é a mesma", () => {
    expect(ler({ conteudo: 250, unidade: "ML" }).avisos).toEqual(["Conteúdo no rótulo: 250 ML. Esperado: 500 mL."]);
    expect(ler({ conteudo: 0.5, unidade: "L" }).avisos).toEqual([]);
    expect(ler({ conteudo: 250 }, { conteudo: null }).avisos).toEqual([]);
  });

  it("lote igual ao código do produto pede conferência; a dúvida da IA aparece", () => {
    expect(ler({ lote: "M0273S", duvida: "Lote borrado." }).avisos).toEqual(["O lote lido é igual ao código do produto. Confira no rótulo.", "Lote borrado."]);
  });
});

it("para o motor vão só o nome e o código do material", () => {
  expect(mensagemRotulo(ESPERADO)).toBe("Leia o rótulo em anexo.\n\nMaterial esperado: Taq DNA polimerase 500 U | código M0273-S");
});
