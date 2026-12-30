import { describe, expect, it, vi } from "vitest";
import { ehSegundaEmBrasilia, gerarResumoSemanal, textoResumo, type ClienteResumo } from "./resumo-semanal";

const SEGUNDA = new Date("2026-11-09T13:15:00Z"); // 10:15 em Brasília

function cliente(opcoes: { jaTem?: number; propostas?: Record<string, unknown>[] } = {}) {
  const insert = vi.fn(async (..._a: unknown[]) => ({ error: null }));
  const contagens: Record<string, number> = { notificacoes: opcoes.jaTem ?? 0, pedidos_internos: 2, v_equipamento_avisos: 1 };
  const c = {
    from: (tabela: string) => {
      const resposta = tabela === "v_alertas_estoque"
        ? { data: [{ tipo: "reposicao", insumo_id: 1 }, { tipo: "reposicao", insumo_id: 1 }, { tipo: "vencido", insumo_id: 2 }], error: null }
        : tabela === "orcamento_final_versoes"
          ? { data: opcoes.propostas ?? [], error: null }
          : { data: [], error: null, count: contagens[tabela] ?? 0 };
      const f: Record<string, unknown> = {
        eq: () => f, gte: () => f, in: () => f,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(resposta).then(ok),
      };
      return { select: () => f, insert: (v: Record<string, unknown>) => insert(tabela, v) };
    },
  };
  return { c: c as unknown as ClienteResumo, insert };
}

describe("resumo semanal", () => {
  it("texto lista só o que está pendente", () => {
    expect(textoResumo({ alertas: { reposicao: 1, vencido: 2 }, pedidosEmValidacao: 3, equipamentosVencidos: 2, equipamentosProximos: 1, propostasVencendo: 2 }))
      .toBe("1 insumo abaixo do mínimo; 2 insumos vencidos; 3 pedidos internos aguardando validação; 2 manutenções ou calibrações vencidas sem encaminhamento; 1 manutenção ou calibração perto de vencer sem encaminhamento; 2 propostas sem resposta do cliente vencem em até 7 dias.");
    expect(textoResumo({ alertas: {}, pedidosEmValidacao: 0, equipamentosVencidos: 0, equipamentosProximos: 0, propostasVencendo: 0 })).toBe("Nada pendente nesta semana.");
  });

  it("segunda-feira no horário de Brasília", () => {
    expect(ehSegundaEmBrasilia(SEGUNDA)).toBe(true);
    expect(ehSegundaEmBrasilia(new Date("2026-11-10T02:00:00Z"))).toBe(true); // ainda segunda 23h em Brasília
    expect(ehSegundaEmBrasilia(new Date("2026-11-10T13:00:00Z"))).toBe(false);
  });

  it("grava um aviso para coordenador ou acima, uma vez por semana", async () => {
    const { c, insert } = cliente();
    expect(await gerarResumoSemanal(c, SEGUNDA)).toEqual({ gerado: true });
    expect(insert).toHaveBeenCalledWith("notificacoes", expect.objectContaining({
      tipo: "sistema", entidade_tipo: "resumo_semanal", papel_destino: "coordenador",
      corpo: expect.stringContaining("1 insumo abaixo do mínimo"),
    }));
    const outro = cliente({ jaTem: 1 });
    expect(await gerarResumoSemanal(outro.c, SEGUNDA)).toEqual({ gerado: false, motivo: "ja_enviado" });
    expect(outro.insert).not.toHaveBeenCalled();
  });

  it("conta só a proposta mais nova, sem resposta e que vence em até 7 dias", async () => {
    const versao = (id: number, demanda_id: number, v: number, status: string, valido_ate: string) => ({ id, demanda_id, versao: v, numero: `P${id}`, status, valido_ate });
    const { c, insert } = cliente({
      propostas: [
        versao(1, 10, 1, "emitido", "2026-11-12"), // substituída pela versão 2, que vence depois
        versao(2, 10, 2, "emitido", "2026-12-30"),
        versao(3, 11, 1, "enviado", "2026-11-13"), // esta conta
        versao(4, 12, 1, "aprovado", "2026-11-13"),
      ],
    });
    await gerarResumoSemanal(c, SEGUNDA);
    expect(insert).toHaveBeenCalledWith("notificacoes", expect.objectContaining({
      corpo: expect.stringContaining("; 1 proposta sem resposta do cliente vence em até 7 dias."),
    }));
  });

  it("fora da segunda não faz nada", async () => {
    const { c, insert } = cliente();
    expect((await gerarResumoSemanal(c, new Date("2026-11-11T13:00:00Z"))).gerado).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });
});
