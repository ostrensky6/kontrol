import { describe, expect, it } from "vitest";

import { analisesDoRascunho, interpretarRascunho, mensagemRascunho } from "./rascunho-ia";
import { textoParaPlano } from "./texto-rico";

const nomes = new Map([["Illumina_16S", "Metabarcoding 16S de bactérias"], ["qPCR_F", "qPCR de fungos"]]);
const analises = analisesDoRascunho(
  [
    { codigo_analise: "Illumina_16S", n_amostras: 8 },
    { codigo_analise: "Illumina_16S", n_amostras: "4" },
    { codigo_analise: "qPCR_F", n_amostras: 1 },
    { codigo_analise: "qPCR_F", n_amostras: null },
    { codigo_analise: "Coleta para a Prefeitura", n_amostras: 3 },
    { codigo_analise: null, n_amostras: 3 },
  ],
  nomes,
);

describe("rascunho da descrição da proposta", () => {
  it("manda só nome do catálogo e amostras, somando a mesma análise", () => {
    expect(mensagemRascunho(analises)).toBe("Análises contratadas:\n- Metabarcoding 16S de bactérias: 12 amostras\n- qPCR de fungos: 1 amostra");
  });

  it("monta apresentação, lista de etapas e entrega", () => {
    const rascunho = interpretarRascunho(
      { apresentacao: "Serão analisadas 12 amostras por 16S.", etapas: ["1) Extração do DNA.", "- Sequenciamento."], entrega: "Relatório técnico." },
      analises,
    );
    expect(rascunho?.texto.content.map((bloco) => bloco.type)).toEqual(["paragraph", "bulletList", "paragraph"]);
    expect(textoParaPlano(rascunho!.texto)).toBe("Serão analisadas 12 amostras por 16S.\n• Extração do DNA.\n• Sequenciamento.\nRelatório técnico.");
    expect(rascunho?.conferir).toEqual([]);
  });

  it("aponta número que não veio do orçamento e recusa resposta incompleta", () => {
    expect(interpretarRascunho({ apresentacao: "Em 30 dias, com 99% de acerto.", etapas: ["Extração."], entrega: null }, analises)?.conferir).toEqual(["30", "99"]);
    expect(interpretarRascunho({ apresentacao: "Texto.", etapas: [] }, analises)).toBeNull();
    expect(interpretarRascunho({ etapas: ["Extração."] }, analises)).toBeNull();
  });
});
