import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { lerPedidoComIa } from "./ia-pedido";

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  resetMockSupabaseStore();
  getMockSupabaseStore().insumos.push(
    { id: 98001, especificacao: "Ponteira azul", sinonimos: "tip; pipette tip", ativo: true, custo_unitario: 987.65, fabricante: "Marca sigilosa" },
    { id: 98002, especificacao: "Insumo desativado", ativo: false },
  );
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { itens: [{ trecho: "2 tips", insumo_id: 98001, nome: "Ponteira azul", quantidade: 2 }] } });
});
afterEach(() => vi.unstubAllEnvs());

describe("lerPedidoComIa", () => {
  it("vão o texto e os nomes dos insumos ativos, sem preço nem marca", async () => {
    const resposta = await lerPedidoComIa("  2 tips azuis ");
    expect(resposta).toMatchObject({ ok: true, itens: [{ insumoId: 98001, quantidade: 2 }] });
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("pedido_texto_livre");
    expect(pergunta.mensagem).toContain("98001 | Ponteira azul | também: tip, pipette tip");
    expect(pergunta.mensagem).toMatch(/Pedido:\n2 tips azuis$/);
    expect(pergunta.mensagem).not.toMatch(/desativado|987|sigilosa/);
  });

  it("sem texto, não consulta; recusa da IA volta como mensagem", async () => {
    expect(await lerPedidoComIa("  ")).toMatchObject({ ok: false });
    expect(consultar).not.toHaveBeenCalled();
    consultar.mockResolvedValue({ ok: false, message: "desligada" });
    expect(await lerPedidoComIa("1 kit")).toEqual({ ok: false, message: "desligada" });
  });
});
