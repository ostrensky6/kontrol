import { describe, expect, it } from "vitest";

import { PENDENCIA_LABORATORIO_FORA_DO_TIPO } from "./orcamento-final";
import { pendenciasDeEmissao, type EntradaPendencias } from "./pendencias-emissao";

const PRONTO: EntradaPendencias = {
  demandaId: 7,
  dados: { completa: true, pendencias: [] },
  laboratorio: "revisado",
  projeto: "nao_exigido",
  consolidacao: [],
  percentuaisEmBranco: null,
  custosZero: 0,
  custoIncompleto: null,
  hrefLaboratorio: "/orcamento/12",
};

describe("pendenciasDeEmissao", () => {
  it("orçamento pronto não tem pendência", () => {
    expect(pendenciasDeEmissao(PRONTO)).toEqual([]);
  });

  it("cada pendência leva à etapa em que se resolve, na ordem do fluxo", () => {
    const lista = pendenciasDeEmissao({
      ...PRONTO,
      dados: { completa: false, pendencias: ["informar o cliente (cadastrado ou pelo nome)", "descrever o escopo ou a descrição"] },
      laboratorio: "pendente",
      projeto: "preenchido",
    });
    expect(lista).toEqual([
      { texto: "Informar o cliente (cadastrado ou pelo nome)", href: "/orcamento/demandas/7?etapa=demanda" },
      { texto: "Descrever o escopo ou a descrição", href: "/orcamento/demandas/7?etapa=demanda" },
      { texto: "Incluir as análises e as quantidades", href: "/orcamento/demandas/7?etapa=laboratorio" },
      { texto: "Concluir a revisão dos custos do projeto", href: "/orcamento/demandas/7?etapa=projeto" },
    ]);
  });

  it("não repete a revisão que a consolidação também cobra", () => {
    const lista = pendenciasDeEmissao({
      ...PRONTO,
      laboratorio: "preenchido",
      consolidacao: ["revisar custos laboratoriais", "a soma dos percentuais precisa ficar abaixo de 100%"],
    });
    expect(lista.map((p) => p.texto)).toEqual([
      "Concluir a revisão do orçamento laboratorial",
      "A soma dos percentuais precisa ficar abaixo de 100%",
    ]);
    expect(lista[1].href).toBe("/orcamento/demandas/7?etapa=parametros");
  });

  it("imposto e lucro em branco se resolvem nos Parâmetros", () => {
    expect(pendenciasDeEmissao({ ...PRONTO, percentuaisEmBranco: "Falta informar o imposto e o lucro" })).toEqual([
      { texto: "Falta informar o imposto e o lucro", href: "/orcamento/demandas/7?etapa=parametros" },
    ]);
  });

  it("item fora do tipo do orçamento se resolve em Dados", () => {
    const [p] = pendenciasDeEmissao({ ...PRONTO, consolidacao: [PENDENCIA_LABORATORIO_FORA_DO_TIPO] });
    expect(p.href).toBe("/orcamento/demandas/7?etapa=demanda");
  });

  it("custo incompleto leva ao orçamento do laboratório; custo zero, à proposta", () => {
    const lista = pendenciasDeEmissao({ ...PRONTO, custoIncompleto: "Custo incompleto em 16S.", custosZero: 2 });
    expect(lista).toEqual([
      { texto: "Custo incompleto em 16S.", href: "/orcamento/12" },
      { texto: "2 itens com custo zero sem justificativa", href: "/orcamento/demandas/7?etapa=final#bloqueios-emissao" },
    ]);
    expect(pendenciasDeEmissao({ ...PRONTO, custosZero: 1 })[0].texto).toBe("1 item com custo zero sem justificativa");
  });
});
