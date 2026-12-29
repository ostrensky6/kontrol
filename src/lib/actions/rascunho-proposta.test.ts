import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
let recusa: { ok: false; message: string } | null = null;
vi.mock("@/lib/orcamento/permissao-acao", () => ({ recusaSemPermissao: async () => recusa }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { rascunharDescricaoDaProposta } from "./rascunho-proposta";

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  recusa = null;
  resetMockSupabaseStore();
  const store = getMockSupabaseStore();
  store.analises = [{ codigo: "16S", nome: "Metabarcoding 16S" }, { codigo: "QF", nome: "qPCR de fungos" }];
  store.orcamentos = [
    { id: 51, demanda_id: 7, status: "rascunho", cliente_nome: "Usina Secreta" },
    { id: 52, demanda_id: 7, status: "cancelado" },
    { id: 53, demanda_id: 8, status: "rascunho" },
  ];
  store.orcamento_itens = [
    { id: 1, orcamento_id: 51, codigo_analise: "16S", n_amostras: 12, preco_unitario: 777 },
    { id: 2, orcamento_id: 52, codigo_analise: "QF", n_amostras: 5 },
  ];
  store.orcamento_projetos = [];
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { apresentacao: "Serão analisadas 12 amostras.", etapas: ["Extração."], entrega: null } });
});
afterEach(() => vi.unstubAllEnvs());

describe("rascunharDescricaoDaProposta", () => {
  it("manda só as análises do orçamento em vigor, sem cliente nem valor, e não grava", async () => {
    const antes = JSON.stringify(getMockSupabaseStore().demandas_propostas);
    expect(await rascunharDescricaoDaProposta(7)).toMatchObject({ ok: true, conferir: [] });
    const [funcao, { mensagem }] = consultar.mock.calls[0];
    expect(funcao).toBe("texto_proposta");
    expect(mensagem).toBe("Análises contratadas:\n- Metabarcoding 16S: 12 amostras");
    expect(JSON.stringify(getMockSupabaseStore().demandas_propostas)).toBe(antes);
  });

  it("sem análise, sem permissão ou com id inválido não consulta a IA", async () => {
    expect(await rascunharDescricaoDaProposta(8)).toMatchObject({ ok: false, message: expect.stringContaining("Inclua as análises") });
    expect(await rascunharDescricaoDaProposta(0)).toMatchObject({ ok: false });
    recusa = { ok: false, message: "Sem permissão." };
    expect(await rascunharDescricaoDaProposta(7)).toEqual({ ok: false, message: "Sem permissão." });
    expect(consultar).not.toHaveBeenCalled();
  });
});
