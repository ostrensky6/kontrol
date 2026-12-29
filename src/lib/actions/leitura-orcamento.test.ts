import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papelNoCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (papelNoCookie ? { value: papelNoCookie } : undefined) }),
}));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a) }));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { compararOrcamentosComIa, lerOrcamentoComIa, testarLeituraOrcamento } from "./leitura-orcamento";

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

describe("compararOrcamentosComIa", () => {
  const COM_ITENS = { moeda: "BRL", valor_total: 50, itens: [{ descricao: "Luva", quantidade: 2, unidade: "cx", valor_total: 50, item_do_pedido: 1, diferenca: null }] };
  const leituras = () => getMockSupabaseStore().pedidos_internos_leituras;
  beforeEach(() => {
    const store = getMockSupabaseStore();
    store.pedidos_internos_anexos.push({ id: 987655, pedido_interno_id: PEDIDO, titulo: "Orçamento: Beta", storage_bucket: "pedidos-internos-anexos", storage_path: "x/guardado.pdf" });
    (store.pedidos_internos_cotacoes ??= []).push(
      { id: 9871, pedido_interno_id: PEDIDO, fornecedor_nome: "Alfa", valor_total: 50, anexo_id: 987652, escolhida: true },
      { id: 9872, pedido_interno_id: PEDIDO, fornecedor_nome: "Beta", valor_total: 60, anexo_id: 987655, escolhida: false },
      { id: 9873, pedido_interno_id: PEDIDO, fornecedor_nome: "Sem documento", valor_total: 70, anexo_id: null, escolhida: false },
    );
    consultar.mockResolvedValue({ ok: true, dados: COM_ITENS });
  });

  it("lê só os documentos, guarda por item do pedido e não muda os orçamentos", async () => {
    const antes = structuredClone(getMockSupabaseStore().pedidos_internos_cotacoes);
    expect(await compararOrcamentosComIa(PEDIDO)).toEqual({ ok: true, message: "Li 2 orçamentos." });
    expect(consultar.mock.calls.map(([funcao]) => funcao)).toEqual(["comparar_orcamentos", "comparar_orcamentos"]);
    expect(leituras().map((l) => l.anexo_id).sort()).toEqual([987652, 987655]);
    expect(leituras()[0]).toMatchObject({ tipo: "orcamento", dados: { itens: [987651], linhas: [{ itemId: 987651, valor: 50 }] } });
    expect(getMockSupabaseStore().pedidos_internos_cotacoes).toEqual(antes);
  });

  it("não paga de novo pelo que já leu; item novo no pedido ou 'ler de novo' leem outra vez", async () => {
    await compararOrcamentosComIa(PEDIDO);
    consultar.mockClear();
    expect(await compararOrcamentosComIa(PEDIDO)).toEqual({ ok: true, message: "Os orçamentos já estavam lidos." });
    expect(consultar).not.toHaveBeenCalled();
    await compararOrcamentosComIa(PEDIDO, { deNovo: true });
    expect(consultar).toHaveBeenCalledTimes(2);
    getMockSupabaseStore().pedidos_internos_itens.push({ id: 987659, pedido_interno_id: PEDIDO, especificacao: "Touca", quantidade: 1, unidade: "caixa" });
    await compararOrcamentosComIa(PEDIDO);
    expect(consultar).toHaveBeenCalledTimes(4);
    expect(leituras()).toHaveLength(2);
  });

  it("a falha de um não perde a leitura do outro e diz de quem é", async () => {
    consultar.mockResolvedValueOnce({ ok: true, dados: COM_ITENS }).mockResolvedValueOnce({ ok: false, message: "O motor demorou." });
    const resposta = await compararOrcamentosComIa(PEDIDO);
    expect(resposta).toMatchObject({ ok: false, message: expect.stringMatching(/^(Alfa|Beta): O motor demorou\.$/) });
    expect(leituras()).toHaveLength(1);
  });

  it("documento sem itens legíveis não vira comparação vazia", async () => {
    consultar.mockResolvedValue({ ok: true, dados: {} });
    expect(await compararOrcamentosComIa(PEDIDO)).toMatchObject({ ok: false, message: expect.stringMatching(/não consegui ler os itens/) });
    expect(leituras()).toHaveLength(0);
  });

  it("com um documento só não consulta a IA", async () => {
    const store = getMockSupabaseStore();
    store.pedidos_internos_cotacoes = store.pedidos_internos_cotacoes.filter((c) => c.id !== 9872);
    expect(await compararOrcamentosComIa(PEDIDO)).toMatchObject({ ok: false, message: expect.stringMatching(/pelo menos dois/) });
    expect(consultar).not.toHaveBeenCalled();
  });
});

describe("testarLeituraOrcamento", () => {
  const enviar = (arquivo?: File) => {
    const form = new FormData();
    if (arquivo) form.set("arquivo", arquivo);
    return testarLeituraOrcamento(form);
  };

  it("devolve o que foi lido, sem pedido e sem gravar nada", async () => {
    const antes = JSON.stringify(getMockSupabaseStore());
    const resposta = await enviar(pdf());
    expect(resposta).toMatchObject({ ok: true, campos: expect.arrayContaining([{ rotulo: "Fornecedor", valor: "Loja Nova" }]) });
    expect(JSON.stringify(getMockSupabaseStore())).toBe(antes);
  });

  it("usa a mesma função e as mesmas instruções da cotação, sem item nenhum", async () => {
    await enviar(pdf());
    await lerOrcamentoComIa(formulario({ arquivo: pdf() }));
    const [[funcaoTeste, teste], [funcaoReal, real]] = consultar.mock.calls;
    expect(funcaoTeste).toBe(funcaoReal);
    expect({ ...teste, mensagem: null }).toEqual({ ...real, mensagem: null });
    expect(teste.mensagem).toContain("(sem itens)");
  });

  it("só o administrador testa", async () => {
    papelNoCookie = "supervisor";
    getMockSupabaseStore().perfis[0].papel = "supervisor";
    expect(await enviar(pdf())).toMatchObject({ ok: false, message: expect.stringMatching(/administrador/) });
    expect(consultar).not.toHaveBeenCalled();
  });

  it("sem arquivo, ou com planilha, nada sai do Kontrol", async () => {
    expect(await enviar()).toMatchObject({ ok: false, message: expect.stringMatching(/Escolha primeiro/) });
    expect(await enviar(pdf("PK planilha"))).toMatchObject({ ok: false, message: expect.stringMatching(/PDF ou foto/) });
    expect(consultar).not.toHaveBeenCalled();
  });

  it("falha da IA chega à tela como veio", async () => {
    consultar.mockResolvedValueOnce({ ok: false, message: "DeepSeek: sem saldo" });
    expect(await enviar(pdf())).toEqual({ ok: false, message: "DeepSeek: sem saldo" });
  });
});
