import { describe, expect, it } from "vitest";

import { copiarOrcamento, type OrigemCopia } from "./copiar-orcamento";

const ORIGEM: OrigemCopia = {
  demanda: {
    titulo: "Monitoramento de reservatório",
    modalidade: "analises",
    instituicao: "ATGC",
    descricao: "Análise de DNA ambiental.",
    escopo_preliminar: null,
    matriz_amostra: "AGUA",
    quantidade_amostras_estimada: 12,
    prazo_tecnico_dias: 30,
  },
  grupos: [
    { id: 1, identificacao: "Grupo A", tipo_matriz: "AGUA", quantidade_amostras: 8, unidade: "amostras", observacao: "filtro 0,45" },
    { id: 2, identificacao: "Grupo B", tipo_matriz: "SEDIMENTO", quantidade_amostras: 4, unidade: "amostras", observacao: null },
  ],
  analises: [
    { grupo_amostra_id: 1, codigo_analise: "qPCR_F", quantidade_amostras: 8, origem_quantidade: "padrao" },
    { grupo_amostra_id: 2, codigo_analise: "qPCR_F", quantidade_amostras: 4, origem_quantidade: "padrao" },
  ],
  itensLaboratorio: [{ codigo_analise: "qPCR_F", n_amostras: 12 }],
  ofertaveis: ["qPCR_F", "16S"],
  matrizes: ["AGUA", "SEDIMENTO"],
};

describe("copiarOrcamento", () => {
  it("leva serviço, grupos e quantidades; cliente, projeto e datas ficam em branco", () => {
    const { demanda, grupos, analises, fora } = copiarOrcamento(ORIGEM);
    expect(demanda).toEqual({
      titulo: "Monitoramento de reservatório (cópia)",
      modalidade: "analises",
      instituicao: "ATGC",
      descricao: "Análise de DNA ambiental.",
      matriz_amostra: "AGUA",
      quantidade_amostras_estimada: 12,
      prazo_tecnico_dias: 30,
    });
    // sem id: o novo orçamento cria os próprios grupos
    expect(grupos[0]).toEqual({ identificacao: "Grupo A", tipo_matriz: "AGUA", quantidade_amostras: 8, unidade: "amostras", observacao: "filtro 0,45" });
    expect(analises).toEqual([
      { grupo_identificacao: "Grupo A", codigo_analise: "qPCR_F", quantidade_amostras: 8, origem_quantidade: "padrao" },
      { grupo_identificacao: "Grupo B", codigo_analise: "qPCR_F", quantidade_amostras: 4, origem_quantidade: "padrao" },
    ]);
    expect(fora).toEqual([]);
  });

  it("modalidade gravada com o código antigo vem como uma das três que a tela oferece", () => {
    const com = (modalidade: string) => copiarOrcamento({ ...ORIGEM, demanda: { ...ORIGEM.demanda, modalidade } }).demanda.modalidade;
    expect(com("projeto_analises_custos")).toBe("projeto_com_analises");
    expect(com("projeto")).toBe("projeto");
  });

  it("escopo antigo entra na descrição, que é o campo que a pessoa revisa", () => {
    const com = (descricao: string | null, escopo_preliminar: string | null) =>
      copiarOrcamento({ ...ORIGEM, demanda: { ...ORIGEM.demanda, descricao, escopo_preliminar } }).demanda.descricao;
    expect(com(null, "Coleta em três pontos.")).toBe("Coleta em três pontos.");
    expect(com("Peixes.", "Coleta em três pontos.")).toBe("Peixes.\n\nColeta em três pontos.");
    expect(com("Peixes.", "Peixes.")).toBe("Peixes.");
    expect(com(null, null)).toBeNull();
  });

  it("copiar uma cópia não empilha o sufixo", () => {
    const { demanda } = copiarOrcamento({ ...ORIGEM, demanda: { ...ORIGEM.demanda, titulo: "Peixes (cópia)" } });
    expect(demanda.titulo).toBe("Peixes (cópia)");
  });

  it("vale o orçamento laboratorial quando ele mudou depois dos dados", () => {
    const { grupos, analises } = copiarOrcamento({
      ...ORIGEM,
      itensLaboratorio: [
        { codigo_analise: "qPCR_F", n_amostras: 20 },
        { codigo_analise: "16S", n_amostras: 10 },
      ],
    });
    expect(grupos).toEqual([{ identificacao: "Grupo A", tipo_matriz: "AGUA", quantidade_amostras: 20, unidade: "amostras", observacao: null }]);
    expect(analises).toEqual([
      { grupo_identificacao: "Grupo A", codigo_analise: "qPCR_F", quantidade_amostras: 20, origem_quantidade: "padrao" },
      { grupo_identificacao: "Grupo A", codigo_analise: "16S", quantidade_amostras: 10, origem_quantidade: "manual" },
    ]);
  });

  it("análise que saiu do catálogo não entra, e é avisada uma vez", () => {
    const { analises, fora } = copiarOrcamento({ ...ORIGEM, ofertaveis: ["16S"] });
    expect(analises).toEqual([]);
    expect(fora).toEqual(["qPCR_F"]);
  });

  it("orçamento antigo, sem grupos nem laboratório, abre com um grupo pela estimativa", () => {
    const { grupos, analises } = copiarOrcamento({ ...ORIGEM, grupos: [], analises: [], itensLaboratorio: [] });
    expect(grupos).toEqual([{ identificacao: "Grupo A", tipo_matriz: "AGUA", quantidade_amostras: 12, unidade: "amostras", observacao: null }]);
    expect(analises).toEqual([]);
  });

  it("matriz em texto livre de orçamento antigo não vira matriz do grupo", () => {
    const { grupos } = copiarOrcamento({
      ...ORIGEM,
      demanda: { ...ORIGEM.demanda, matriz_amostra: "AGUA; SEDIMENTO" },
      grupos: [],
      analises: [],
      itensLaboratorio: [],
    });
    expect(grupos[0].tipo_matriz).toBeNull();
  });

  it("dados sem grupo, mas com as mesmas quantidades do laboratório, seguem os dados", () => {
    const { analises } = copiarOrcamento({
      ...ORIGEM,
      grupos: [],
      analises: [{ grupo_amostra_id: null, codigo_analise: "qPCR_F", quantidade_amostras: 12, origem_quantidade: "manual" }],
    });
    expect(analises).toEqual([{ grupo_identificacao: "Grupo A", codigo_analise: "qPCR_F", quantidade_amostras: 12, origem_quantidade: "manual" }]);
  });
});
