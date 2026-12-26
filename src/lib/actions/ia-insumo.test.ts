import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papelNoCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (papelNoCookie ? { value: papelNoCookie } : undefined) }),
}));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { lerInsumoComIa, redigirTermoComIa } from "./ia-insumo";

function formulario(campos: Record<string, string | File>) {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}
const PRODUTO = { nome: "Luva", marca: "", codigo: "", categoria: "", tipoEmbalagem: "", quantidade: "", unidade: "", uso: "" };

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  papelNoCookie = undefined;
  resetMockSupabaseStore();
  (getMockSupabaseStore().insumos ??= []).push(
    { id: 987001, especificacao: "Nome antigo do catálogo", fabricante: "Qiagen", codigo_fabricante: "QX-987", ativo: true, custo_total_embalagem: 4321 },
    { id: 987002, especificacao: "Nome inativo", fabricante: "Qiagen", codigo_fabricante: "QX-987", ativo: false },
  );
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { nome: "Kit de extração de DNA", marca: "Qiagen", codigo: "qx 987" } });
});
afterEach(() => vi.unstubAllEnvs());

describe("lerInsumoComIa", () => {
  it("devolve os campos e o insumo ativo com o mesmo código, sem gravar", async () => {
    const antes = getMockSupabaseStore().insumos.length;
    const resposta = await lerInsumoComIa(formulario({ descricao: "Kit Qiagen QX-987" }));
    expect(resposta).toMatchObject({ ok: true, campos: { especificacao: "Kit de extração de DNA" } });
    expect(resposta.ok && resposta.parecidos?.[0]).toEqual({ id: 987001, especificacao: "Nome antigo do catálogo", fabricante: "Qiagen", codigoFabricante: "QX-987" });
    expect(resposta.ok && resposta.parecidos?.some((insumo) => insumo.id === 987002)).toBe(false);
    expect(getMockSupabaseStore().insumos).toHaveLength(antes);
  });

  it("o cadastro, os preços e o estoque não vão para o motor", async () => {
    await lerInsumoComIa(formulario({ descricao: "Kit" }));
    const enviado = JSON.stringify(consultar.mock.calls[0]);
    expect(enviado).toContain("cadastrar_insumo");
    expect(enviado).not.toMatch(/Nome antigo|4321/);
  });

  it("sem foto nem descrição, ou com arquivo de outro tipo, não consulta", async () => {
    expect(await lerInsumoComIa(formulario({ descricao: "  " }))).toMatchObject({ ok: false, message: expect.stringMatching(/Escolha uma foto/) });
    const planilha = new File(["PK planilha"], "foto.jpg", { type: "image/jpeg" });
    expect(await lerInsumoComIa(formulario({ arquivo: planilha }))).toMatchObject({ ok: false, message: expect.stringMatching(/PDF ou foto/) });
    expect(consultar).not.toHaveBeenCalled();
  });

  it("quem não edita insumos não usa", async () => {
    papelNoCookie = "consulta";
    expect(await lerInsumoComIa(formulario({ descricao: "Kit" }))).toMatchObject({ ok: false, message: expect.stringMatching(/Sem permissão/) });
    expect(await redigirTermoComIa(PRODUTO)).toMatchObject({ ok: false, message: expect.stringMatching(/Sem permissão/) });
    expect(consultar).not.toHaveBeenCalled();
  });
});

describe("redigirTermoComIa", () => {
  it("precisa do nome e ignora o que não é do produto", async () => {
    expect(await redigirTermoComIa({ ...PRODUTO, nome: " " })).toMatchObject({ ok: false, message: expect.stringMatching(/nome do insumo/) });
    consultar.mockResolvedValueOnce({ ok: true, dados: { descricao: "Luva." } });
    expect(await redigirTermoComIa({ ...PRODUTO, projeto: "sigiloso" } as typeof PRODUTO)).toMatchObject({ ok: true, campos: { descricao_detalhada: "Luva." } });
    expect(JSON.stringify(consultar.mock.calls[0])).not.toContain("sigiloso");
  });
});
