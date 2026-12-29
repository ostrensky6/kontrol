import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { conferirNotaComIa } from "./leitura-nota";

const PEDIDO = 98766;
const DADOS = { documento: "nota_fiscal", valor_total: 50, itens: [{ descricao: "Luva", quantidade: 2, unidade: "cx", valor_total: 50, item_do_pedido: 1, diferenca: null }] };
const leituras = () => getMockSupabaseStore().pedidos_internos_leituras;

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  resetMockSupabaseStore();
  const store = getMockSupabaseStore();
  const arquivo = { storage_bucket: "pedidos-internos-anexos", storage_path: "x/nota.pdf" };
  (store.pedidos_internos_itens ??= []).push({ id: 987661, pedido_interno_id: PEDIDO, especificacao: "Luva nitrílica P", quantidade: 2, unidade: "caixa", quantidade_em: "unidade", insumo_id: null, observacao: "sigiloso" });
  (store.pedidos_internos_anexos ??= []).push(
    { id: 987662, pedido_interno_id: PEDIDO, tipo: "nota_fiscal", titulo: "NF 1", ...arquivo },
    { id: 987663, pedido_interno_id: PEDIDO, tipo: "boleto", titulo: "Boleto", ...arquivo },
    { id: 987664, pedido_interno_id: PEDIDO, tipo: "nota_fiscal", titulo: "Só link", storage_bucket: null, storage_path: null },
    { id: 987665, pedido_interno_id: PEDIDO + 1, tipo: "nota_fiscal", titulo: "De outro pedido", ...arquivo },
  );
  (store.__storage ??= []).push({ bucket: "pedidos-internos-anexos", path: "x/nota.pdf" });
  consultar.mockReset().mockResolvedValue({ ok: true, dados: DADOS });
});
afterEach(() => vi.unstubAllEnvs());

describe("conferirNotaComIa", () => {
  it("lê só a nota deste pedido, uma vez, e não muda o pedido", async () => {
    const antes = structuredClone(getMockSupabaseStore().pedidos_internos);
    expect(await conferirNotaComIa(PEDIDO)).toEqual({ ok: true, message: "Li 1 nota." });
    expect(leituras()).toMatchObject([{ anexo_id: 987662, tipo: "nota_fiscal", dados: { total: 50, itens: [987661], linhas: [{ itemId: 987661, valor: 50 }] } }]);
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("ler_nota_fiscal");
    expect(pergunta.mensagem).not.toContain("sigiloso");
    expect(await conferirNotaComIa(PEDIDO)).toEqual({ ok: true, message: "As notas já estavam lidas." });
    expect(consultar).toHaveBeenCalledTimes(1);
    await conferirNotaComIa(PEDIDO, { deNovo: true });
    expect(consultar).toHaveBeenCalledTimes(2);
    expect(leituras()).toHaveLength(1);
    expect(getMockSupabaseStore().pedidos_internos).toEqual(antes);
  });

  it("nota ilegível ou motor fora do ar: diz de qual documento e não guarda nada", async () => {
    consultar.mockResolvedValueOnce({ ok: true, dados: {} }).mockResolvedValueOnce({ ok: false, message: "O motor demorou." });
    expect(await conferirNotaComIa(PEDIDO)).toMatchObject({ ok: false, message: expect.stringMatching(/^NF 1: não consegui ler/) });
    expect(await conferirNotaComIa(PEDIDO)).toEqual({ ok: false, message: "NF 1: O motor demorou." });
    expect(leituras()).toHaveLength(0);
  });

  it("sem nota com arquivo, não consulta", async () => {
    expect(await conferirNotaComIa(PEDIDO + 5)).toMatchObject({ ok: false, message: expect.stringMatching(/Anexe primeiro/) });
    expect(consultar).not.toHaveBeenCalled();
  });
});
