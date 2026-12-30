import { beforeEach, describe, expect, it, vi } from "vitest";

// Rodada 2 de 29/12: a hora digitada na reserva do equipamento é a do
// laboratório. No servidor publicado (UTC), 08:00 virava 05:00 na tela.

const rpc = vi.fn(async () => ({ data: 1, error: null as null | { message: string } }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/roles", () => ({
  usuarioAtual: vi.fn(async () => ({ id: "u1", nome: "Técnica", email: "tecnica@example.com", papel: "laboratorio" })),
}));

const respostas: Record<string, unknown> = {
  planejamento: { status_operacional: "rascunho", data_inicio_prevista: "2026-12-30", data_fim_prevista: "2026-12-31" },
  planejamento_itens: [{ codigo_analise: "qPCR_F" }],
  equipamento_unidades: { id: 5, equipamento_id: 2 },
  equipamento_analise: [{ equipamento_id: 2 }],
};

function cliente() {
  return {
    rpc,
    from: (tabela: string) => {
      const resposta = { data: respostas[tabela], error: null };
      const cadeia = {
        select: () => cadeia,
        eq: () => cadeia,
        in: () => cadeia,
        single: async () => resposta,
        then: (ok: (valor: typeof resposta) => unknown) => Promise.resolve(resposta).then(ok),
      };
      return cadeia;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => cliente()),
  createClientUntyped: vi.fn(async () => cliente()),
}));

function form(campos: Record<string, string>) {
  const formData = new FormData();
  for (const [chave, valor] of Object.entries({ planejamento_id: "10", equipamento_unidade_id: "5", ...campos })) formData.set(chave, valor);
  return formData;
}

describe("reservar equipamento do plano", () => {
  beforeEach(() => rpc.mockClear());

  it("grava o horário digitado no relógio de Brasília", async () => {
    const { reservarEquipamentoDoPlano } = await import("./planejamento");
    const resultado = await reservarEquipamentoDoPlano({ ok: false }, form({ data_inicio: "2026-12-30T08:00", data_fim: "2026-12-31T22:00" }));
    expect(resultado).toMatchObject({ ok: true });
    expect(rpc).toHaveBeenCalledWith(
      "reservar_equipamento_planejamento",
      expect.objectContaining({ p_data_inicio: "2026-12-30T11:00:00.000Z", p_data_fim: "2027-01-01T01:00:00.000Z" }),
    );
  });

  it("explica que os dias são os do plano, como o banco exige", async () => {
    const { reservarEquipamentoDoPlano } = await import("./planejamento");
    const resultado = await reservarEquipamentoDoPlano({ ok: false }, form({ data_inicio: "2026-12-30T08:00", data_fim: "2026-12-30T18:00" }));
    expect(resultado).toMatchObject({ ok: false });
    expect(resultado.message).toContain("começa em 30/12/2026 e termina em 31/12/2026");
    expect(rpc).not.toHaveBeenCalled();
  });
});
