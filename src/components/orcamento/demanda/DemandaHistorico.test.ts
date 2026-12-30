import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DemandaHistorico } from "./DemandaHistorico";

type Props = Parameters<typeof DemandaHistorico>[0];

function html(extras: Partial<Props> = {}) {
  const props = {
    classePasso: "",
    fase: "Emitida",
    hoje: "2026-12-30",
    demanda: { id: 7, status: "orcada", completude_atualizada_em: "2026-12-20T12:00:00Z" },
    completudeDemanda: { completa: true, faltante: 0, pendencias: [] },
    todosOrcamentosAnalises: [{ id: 11, status: "enviado", data_orcamento: "2026-12-10", orcamento_itens: [] }],
    todosOrcamentosProjeto: [{ id: 21, status: "rascunho", data_orcamento: "2026-12-11", titulo: "Campo", orcamento_projeto_custos: [], orcamento_projeto_analises: [] }],
    versoesFinais: [
      { id: 32, versao: 2, numero: "106/2026-v2", status: "enviado", total_final: 2234.23, valido_ate: "2027-01-20", criado_em: "2026-12-21T12:00:00Z" },
      { id: 31, versao: 1, numero: "106/2026", status: "emitido", total_final: 2000, valido_ate: "2026-12-15", criado_em: "2026-12-01T12:00:00Z" },
    ],
    ...extras,
  } as unknown as Props;
  return renderToStaticMarkup(createElement(DemandaHistorico, props));
}

// Auditoria de 30/12: o contador dizia 3 com 4 linhas, as propostas apareciam como
// "Orçamento final", nenhuma linha abria o registro e a vencida aparecia como emitida.
describe("etapa Histórico e auditoria do orçamento", () => {
  it("conta todas as linhas da tabela, inclusive a do próprio orçamento", () => {
    expect(html()).toContain("5 registros");
    expect(html({ versoesFinais: [], todosOrcamentosProjeto: [], todosOrcamentosAnalises: [] })).toContain("1 registro<");
  });

  it("chama a proposta de Proposta, com a situação de hoje", () => {
    const saida = html();
    expect(saida).not.toContain("Orçamento final");
    expect(saida).toContain(">Proposta<");
    expect(saida).toContain("Enviada");
    // validade passada: vencida, mesmo antes de a rotina da noite gravar
    expect(saida).toContain("Vencida");
  });

  it("cada registro abre a tela dele", () => {
    const saida = html();
    expect(saida).toContain('href="/orcamento/final/32"');
    expect(saida).toContain('href="/orcamento/final/31"');
    expect(saida).toContain('href="/orcamento/11"');
    expect(saida).toContain('href="/orcamento/demandas/7?etapa=projeto"');
  });

  it("o orçamento aparece com a mesma fase do cabeçalho, e os custos sem a palavra Enviado", () => {
    const saida = html();
    expect(saida).toContain("Emitida");
    expect(saida).not.toContain("Orçada");
    expect(saida).toContain("Revisado");
    expect(saida).not.toContain("Enviado<");
  });
});
