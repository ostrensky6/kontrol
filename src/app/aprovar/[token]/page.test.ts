import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const rpc = vi.fn();
vi.mock("@/lib/orcamento/cliente-link-publico", () => ({ clienteDoLinkPublico: async () => ({ rpc }) }));
vi.mock("@/lib/actions/orcamento-historico", () => ({ aprovarOrcamentoPublico: vi.fn() }));
vi.mock("@/lib/actions/resposta-cliente", () => ({ responderPropostaPublica: vi.fn() }));

import AprovacaoPublicaPage from "./page";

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
