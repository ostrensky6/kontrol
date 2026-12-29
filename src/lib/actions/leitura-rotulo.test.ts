import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { lerRotuloComIa } from "./leitura-rotulo";

const JPEG = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "rotulo.jpg", { type: "image/jpeg" });
function formulario(campos: Record<string, string | File>) {
  const form = new FormData();
  for (const [nome, valor] of Object.entries({ insumo_id: "77001", ...campos })) form.set(nome, valor);
  return form;
}

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  resetMockSupabaseStore();
  (getMockSupabaseStore().insumos ??= []).push({ id: 77001, especificacao: "Tampão TE", codigo_fabricante: "T-10", quantidade_embalagem: 500, unidade: "mL", fornecedor: "Fornecedor sigiloso" });
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { lote: "L1", validade: "2099-01-31", conteudo: 100, unidade: "mL" } });
});
afterEach(() => vi.unstubAllEnvs());

describe("lerRotuloComIa", () => {
  it("lê a foto, confere com o cadastro e não grava lote nenhum", async () => {
    const lotes = getMockSupabaseStore().lotes_estoque.length;
    expect(await lerRotuloComIa(formulario({ arquivo: JPEG }))).toEqual({
      ok: true, campos: { codigo: "L1", validade: "2099-01-31" }, avisos: ["Conteúdo no rótulo: 100 mL. Esperado: 500 mL."],
    });
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("ler_rotulo");
    expect(pergunta.mensagem).not.toContain("sigiloso");
    expect(getMockSupabaseStore().lotes_estoque).toHaveLength(lotes);
  });

  it("o conteúdo da compra vale mais que o do cadastro", async () => {
    expect(await lerRotuloComIa(formulario({ arquivo: JPEG, conteudo: "100" }))).toMatchObject({ avisos: [] });
  });

  it("sem foto, com outro tipo de arquivo ou sem insumo, nada sai do Kontrol", async () => {
    const planilha = new File(["PK"], "x.jpg", { type: "image/jpeg" });
    for (const [campos, motivo] of [[{}, /Escolha primeiro/], [{ arquivo: planilha }, /PDF ou foto/], [{ arquivo: JPEG, insumo_id: "1234567" }, /cadastro do insumo/]] as const) {
      expect(await lerRotuloComIa(formulario(campos))).toMatchObject({ ok: false, message: expect.stringMatching(motivo) });
    }
    expect(consultar).not.toHaveBeenCalled();
  });
});
