import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const createSignedUrl = vi.fn();
const bucket = vi.fn();
let anexo: { data: unknown; error: unknown };
const filtros: Record<string, unknown> = {};
const cliente = {
  from: () => ({
    select: () => {
      const f = {
        eq: (coluna: string, valor: unknown) => {
          filtros[coluna] = valor;
          return f;
        },
        maybeSingle: async () => anexo,
      };
      return f;
    },
  }),
  storage: {
    from: (nome: string) => {
      bucket(nome);
      return { createSignedUrl };
    },
  },
};
vi.mock("@/lib/supabase/server", () => ({ createClientUntyped: vi.fn(async () => cliente) }));

import { GET } from "./route";

function chamar(id: string, anexoId: string, busca = "") {
  return GET(new NextRequest(`https://kontrol.test/orcamento/demandas/${id}/anexo/${anexoId}${busca}`), {
    params: Promise.resolve({ id, anexoId }),
  });
}

describe("abrir anexo dos custos do projeto", () => {
  beforeEach(() => {
    bucket.mockReset();
    createSignedUrl.mockReset().mockResolvedValue({ data: { signedUrl: "https://x.supabase.co/storage/v1/object/sign/a?token=t" }, error: null });
    anexo = { data: { path: "77/abc-cotacao.pdf", nome_arquivo: "cotação.pdf" }, error: null };
    for (const chave of Object.keys(filtros)) delete filtros[chave];
  });

  it("procura o anexo dentro do orçamento e gera um link curto no clique", async () => {
    const resposta = await chamar("5", "9");
    expect(resposta.status).toBe(303);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    expect(filtros).toEqual({ id: 9, "orcamento_projetos.demanda_id": 5 });
    expect(bucket).toHaveBeenCalledWith("orcamento-anexos");
    expect(createSignedUrl).toHaveBeenCalledWith("77/abc-cotacao.pdf", 120, undefined);
  });

  it("baixa com o nome original", async () => {
    await chamar("5", "9", "?baixar=1");
    expect(createSignedUrl).toHaveBeenCalledWith("77/abc-cotacao.pdf", 120, { download: "cotação.pdf" });
  });

  it("anexo de outro orçamento, ou sem permissão, não abre", async () => {
    anexo = { data: null, error: null };
    expect((await chamar("5", "9")).status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("falha de leitura não vira “não encontrado”", async () => {
    anexo = { data: null, error: { message: "timeout" } };
    expect((await chamar("5", "9")).status).toBe(502);
  });

  it("endereço inválido não consulta o banco", async () => {
    expect((await chamar("abc", "9")).status).toBe(404);
    expect(filtros).toEqual({});
  });
});
