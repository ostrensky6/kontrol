import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
let autorizado = true;
vi.mock("@/lib/auth/permissao-efetiva", async (original) => ({ ...(await original<object>()), pode: async () => autorizado }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { resumirOQuePedirPrimeiro } from "./ia-reposicao";

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  autorizado = true;
  resetMockSupabaseStore();
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { resumo: "Peça primeiro o item sem estoque, 10 uL." } });
});
afterEach(() => vi.unstubAllEnvs());

describe("resumirOQuePedirPrimeiro", () => {
  it("manda a lista já calculada e descarta número que não está nela", async () => {
    expect(await resumirOQuePedirPrimeiro()).toEqual({ ok: true, resumo: "Peça primeiro o item sem estoque, 10 uL." });
    const [funcao, { mensagem }] = consultar.mock.calls[0];
    expect(funcao).toBe("prioridade_reposicao");
    expect(mensagem).toMatch(/^Hoje: \d\d\/\d\d\/\d{4}\n- .*; Pedir 10 uL agora; sem estoque$/);
    consultar.mockResolvedValue({ ok: true, dados: { resumo: "Peça 25 uL." } });
    expect(await resumirOQuePedirPrimeiro()).toMatchObject({ ok: false, message: expect.stringContaining("Descartei") });
  });

  it("sem permissão ou sem nada na lista não consulta a IA", async () => {
    autorizado = false;
    expect(await resumirOQuePedirPrimeiro()).toMatchObject({ ok: false });
    autorizado = true;
    getMockSupabaseStore().v_previsao_suprimentos = [];
    expect(await resumirOQuePedirPrimeiro()).toMatchObject({ ok: false, message: expect.stringContaining("Não há nada") });
    expect(consultar).not.toHaveBeenCalled();
  });
});
