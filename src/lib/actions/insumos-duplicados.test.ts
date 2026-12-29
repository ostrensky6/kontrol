import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papel: string | undefined;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (papel ? { value: papel } : undefined) }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { lerQualidadeDosCadastros } from "@/lib/cadastros/qualidade";
import { createClientUntyped } from "@/lib/supabase/server";
import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { marcarInsumosDiferentes, procurarRepetidosComIa } from "./insumos-duplicados";

const distintos = () => getMockSupabaseStore().insumos_pares_distintos;
const repetidos = async () => (await lerQualidadeDosCadastros(await createClientUntyped())).insumosRepetidos.map(({ a, b }) => [a.id, b.id]);

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  papel = undefined;
  resetMockSupabaseStore();
  const store = getMockSupabaseStore();
  store.insumos = [
    { id: 11, especificacao: "Etanol absoluto", ativo: true },
    { id: 12, especificacao: "etanol  absoluto", ativo: true },
    { id: 13, especificacao: "Álcool etílico absoluto", ativo: true },
    { id: 14, especificacao: "Etanol absoluto", ativo: false },
  ];
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { pares: [{ a: 12, b: 11, motivo: "mesmo nome" }, { a: 13, b: 11, motivo: "outro nome do etanol" }] } });
});
afterEach(() => vi.unstubAllEnvs());

describe("insumos repetidos", () => {
  it("a regra aponta só os ativos, e a pendência some quando o par é marcado", async () => {
    expect(await repetidos()).toEqual([[11, 12]]);
    expect(await marcarInsumosDiferentes(12, 11)).toEqual({ ok: true, message: "Marcado: são diferentes." });
    expect(distintos()).toMatchObject([{ insumo_a: 11, insumo_b: 12 }]);
    expect(await repetidos()).toEqual([]);
    expect(await marcarInsumosDiferentes(12, 11, true)).toMatchObject({ ok: true });
    expect(distintos()).toEqual([]);
    expect(await repetidos()).toEqual([[11, 12]]);
  });

  it("a IA devolve só o que a regra não apontou, e nada é gravado", async () => {
    const antes = structuredClone(getMockSupabaseStore().insumos);
    const resposta = await procurarRepetidosComIa();
    expect(resposta).toMatchObject({ ok: true, pares: [{ a: { id: 11 }, b: { id: 13 }, motivo: "outro nome do etanol" }] });
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("insumos_duplicados");
    expect(pergunta.mensagem).not.toContain("14.");
    expect(getMockSupabaseStore().insumos).toEqual(antes);
    expect(distintos()).toEqual([]);
  });

  it("recusa par inválido e quem não edita insumos", async () => {
    expect(await marcarInsumosDiferentes(11, 11)).toMatchObject({ ok: false });
    expect(await marcarInsumosDiferentes(0, 11)).toMatchObject({ ok: false });
    papel = "leitura";
    expect(await marcarInsumosDiferentes(11, 12)).toMatchObject({ ok: false });
    expect(await procurarRepetidosComIa()).toMatchObject({ ok: false });
    expect(consultar).not.toHaveBeenCalled();
    expect(distintos()).toEqual([]);
  });

  it("repassa a mensagem da IA e avisa quando a lista passa do limite", async () => {
    consultar.mockResolvedValueOnce({ ok: false, message: "Sem crédito." });
    expect(await procurarRepetidosComIa()).toEqual({ ok: false, message: "Sem crédito." });
    getMockSupabaseStore().insumos = Array.from({ length: 601 }, (_, i) => ({ id: i + 1, especificacao: `Item ${i}`, ativo: true }));
    expect(await procurarRepetidosComIa()).toMatchObject({ ok: false, message: expect.stringContaining("601") });
  });
});
