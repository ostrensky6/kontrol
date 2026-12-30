import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const rpc = vi.fn();
vi.mock("@/lib/orcamento/cliente-link-publico", () => ({ clienteDoLinkPublico: async () => ({ rpc }) }));
vi.mock("@/lib/actions/orcamento-historico", () => ({ aprovarOrcamentoPublico: vi.fn() }));
vi.mock("@/lib/actions/resposta-cliente", () => ({ responderPropostaPublica: vi.fn() }));

import AprovacaoPublicaPage, { generateMetadata } from "./page";

const abrir = async () =>
  renderToStaticMarkup(await AprovacaoPublicaPage({ params: Promise.resolve({ token: "t" }), searchParams: Promise.resolve({}) }));

describe("página do link da proposta", () => {
  beforeEach(() => {
    rpc.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("link que não existe é tratado como indisponível", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await abrir()).toContain("Link indisponível");
  });

  it("falha de leitura não diz ao cliente que o link é inválido, nem mostra a causa", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "connection refused" } });
    const tela = await abrir();
    expect(tela).toContain("O link continua valendo.");
    expect(tela).not.toContain("Link indisponível");
    expect(tela).not.toContain("connection refused");
  });
});

// Auditoria de 30/12: cada abertura do link lia a proposta duas vezes (título da aba e página).
// O `cache` do React só junta as leituras dentro de um mesmo pedido ao servidor, o que este
// teste não reproduz: aqui fica a guarda de que a leitura continua embrulhada nele.
describe("uma leitura por abertura do link", () => {
  it("a leitura da proposta é compartilhada entre o título da aba e a página", () => {
    const fonte = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
    expect(fonte).toMatch(/import \{ cache \} from "react";/);
    expect(fonte).toMatch(/const lerPropostaPublica = cache\(async \(token: string\)/);
  });
});

// Auditoria de 30/12: a prévia do link mostrava a descrição interna do Kontrol
// ("custeio, orçamento e controle de estoque do laboratório") e nada pedia aos buscadores para ficar de fora.
describe("o que o link da proposta mostra fora da página", () => {
  beforeEach(() => {
    rpc.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  const dados = () => generateMetadata({ params: Promise.resolve({ token: "t" }) });

  it("com proposta: título da empresa, descrição neutra e fora dos buscadores", async () => {
    rpc.mockResolvedValue({
      data: { versao: { numero: "106/2026" }, snapshot: { demanda: { instituicao: "ATGC" } } },
      error: null,
    });
    const meta = await dados();
    expect(meta.title).toMatch(/^Proposta 106\/2026 · /);
    expect(meta.description).toBe("Proposta comercial para conferência e resposta.");
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it("sem proposta ou com falha de leitura: mesma descrição neutra, também fora dos buscadores", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await dados()).toEqual({
      title: "Proposta comercial",
      description: "Proposta comercial para conferência e resposta.",
      robots: { index: false, follow: false },
    });
    rpc.mockResolvedValue({ data: null, error: { message: "connection refused" } });
    expect((await dados()).robots).toEqual({ index: false, follow: false });
  });
});
