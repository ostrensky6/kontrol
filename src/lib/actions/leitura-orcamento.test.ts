import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papelNoCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (papelNoCookie ? { value: papelNoCookie } : undefined) }),
}));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { lerOrcamentoComIa } from "./leitura-orcamento";

const PEDIDO = 98765;
function formulario(campos: Record<string, string | File>) {
  const form = new FormData();
  form.set("pedido_interno_id", String(PEDIDO));
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}
const pdf = (conteudo = "%PDF-1.7") => new File([conteudo], "orcamento.pdf", { type: "application/pdf" });

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  papelNoCookie = undefined;
  resetMockSupabaseStore();
  const store = getMockSupabaseStore();
  (store.pedidos_internos_itens ??= []).push({ id: 987651, pedido_interno_id: PEDIDO, especificacao: "Luva nitrílica P", quantidade: 2, unidade: "caixa", quantidade_em: "unidade", insumo_id: null, observacao: "para o projeto sigiloso" });
  (store.pedidos_internos_anexos ??= []).push(
    { id: 987652, pedido_interno_id: PEDIDO, titulo: "Orçamento prévio", storage_bucket: "pedidos-internos-anexos", storage_path: "x/guardado.pdf" },
    { id: 987653, pedido_interno_id: PEDIDO, titulo: "Só link", storage_bucket: null, storage_path: null },
    { id: 987654, pedido_interno_id: PEDIDO + 1, titulo: "De outro pedido", storage_bucket: "pedidos-internos-anexos", storage_path: "x/guardado.pdf" },
  );
  (store.__storage ??= []).push({ bucket: "pedidos-internos-anexos", path: "x/guardado.pdf" });
  consultar.mockReset().mockResolvedValue({ ok: true, dados: { fornecedor: { nome: "Loja Nova", cnpj: null }, moeda: "BRL", valor_total: 50 } });
});
afterEach(() => vi.unstubAllEnvs());

describe("lerOrcamentoComIa", () => {
  it("lê o arquivo escolhido, devolve os campos e não grava nada", async () => {
    const cotacoes = getMockSupabaseStore().pedidos_internos_cotacoes?.length ?? 0;
    const anexos = getMockSupabaseStore().pedidos_internos_anexos.length;
    const resposta = await lerOrcamentoComIa(formulario({ arquivo: pdf() }));
    expect(resposta).toMatchObject({ ok: true, campos: { fornecedor_nome: "Loja Nova", valor_total: "50.00" } });
    expect(getMockSupabaseStore().pedidos_internos_cotacoes?.length ?? 0).toBe(cotacoes);
    expect(getMockSupabaseStore().pedidos_internos_anexos).toHaveLength(anexos);
  });

  it("ao motor vão o arquivo e os itens, sem observação nem projeto", async () => {
    await lerOrcamentoComIa(formulario({ arquivo: pdf() }));
    const [funcao, pergunta] = consultar.mock.calls[0];
    expect(funcao).toBe("ler_orcamento");
    expect(pergunta.arquivo).toMatchObject({ tipo: "application/pdf" });
    expect(pergunta.mensagem).toContain("1. Luva nitrílica P | 2 caixa");
    expect(pergunta.mensagem).not.toContain("sigiloso");
  });

  it("lê também um documento que já está no pedido, mas não o de outro pedido", async () => {
    expect(await lerOrcamentoComIa(formulario({ anexo_id: "987652" }))).toMatchObject({ ok: true });
    consultar.mockClear();
    for (const [anexo_id, motivo] of [["987653", /só um link/], ["987654", /não está mais neste pedido/], ["", /Escolha primeiro/]] as const) {
      expect(await lerOrcamentoComIa(formulario({ anexo_id }))).toMatchObject({ ok: false, message: expect.stringMatching(motivo) });
    }
    expect(consultar).not.toHaveBeenCalled();
  });

  it("arquivo que não é PDF nem foto não sai do Kontrol", async () => {
    expect(await lerOrcamentoComIa(formulario({ arquivo: pdf("PK planilha") }))).toMatchObject({ ok: false, message: expect.stringMatching(/PDF ou foto/) });
    expect(consultar).not.toHaveBeenCalled();
  });

  it("falha da IA chega à tela como veio", async () => {
    consultar.mockResolvedValueOnce({ ok: false, message: "DeepSeek: sem saldo" });
    expect(await lerOrcamentoComIa(formulario({ arquivo: pdf() }))).toEqual({ ok: false, message: "DeepSeek: sem saldo" });
  });
});
