import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { lerOrcamentosDoInicio } from "./orcamentos-inicio-dados";

type Tabelas = Record<string, Array<Record<string, unknown>> | { erro: string }>;

/** Cliente de mentira: devolve as linhas da tabela pedida, em páginas, ou o erro dela. */
function cliente(tabelas: Tabelas) {
  const lidas: string[] = [];
  const consulta = (tabela: string) => {
    const resposta = tabelas[tabela];
    const fim = {
      select: () => fim,
      order: () => fim,
      range: (de: number, ate: number) => {
        lidas.push(tabela);
        return Promise.resolve(
          resposta == null || Array.isArray(resposta)
            ? { data: (resposta ?? []).slice(de, ate + 1), error: null }
            : { data: null, error: { message: resposta.erro } },
        );
      },
    };
    return fim;
  };
  return { from: consulta, lidas };
}

const HOJE = "2026-12-30";
const BASE: Tabelas = {
  orcamento_final_versoes: [
    { id: 1, demanda_id: 1, status: "enviado", valido_ate: "2027-01-20" },
    { id: 2, demanda_id: 2, status: "emitido", valido_ate: "2026-12-01" }, // vencida
    { id: 3, demanda_id: 3, status: "aprovado", valido_ate: "2027-01-20" },
  ],
  demandas_propostas: [
    { id: 1, status: "orcada" },
    { id: 2, status: "orcada" },
    { id: 3, status: "aprovada" },
    { id: 4, status: "em_orcamento" },
  ],
  // custo de laboratório com a revisão concluída ("enviado" no banco) não é proposta enviada:
  // o orçamento fica em revisão, como na lista de Orçamentos
  orcamentos: [{ id: 9, demanda_id: 4, status: "enviado", status_operacional: "revisado" }],
  orcamento_projetos: [],
};

describe("leitura dos números de Orçamentos no Início", () => {
  it("conta só as propostas que esperam o cliente e monta o funil pelas fases", async () => {
    const db = cliente(BASE);
    const lido = await lerOrcamentosDoInicio(db as never, { comFunil: true, hoje: HOJE });
    expect(lido.erro).toBe(false);
    expect(lido.comOCliente).toBe(1);
    expect(lido.funil).toEqual([
      { status: "Elaboração", total: 0 },
      { status: "Revisão", total: 1 },
      { status: "Emitidas", total: 2 },
      { status: "Aprovadas", total: 1 },
      { status: "Recusadas", total: 0 },
    ]);
  });

  it("sem o funil, lê só as propostas", async () => {
    const db = cliente(BASE);
    const lido = await lerOrcamentosDoInicio(db as never, { comFunil: false, hoje: HOJE });
    expect(lido).toEqual({ comOCliente: 1, funil: null, erro: false });
    expect(db.lidas).toEqual(["orcamento_final_versoes"]);
  });

  it("leitura das propostas que falha não vira zero", async () => {
    const db = cliente({ ...BASE, orcamento_final_versoes: { erro: "tempo esgotado" } });
    const lido = await lerOrcamentosDoInicio(db as never, { comFunil: true, hoje: HOJE });
    expect(lido).toEqual({ comOCliente: null, funil: null, erro: true });
  });

  it("falha só numa leitura do funil: o número fica, o gráfico some", async () => {
    const db = cliente({ ...BASE, orcamentos: { erro: "tempo esgotado" } });
    const lido = await lerOrcamentosDoInicio(db as never, { comFunil: true, hoje: HOJE });
    expect(lido).toEqual({ comOCliente: 1, funil: null, erro: true });
  });

  it("lê além da primeira página", async () => {
    const muitas = Array.from({ length: 1001 }, (_, i) => ({ id: i + 1, demanda_id: i + 1, status: "enviado", valido_ate: "2027-01-20" }));
    const db = cliente({ ...BASE, orcamento_final_versoes: muitas });
    const lido = await lerOrcamentosDoInicio(db as never, { comFunil: false, hoje: HOJE });
    expect(lido.comOCliente).toBe(1001);
  });
});
