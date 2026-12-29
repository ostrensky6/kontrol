import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
const pode = vi.fn();
/** linhas da tabela simulada; o update respeita id e valor anterior, como o banco */
let tabela: { id: number; nome: string; valor: number }[] = [];
let erroNoId: number | null = null;
let abertas = 0;
let maximoAbertas = 0;
const updates: { tabela: string; payload: Record<string, unknown>; id: number }[] = [];

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/permissao-efetiva", () => ({ pode }));
vi.mock("@/lib/supabase/server", () => ({
  createClientUntyped: vi.fn(async () => ({
    from: (nome: string) => ({
      update: (payload: Record<string, unknown>) => {
        const filtros: Record<string, unknown> = {};
        const consulta = {
          eq(coluna: string, valor: unknown) { filtros[coluna] = valor; return consulta; },
          async select() {
            const id = Number(filtros.id);
            maximoAbertas = Math.max(maximoAbertas, ++abertas);
            await new Promise((ok) => setTimeout(ok, 1));
            abertas--;
            if (erroNoId === id) return { data: null, error: { message: "permission denied" } };
            const [coluna, valor] = Object.entries(payload)[0];
            const linha = tabela.find((l) => l.id === id && l.valor === filtros[coluna]);
            if (!linha) return { data: [], error: null };
            linha.valor = Number(valor);
            updates.push({ tabela: nome, payload, id });
            return { data: [{ id }], error: null };
          },
        };
        return consulta;
      },
    }),
  })),
}));

function formulario(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

describe("salvarPercentuaisCusteio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updates.length = 0;
    erroNoId = null;
    abertas = maximoAbertas = 0;
    pode.mockResolvedValue(true);
    tabela = [{ id: 1, nome: "Aluguel", valor: 0.5 }, { id: 2, nome: "Energia", valor: 0.5 }];
  });

  it("grava só as linhas que mudaram, na coluna do overhead", async () => {
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    const r = await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50", nome_1: "Aluguel", antes_2: "0.5", pct_2: "0.5", nome_2: "Energia" }));
    expect(r).toMatchObject({ ok: true, message: "1 porcentagem salva." });
    expect(updates).toEqual([{ tabela: "overhead", payload: { percentual_compensada: 50 }, id: 1 }]);
    expect(revalidatePath).toHaveBeenCalledWith("/custeio");
  });

  it("grava as linhas juntas: 17 porcentagens em produção levavam mais de 4 segundos, uma por vez", async () => {
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    const r = await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50", antes_2: "0.5", pct_2: "50" }));
    expect(r).toMatchObject({ ok: true, message: "2 porcentagens salvas." });
    expect(maximoAbertas).toBe(2);
  });

  it("grava a dedicação dos técnicos", async () => {
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "tecnicos", antes_1: "0.5", pct_1: "25" }));
    expect(updates).toEqual([{ tabela: "tecnicos", payload: { percentual_dedicado: 25 }, id: 1 }]);
  });

  it("não passa por cima de quem mudou a mesma linha antes, e diz qual foi", async () => {
    tabela[1].valor = 40;
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    const r = await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50", nome_1: "Aluguel", antes_2: "0.5", pct_2: "50", nome_2: "Energia" }));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/1 porcentagem salva/);
    expect(r.message).toMatch(/Energia/);
    expect(tabela[1].valor).toBe(40);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("erro do banco no meio diz o que ficou de fora", async () => {
    erroNoId = 2;
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    const r = await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50", nome_1: "Aluguel", antes_2: "0.5", pct_2: "50", nome_2: "Energia" }));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Energia/);
    expect(r.message).not.toMatch(/permission denied/);
  });

  it("não grava nada com valor inválido, sem permissão ou em outro cadastro", async () => {
    const { salvarPercentuaisCusteio } = await import("./percentuais-custeio");
    const invalido = await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50", antes_2: "0.5", pct_2: "150" }));
    expect(invalido).toMatchObject({ ok: false, errors: { pct_2: expect.any(String) } });
    pode.mockResolvedValue(false);
    expect((await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "overhead", antes_1: "0.5", pct_1: "50" }))).ok).toBe(false);
    pode.mockResolvedValue(true);
    expect((await salvarPercentuaisCusteio({ ok: false }, formulario({ slug: "insumos", antes_1: "0.5", pct_1: "50" }))).ok).toBe(false);
    expect(updates).toEqual([]);
  });
});
