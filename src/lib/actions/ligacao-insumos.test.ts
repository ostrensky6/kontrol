import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
const pode = vi.fn();
/** linhas de insumo_analise simuladas; o update respeita os filtros, como o banco */
let receita: { id: number; codigo_analise: string; insumo_id: number | null }[] = [];
const insumoInativo = 99;

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/permissao-efetiva", () => ({ pode }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: () => ({
      update: ({ insumo_id }: { insumo_id: number }) => {
        let ids: number[] = [];
        let soSemLigacao = false;
        const consulta = {
          in(_c: string, valores: number[]) { ids = valores; return consulta; },
          is(coluna: string, valor: null) { soSemLigacao = coluna === "insumo_id" && valor === null; return consulta; },
          async select() {
            if (insumo_id === insumoInativo) return { data: null, error: { code: "55000", message: "Insumo inativo. Reative o cadastro para iniciar uma nova operação." } };
            const alvo = receita.filter((l) => ids.includes(l.id) && (!soSemLigacao || l.insumo_id === null));
            for (const l of alvo) l.insumo_id = insumo_id;
            return { data: alvo.map((l) => ({ id: l.id, codigo_analise: l.codigo_analise })), error: null };
          },
        };
        return consulta;
      },
    }),
  })),
}));

function formulario(grupos: { linhas: string; insumo: string; nome: string }[]) {
  const fd = new FormData();
  grupos.forEach((g, i) => {
    fd.append("grupo", String(i));
    fd.set(`linhas_${i}`, g.linhas);
    fd.set(`insumo_${i}`, g.insumo);
    fd.set(`nome_${i}`, g.nome);
  });
  return fd;
}

describe("ligarInsumosDasReceitas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pode.mockResolvedValue(true);
    receita = [
      { id: 1, codigo_analise: "qPCR_F", insumo_id: null },
      { id: 2, codigo_analise: "Sanger", insumo_id: null },
      { id: 3, codigo_analise: "Sanger", insumo_id: 5 },
    ];
  });

  it("liga todas as linhas do insumo, nas duas análises, e diz quantas", async () => {
    const { ligarInsumosDasReceitas } = await import("./ligacao-insumos");
    const r = await ligarInsumosDasReceitas({ ok: false }, formulario([{ linhas: "1,2", insumo: "7", nome: "Etanol" }]));
    expect(r).toEqual({ ok: true, message: "1 insumo ligado: 2 linhas de receita em 2 análises." });
    expect(receita.map((l) => l.insumo_id)).toEqual([7, 7, 5]);
    expect(revalidatePath).toHaveBeenCalledWith("/custeio");
  });

  it("não troca a ligação que outra pessoa já fez", async () => {
    const { ligarInsumosDasReceitas } = await import("./ligacao-insumos");
    const r = await ligarInsumosDasReceitas({ ok: false }, formulario([{ linhas: "3", insumo: "7", nome: "Etanol" }]));
    expect(r.ok).toBe(false);
    expect(r.message).toContain("Etanol");
    expect(receita[2].insumo_id).toBe(5);
  });

  it("um insumo recusado pelo banco não impede os outros, e aparece na mensagem", async () => {
    const { ligarInsumosDasReceitas } = await import("./ligacao-insumos");
    const r = await ligarInsumosDasReceitas({ ok: false }, formulario([
      { linhas: "1", insumo: String(insumoInativo), nome: "Etanol" },
      { linhas: "2", insumo: "7", nome: "Agarose" },
    ]));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/1 insumo ligado: 1 linha de receita em 1 análise\. Ficou de fora: Etanol \(Insumo inativo/);
    expect(receita.map((l) => l.insumo_id)).toEqual([null, 7, 5]);
  });

  it("marcado sem escolher o item: avisa e não grava nada", async () => {
    const { ligarInsumosDasReceitas } = await import("./ligacao-insumos");
    const r = await ligarInsumosDasReceitas({ ok: false }, formulario([{ linhas: "1", insumo: "", nome: "Etanol" }, { linhas: "2", insumo: "7", nome: "Agarose" }]));
    expect(r).toEqual({ ok: false, message: "Escolha o item do cadastro para: Etanol." });
    expect(receita.map((l) => l.insumo_id)).toEqual([null, null, 5]);
  });

  it("nada marcado e falta de permissão não gravam", async () => {
    const { ligarInsumosDasReceitas } = await import("./ligacao-insumos");
    expect((await ligarInsumosDasReceitas({ ok: false }, new FormData())).ok).toBe(false);
    pode.mockResolvedValue(false);
    const r = await ligarInsumosDasReceitas({ ok: false }, formulario([{ linhas: "1", insumo: "7", nome: "Etanol" }]));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/permissão/);
    expect(receita[0].insumo_id).toBeNull();
  });
});
