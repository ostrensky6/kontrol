import { describe, expect, it } from "vitest";
import { montarEtapasProposta, ORDEM_ETAPAS, vizinhasEtapa, type EntradaEtapasProposta } from "./etapas-proposta";

const base: EntradaEtapasProposta = {
  demandaId: 7,
  modalidade: "analises",
  demandaCompleta: true,
  demandaFaltante: 0,
  laboratorioStatus: "pendente",
  laboratorioLabel: "Pendente",
  projetoStatus: "pendente",
  projetoLabel: "Pendente",
  parametrosLiberados: false,
  orcamentoFinalPronto: false,
  versoesFinais: 0,
};

function etapa(modalidade: string, id: string, extra: Partial<EntradaEtapasProposta> = {}) {
  return montarEtapasProposta({ ...base, ...extra, modalidade }).find((item) => item.id === id);
}

const aplicaveis = (modalidade: string) =>
  montarEtapasProposta({ ...base, modalidade })
    .filter((e) => e.aplicavel)
    .map((e) => e.label);

describe("montarEtapasProposta — modelo único", () => {
  it("ordem e ids são fixos e incluem histórico", () => {
    const ids = montarEtapasProposta({ ...base, modalidade: "analises" }).map((e) => e.id);
    expect(ids).toEqual(ORDEM_ETAPAS);
    expect(ids).toEqual(["demanda", "laboratorio", "projeto", "parametros", "final", "historico"]);
  });

  it("parâmetros diz Preencher enquanto imposto ou lucro estiver em branco", () => {
    expect(etapa("analises", "parametros", { parametrosLiberados: true, parametrosEmBranco: true })?.status).toBe("Preencher");
    expect(etapa("analises", "parametros", { parametrosLiberados: true, parametrosEmBranco: false })?.status).toBe("Liberado");
    // os percentuais podem ser informados antes de os custos fecharem (auditoria de 30/12)
    expect(etapa("analises", "parametros", { parametrosEmBranco: true })?.status).toBe("Preencher");
  });

  it("cada etapa traz o modelo unificado completo", () => {
    const lab = etapa("analises", "laboratorio");
    expect(lab).toMatchObject({
      id: "laboratorio",
      label: "Orçamento laboratorial",
      aplicavel: true,
      obrigatoria: true,
    });
    expect(lab).toHaveProperty("estado");
    expect(lab).toHaveProperty("status");
    expect(lab?.href).toBe("/orcamento/demandas/7?etapa=laboratorio");
  });

  it("apenas análises: laboratório aplicável, projeto pulado", () => {
    expect(aplicaveis("analises")).toEqual([
      "Dados",
      "Orçamento laboratorial",
      "Parâmetros econômicos",
      "Proposta final",
      "Histórico e auditoria",
    ]);
    expect(etapa("analises", "laboratorio")).toMatchObject({ obrigatoria: true, estado: "ativo" });
    expect(etapa("analises", "projeto")).toMatchObject({ aplicavel: false, obrigatoria: false, estado: "pulado" });
  });

  it("apenas projeto: projeto aplicável, laboratório pulado", () => {
    expect(aplicaveis("projeto")).toEqual([
      "Dados",
      "Custos do projeto",
      "Parâmetros econômicos",
      "Proposta final",
      "Histórico e auditoria",
    ]);
    expect(etapa("projeto", "laboratorio")).toMatchObject({ aplicavel: false, estado: "pulado" });
    expect(etapa("projeto", "projeto")).toMatchObject({ obrigatoria: true, estado: "ativo" });
  });

  it("reconhece a modalidade canônica projeto_com_analises", () => {
    expect(aplicaveis("projeto_com_analises")).toEqual([
      "Dados",
      "Orçamento laboratorial",
      "Custos do projeto",
      "Parâmetros econômicos",
      "Proposta final",
      "Histórico e auditoria",
    ]);
    expect(etapa("projeto_com_analises", "laboratorio")).toMatchObject({ obrigatoria: true, estado: "ativo" });
    // laboratório pendente bloqueia projeto
    expect(etapa("projeto_com_analises", "projeto")).toMatchObject({ obrigatoria: true, estado: "bloqueado" });
  });

  it("reconhece as modalidades legadas como projeto+laboratório", () => {
    for (const legada of ["analises_projeto", "projeto_analises_custos"]) {
      expect(etapa(legada, "laboratorio")).toMatchObject({ aplicavel: true });
      expect(etapa(legada, "projeto")).toMatchObject({ aplicavel: true });
    }
  });

  it("libera projeto depois que laboratório deixa de estar pendente", () => {
    expect(
      etapa("projeto_com_analises", "projeto", {
        laboratorioStatus: "preenchido",
        laboratorioLabel: "Preenchido",
      }),
    ).toMatchObject({ obrigatoria: true, estado: "ativo" });
  });

  it("o tipo decide: orçamento só de análises não ganha etapa de projeto por estar ligado a um projeto", () => {
    expect(etapa("analises", "projeto")).toMatchObject({ aplicavel: false });
    expect(etapa("projeto_com_analises", "projeto")).toMatchObject({ aplicavel: true });
  });

  // Auditoria de 30/12: depois de emitir, a etapa continuava dizendo "Pronto".
  it("com proposta valendo, a etapa final diz a situação dela", () => {
    const pronta = { parametrosLiberados: true, orcamentoFinalPronto: true };
    expect(etapa("analises", "final", pronta)).toMatchObject({ status: "Pronto", estado: "pendente" });
    expect(etapa("analises", "final", { ...pronta, situacaoProposta: "enviada" })).toMatchObject({ status: "Enviada ao cliente", estado: "concluido" });
    expect(etapa("analises", "final", { ...pronta, situacaoProposta: "aprovada" })).toMatchObject({ status: "Aprovada", estado: "concluido" });
    // vencida ou recusada pede nova versão: a etapa continua por fazer
    expect(etapa("analises", "final", { ...pronta, situacaoProposta: "vencida" })).toMatchObject({ status: "Vencida", estado: "pendente" });
    // e vale mesmo com algo mudado depois da emissão
    expect(etapa("analises", "final", { situacaoProposta: "emitida" })).toMatchObject({ status: "Emitida" });
  });

  // Auditoria de 30/12: "Bloqueado" não dizia o que faltava, e a etapa dos percentuais nem estava travada.
  it("parâmetros e final dizem o que esperam, em vez de Bloqueado", () => {
    expect(etapa("projeto_com_analises", "parametros")).toMatchObject({ estado: "bloqueado", status: "Aguardando custos" });
    expect(etapa("projeto_com_analises", "final")).toMatchObject({ estado: "bloqueado", status: "Com pendências" });
  });

  it("dados incompletos não travam as etapas de custo (rodada de custos antes do escopo)", () => {
    const incompleta = { demandaCompleta: false, demandaFaltante: 25 };
    expect(etapa("projeto", "projeto", incompleta)).toMatchObject({ aplicavel: true, estado: "ativo" });
    expect(etapa("analises", "laboratorio", incompleta)).toMatchObject({ aplicavel: true, estado: "ativo" });
  });

  it("histórico nunca é obrigatório e reporta a contagem de versões", () => {
    expect(etapa("analises", "historico", { versoesFinais: 3 })).toMatchObject({
      obrigatoria: false,
      aplicavel: true,
      status: "3 versões",
    });
  });
});

describe("vizinhasEtapa — anterior e próxima", () => {
  it("apenas projeto: Dados → Custos do projeto → Parâmetros → Proposta", () => {
    expect(vizinhasEtapa("projeto", "demanda")).toEqual({ anterior: null, proxima: "projeto" });
    expect(vizinhasEtapa("projeto", "projeto")).toEqual({ anterior: "demanda", proxima: "parametros" });
    expect(vizinhasEtapa("projeto", "parametros")).toEqual({ anterior: "projeto", proxima: "final" });
    expect(vizinhasEtapa("projeto", "final")).toEqual({ anterior: "parametros", proxima: null });
  });

  it("projeto com análises passa pelo laboratório antes do projeto", () => {
    expect(vizinhasEtapa("projeto_com_analises", "demanda").proxima).toBe("laboratorio");
    expect(vizinhasEtapa("projeto_com_analises", "laboratorio")).toEqual({ anterior: "demanda", proxima: "projeto" });
  });

  it("apenas análises pula o projeto", () => {
    expect(vizinhasEtapa("analises", "laboratorio")).toEqual({ anterior: "demanda", proxima: "parametros" });
  });

  it("histórico volta para a proposta final", () => {
    expect(vizinhasEtapa("projeto", "historico")).toEqual({ anterior: "final", proxima: null });
  });
});
