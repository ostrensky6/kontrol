import { beforeEach, describe, expect, it, vi } from "vitest";
import { consultaCom, consultaSemResposta } from "@/lib/testing/consulta";

const inserir = vi.fn(async () => ({ error: null }));
const respostas: Record<string, unknown> = {};
let semResposta: string | null = null;

const from = vi.fn((tabela: string) => {
  if (tabela === "inventario_contagens") return { insert: inserir };
  return tabela === semResposta ? consultaSemResposta() : consultaCom({ data: respostas[tabela], error: null });
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/permissao-efetiva", () => ({ pode: vi.fn(async () => true) }));
vi.mock("@/lib/auth/roles", () => ({ usuarioAtual: vi.fn(async () => ({ id: "u1", email: "a@b.com" })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ from })),
  createClientUntyped: vi.fn(async () => ({ from })),
}));

const { registrarContagemInventario } = await import("./inventario");

function contagem(alvo: "lote_id" | "insumo_id") {
  const formData = new FormData();
  formData.set("ciclo_id", "7");
  formData.set(alvo, "3");
  formData.set("quantidade_contada", "5");
  formData.set("justificativa", "Contagem do mês");
  return registrarContagemInventario({ ok: false }, formData);
}

beforeEach(() => {
  inserir.mockClear();
  semResposta = null;
  respostas.inventario_ciclos = { id: 7, status: "aberto" };
  respostas.lotes_estoque = { id: 3, quantidade_atual: 5, local_id: null };
});

describe("contagem do inventário com leitura que falha (auditoria de 29/12)", () => {
  it.each(["lote_id", "insumo_id"] as const)("saldo não lido (%s) não vira diferença: nada é gravado", async (alvo) => {
    semResposta = "lotes_estoque";
    const resultado = await contagem(alvo);
    expect(resultado.ok).toBe(false);
    expect(resultado.message).toMatch(/saldo deste item.*tente de novo/i);
    expect(inserir).not.toHaveBeenCalled();
  });

  it("com o saldo lido, a contagem igual entra sem diferença", async () => {
    const resultado = await contagem("lote_id");
    expect(resultado).toMatchObject({ ok: true });
    expect(inserir).toHaveBeenCalledWith(expect.objectContaining({ quantidade_sistema: 5, quantidade_contada: 5, divergencia: 0 }));
  });
});
