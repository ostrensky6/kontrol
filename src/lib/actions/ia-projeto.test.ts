import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { resumirProjetoComIa } from "./ia-projeto";

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  resetMockSupabaseStore();
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { resumo: "O projeto está no começo." } });
});
afterEach(() => vi.unstubAllEnvs());

describe("resumirProjetoComIa", () => {
  it("manda os totais, sem o nome do projeto, do cliente nem do coordenador", async () => {
    const projeto = getMockSupabaseStore().projetos.find((linha) => linha.id === 2)!;
    expect(await resumirProjetoComIa(2)).toEqual({ ok: true, resumo: "O projeto está no começo." });
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("resumir_projeto");
    expect(pergunta.mensagem).toContain("Projeto: P-2");
    expect(pergunta.mensagem).not.toContain(String(projeto.nome));
    expect(pergunta.mensagem).not.toContain(String(projeto.coordenador_nome));
  });

  it("projeto que não existe não gera consulta; número inventado não chega à tela", async () => {
    expect(await resumirProjetoComIa(987654)).toEqual({ ok: false, message: "Projeto não encontrado." });
    expect(await resumirProjetoComIa(Number.NaN)).toMatchObject({ ok: false });
    expect(consultar).not.toHaveBeenCalled();
    consultar.mockResolvedValue({ ok: true, dados: { resumo: "Já foram gastos R$ 999.999,99." } });
    expect(await resumirProjetoComIa(2)).toMatchObject({ ok: false, message: expect.stringContaining("Descartei") });
  });
});
