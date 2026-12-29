import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { consultaCom, consultaSemResposta } from "@/lib/testing/consulta";

let consulta: never;
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ from: () => consulta })) }));

const { GET } = await import("./route");
const pedir = (busca = "") => GET(new NextRequest(`http://localhost/orcamento/historico/export${busca}`));

const versao = {
  id: 1,
  demanda_id: 1,
  versao: 1,
  numero: "OF-2026-0001-v1",
  status: "aprovado",
  valido_ate: null,
  total_final: 1000,
  total_laboratorio_custo: 0,
  total_laboratorio_preco: 0,
  total_projeto_custo: 0,
  total_projeto_final: 0,
  criado_por: null,
  criado_em: "2026-12-01T12:00:00Z",
  demandas_propostas: { id: 1, titulo: "Peixes do rio Iguaçu", cliente_nome: "Copel", responsavel_interno: null, modalidade: "analises" },
};

beforeEach(() => {
  consulta = consultaCom({ data: [versao], error: null });
});

describe("planilha do histórico de propostas", () => {
  it("leitura que falha não vira planilha vazia", async () => {
    consulta = consultaSemResposta();
    const resposta = await pedir();
    expect(resposta.status).toBe(500);
    expect(resposta.headers.get("content-disposition")).toBeNull();
    expect(await resposta.text()).toMatch(/não foi gerada/);
  });

  it("busca por palavras em campos diferentes e em qualquer ordem", async () => {
    expect(await (await pedir("?texto=copel+iguacu")).text()).toContain("OF-2026-0001-v1");
    expect(await (await pedir("?texto=copel+tibagi")).text()).not.toContain("OF-2026-0001-v1");
  });
});
