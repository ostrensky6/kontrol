import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papel: string | undefined;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (papel ? { value: papel } : undefined) }) }));
const consultar = vi.fn();
vi.mock("@/lib/ia/servidor", () => ({ consultarIaEmCampos: (...a: unknown[]) => consultar(...a), funcaoIaDisponivel: async () => true }));

import { dataIsoEmDias, formatDate } from "@/lib/formatters";
import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { perguntarAoKontrol } from "./perguntas";

const entendeu = (dados: object) => consultar.mockResolvedValue({ ok: true, dados });
async function resposta(pergunta = "pergunta") {
  const lida = await perguntarAoKontrol(pergunta);
  if (!lida.ok) throw new Error(lida.message);
  return lida.resposta;
}
const linhas = async () => (await resposta()).linhas.map(({ texto, detalhe, href }) => [texto, detalhe, href]);

const ontem = dataIsoEmDias(-1);
const emDezDias = dataIsoEmDias(10);
const emCemDias = dataIsoEmDias(100);

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  papel = undefined;
  resetMockSupabaseStore();
  const store = getMockSupabaseStore();
  const etanol = { id: 11, especificacao: "Etanol absoluto", sinonimos: "álcool etílico", fabricante: "Merck", unidade: "mL", ativo: true };
  const luva = { id: 12, especificacao: "Luva nitrílica P", unidade: "cx", ativo: true };
  store.insumos = [etanol, luva, { id: 13, especificacao: "Etanol antigo", unidade: "mL", ativo: false }];
  store.v_estoque_saldo = [
    { insumo_id: 11, especificacao: "Etanol absoluto", disponivel: 1500, em_maos: 2000, unidade: "mL" },
    { insumo_id: 12, especificacao: "Luva nitrílica P", disponivel: 0, em_maos: 0, unidade: "cx" },
  ];
  store.lotes_estoque = [
    { id: 71, insumo_id: 11, codigo_lote: "E1", quantidade_atual: 500, validade: emCemDias, validade_apos_abertura: emDezDias, status: "em_uso", insumos: etanol },
    { id: 72, insumo_id: 11, codigo_lote: "E2", quantidade_atual: 1500, validade: emCemDias, status: "disponivel", insumos: etanol },
    { id: 73, insumo_id: 12, codigo_lote: null, quantidade_atual: 2, validade: ontem, status: "disponivel", insumos: luva },
    { id: 74, insumo_id: 12, codigo_lote: "Z", quantidade_atual: 0, validade: ontem, status: "disponivel", insumos: luva },
  ];
  consultar.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("perguntarAoKontrol", () => {
  it("manda só a pergunta para a IA", async () => {
    entendeu({ assunto: "saldo", termo: "etanol" });
    await resposta("  quanto temos\n de etanol? ");
    const [funcao, { mensagem }] = consultar.mock.calls[0];
    expect(funcao).toBe("perguntas");
    expect(mensagem).toContain("Pergunta: quanto temos de etanol?");
    expect(mensagem).not.toMatch(/Etanol absoluto|Merck|1500/);
  });

  it("saldo: acha pelo sinônimo, só entre os ativos, com a primeira validade", async () => {
    entendeu({ assunto: "saldo", termo: "álcool etílico" });
    expect(await linhas()).toEqual([["Etanol absoluto", `1.500 mL disponíveis · 2.000 mL em mãos · primeira validade ${formatDate(emDezDias)}`, "/estoque/insumos/11"]]);
    entendeu({ assunto: "saldo", termo: "centrífuga" });
    expect(await resposta()).toMatchObject({ linhas: [], resumo: "Não achei “centrífuga” entre os insumos ativos." });
  });

  it("validade: usa a menor data do lote, separa o que já venceu e ignora lote sem saldo", async () => {
    entendeu({ assunto: "validade", ate: emDezDias });
    const lida = await resposta();
    expect(lida.resumo).toBe(`1 lote com saldo vence até ${formatDate(emDezDias)}; 1 lote já venceu.`);
    expect(lida.linhas.map((linha) => linha.href)).toEqual(["/estoque/lotes/73", "/estoque/lotes/71"]);
    entendeu({ assunto: "validade", ate: emCemDias, termo: "etanol" });
    expect((await resposta()).linhas).toHaveLength(2);
  });

  it("pedidos: separa andamento de encerrados e procura no título, no item e em quem pediu", async () => {
    getMockSupabaseStore().pedidos_internos = [
      { id: 1, titulo: "Reagentes de dezembro", status: "aguardando_financeiro", solicitante: "Ana", criado_em: "2026-12-01T12:00:00Z", pedidos_internos_itens: [{ especificacao: "Etanol" }] },
      { id: 2, titulo: "Luvas", status: "cancelado", solicitante: "Bia", criado_em: "2026-11-01T12:00:00Z", pedidos_internos_itens: [] },
    ];
    entendeu({ assunto: "pedidos" });
    expect(await linhas()).toEqual([["Nº 0001 Reagentes de dezembro", expect.stringContaining("Ana · desde 01/12/2026"), "/pedido/1"]]);
    entendeu({ assunto: "pedidos", situacao: "encerrados" });
    expect((await linhas()).map(([texto]) => texto)).toEqual(["Nº 0002 Luvas"]);
    entendeu({ assunto: "pedidos", situacao: "todos", termo: "etanol" });
    expect((await linhas()).map(([texto]) => texto)).toEqual(["Nº 0001 Reagentes de dezembro"]);
  });

  it("compras: preço e fornecedor, da mais nova para a mais antiga, sem as canceladas", async () => {
    const store = getMockSupabaseStore();
    store.pedidos_compra_itens = [
      { id: 1, pedido_id: 31, insumo_id: 11, quantidade: 1, quantidade_em: "embalagem", custo_unitario_estimado: 90 },
      { id: 2, pedido_id: 32, insumo_id: 11, quantidade: 1, quantidade_em: null, custo_unitario_estimado: 100 },
      { id: 3, pedido_id: 33, insumo_id: 11, quantidade: 1, quantidade_em: null, custo_unitario_estimado: 1 },
    ];
    store.pedidos_compra = [
      { id: 31, status: "recebido", data_solicitacao: "2026-05-02", fornecedores: { nome: "Loja A" } },
      { id: 32, status: "recebido", data_solicitacao: "2026-08-02", fornecedores: { nome: "Loja B" } },
      { id: 33, status: "cancelado", data_solicitacao: "2026-09-02", fornecedores: { nome: "Loja C" } },
    ];
    entendeu({ assunto: "compras", termo: "etanol" });
    expect((await linhas()).map(([, detalhe]) => String(detalhe).replace(/\s/g, " "))).toEqual([
      "R$ 100,00 por unidade · Loja B · 02/08/2026",
      "R$ 90,00 por embalagem · Loja A · 02/05/2026",
    ]);
  });

  it("reposição, a caminho, projetos e ajuda respondem com os dados do próprio Kontrol", async () => {
    for (const assunto of ["repor", "a_caminho", "projetos"]) {
      entendeu({ assunto });
      expect(await resposta(), assunto).toMatchObject({ titulo: expect.any(String), mais: { href: expect.stringMatching(/^\//) } });
    }
    entendeu({ assunto: "ajuda", secao_ajuda: "estoque.1" });
    expect(await resposta()).toMatchObject({ titulo: expect.stringMatching(/^Estoque: /), mais: { href: "/ajuda?topico=estoque#ajuda-estoque-1" } });
  });

  it("respeita a permissão de quem pergunta e não responde o que não entendeu", async () => {
    entendeu({ assunto: "outro" });
    expect(await perguntarAoKontrol("qual a capital da França?")).toMatchObject({ ok: false, message: expect.stringContaining("Ainda não sei") });
    expect(await perguntarAoKontrol("   ")).toMatchObject({ ok: false });
    expect(consultar).toHaveBeenCalledTimes(1);
    papel = "comercial";
    entendeu({ assunto: "a_caminho" });
    const negada = await perguntarAoKontrol("o que está a caminho?");
    expect(negada.ok).toBe(false);
  });

  it("falha de leitura nunca vira 'nenhum'", async () => {
    const mock = await import("@/lib/supabase/server");
    const real = await mock.createClientUntyped();
    const foraDoAr = new Proxy(real, { get: (alvo, nome) => (nome === "from" ? () => { throw new Error("fora do ar"); } : Reflect.get(alvo, nome)) });
    const espiao = vi.spyOn(mock, "createClientUntyped").mockResolvedValue(foraDoAr);
    entendeu({ assunto: "saldo", termo: "etanol" });
    expect(await perguntarAoKontrol("quanto temos de etanol?")).toMatchObject({ ok: false, message: expect.stringContaining("não consegui ler") });
    espiao.mockRestore();
  });
});
