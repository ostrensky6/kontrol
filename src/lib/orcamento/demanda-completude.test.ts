import { describe, expect, it } from "vitest";
import { avaliarCompletudeDemanda } from "./demanda-completude";

describe("avaliarCompletudeDemanda", () => {
  it("considera demanda de analises completa com cliente e escopo", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Analises de agua",
      cliente_nome: "Cliente",
      modalidade: "analises",
      instituicao: "ATGC",
      escopo_preliminar: "10 amostras",
      matriz_amostra: "Água",
      quantidade_amostras_estimada: 10,
    });

    expect(resultado).toEqual({
      completa: true,
      faltante: 0,
      pendencias: [],
    });
  });

  it("não exige projeto vinculado: o orçamento vem antes de o projeto existir", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Projeto ambiental",
      cliente_nome: "Cliente",
      modalidade: "projeto",
      instituicao: "GIA / UFPR",
      descricao: "Escopo inicial",
    });

    expect(resultado).toEqual({ completa: true, faltante: 0, pendencias: [] });
  });

  it("apenas projeto sem escopo nem descrição continua incompleto", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Projeto ambiental",
      cliente_nome: "Cliente",
      modalidade: "projeto",
      instituicao: "ATGC",
    });

    expect(resultado.completa).toBe(false);
    expect(resultado.faltante).toBe(20);
    expect(resultado.pendencias).toEqual(["descrever o escopo ou a descrição"]);
  });

  it("calcula percentual proporcional aos criterios pendentes", () => {
    const resultado = avaliarCompletudeDemanda({
      modalidade: "analises",
    });

    expect(resultado.completa).toBe(false);
    expect(resultado.faltante).toBe(86);
    expect(resultado.pendencias).toEqual([
      "informar o título",
      "escolher a empresa emissora",
      "informar o cliente (cadastrado ou pelo nome)",
      "descrever o escopo ou a descrição",
      "informar matriz ou tipo de amostra",
      "informar quantidade estimada de amostras",
    ]);
  });

  it("exige matriz e quantidade para modalidades com analises", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Análises",
      cliente_nome: "Cliente",
      modalidade: "analises",
      instituicao: "ATGC",
      escopo_preliminar: "Escopo",
    });

    expect(resultado.completa).toBe(false);
    expect(resultado.pendencias).toEqual([
      "informar matriz ou tipo de amostra",
      "informar quantidade estimada de amostras",
    ]);
  });

  // Auditoria de 30/12: em branco, a proposta saía como GIA / UFPR sem ninguém escolher.
  it("sem empresa emissora escolhida, o orçamento não está pronto para emitir", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Analises de agua",
      cliente_nome: "Cliente",
      modalidade: "analises",
      escopo_preliminar: "10 amostras",
      matriz_amostra: "Água",
      quantidade_amostras_estimada: 10,
    });

    expect(resultado.completa).toBe(false);
    expect(resultado.pendencias).toEqual(["escolher a empresa emissora"]);
  });

  it("texto antigo que não é GIA / UFPR nem ATGC não vale como empresa emissora", () => {
    const resultado = avaliarCompletudeDemanda({
      titulo: "Projeto ambiental",
      cliente_nome: "Cliente",
      modalidade: "projeto",
      instituicao: "Laboratório",
      descricao: "Escopo inicial",
    });

    expect(resultado.pendencias).toEqual(["escolher a empresa emissora"]);
  });
});
