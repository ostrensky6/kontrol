import { beforeEach, describe, expect, it, vi } from "vitest";

import { corridasDaLinha, type Etapa } from "@/lib/costing/engine";
import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";

// Rodada 2 de 29/12: o material se liga à etapa pelo nome, e o lote da etapa
// divide o insumo cobrado por execução. Mudar o nome da etapa soltava os
// materiais, e o custo passava a contar pela etapa mais lenta, sem aviso.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", async () => {
  const { createMockSupabaseClient } = await import("@/lib/testing/mock-supabase");
  return { createClient: vi.fn(async () => createMockSupabaseClient()) };
});

const CODIGO = "META_TESTE";

function form(campos: Record<string, string>) {
  const formData = new FormData();
  for (const [chave, valor] of Object.entries({ codigo_analise: CODIGO, ...campos })) formData.set(chave, valor);
  return formData;
}

function semear(maisEtapas: Record<string, unknown>[] = []) {
  const store = getMockSupabaseStore();
  store.etapas = [
    { id: 1, codigo_analise: CODIGO, nome_etapa: "Extração", nome_atividade: "Coluna", amostras_por_execucao: 24 },
    { id: 2, codigo_analise: CODIGO, nome_etapa: "Sequenciamento", nome_atividade: "Corrida", amostras_por_execucao: 96 },
    { id: 9, codigo_analise: "OUTRA", nome_etapa: "Sequenciamento", nome_atividade: "Corrida", amostras_por_execucao: 96 },
    ...maisEtapas,
  ];
  store.insumo_analise = [
    { id: 20, codigo_analise: CODIGO, nome_etapa: "Sequenciamento", nome_atividade: "Corrida", modo_cobranca: "por_execucao" },
    { id: 21, codigo_analise: CODIGO, nome_etapa: "Extração", nome_atividade: "Coluna", modo_cobranca: "por_amostra" },
    { id: 90, codigo_analise: "OUTRA", nome_etapa: "Sequenciamento", nome_atividade: "Corrida", modo_cobranca: "por_execucao" },
  ];
  return store;
}

const linha = (store: ReturnType<typeof semear>, id: number) =>
  store.insumo_analise.find((material) => material.id === id) as { nome_etapa: string; nome_atividade: string };

describe("mudar o nome de uma etapa da análise", () => {
  beforeEach(() => resetMockSupabaseStore());

  it("leva os materiais da etapa e mantém o custo por execução", async () => {
    const store = semear();
    const etapas = () => store.etapas.filter((etapa) => etapa.codigo_analise === CODIGO) as unknown as Etapa[];
    expect(corridasDaLinha(linha(store, 20), etapas(), 96)).toBe(1);

    const { atualizarEtapa } = await import("./receita");
    const resultado = await atualizarEtapa(
      form({ id: "2", nome_etapa: "Sequenciamento MiSeq", nome_atividade: "Corrida", amostras_por_execucao: "96" }),
    );

    expect(resultado).toEqual({ ok: true, message: "Etapa salva. 1 material acompanhou o novo nome." });
    expect(linha(store, 20)).toMatchObject({ nome_etapa: "Sequenciamento MiSeq", nome_atividade: "Corrida" });
    // sem acompanhar, contaria pela extração, de 24 em 24: 4 corridas em vez de 1
    expect(corridasDaLinha(linha(store, 20), etapas(), 96)).toBe(1);
    expect(linha(store, 21).nome_etapa).toBe("Extração");
    expect(linha(store, 90).nome_etapa).toBe("Sequenciamento");
  });

  it("não mexe nos materiais quando só os números mudam", async () => {
    const store = semear();
    const { atualizarEtapa } = await import("./receita");
    const resultado = await atualizarEtapa(
      form({ id: "2", nome_etapa: "Sequenciamento", nome_atividade: "Corrida", amostras_por_execucao: "48" }),
    );
    expect(resultado).toEqual({ ok: true, message: "Etapa salva." });
    expect(linha(store, 20).nome_etapa).toBe("Sequenciamento");
  });

  it("deixa os materiais na etapa que continua com o mesmo nome", async () => {
    const store = semear([
      { id: 3, codigo_analise: CODIGO, nome_etapa: "Sequenciamento", nome_atividade: "Corrida", amostras_por_execucao: 96 },
    ]);
    const { atualizarEtapa } = await import("./receita");
    await atualizarEtapa(form({ id: "3", nome_etapa: "Sequenciamento 2", nome_atividade: "Corrida" }));
    expect(linha(store, 20).nome_etapa).toBe("Sequenciamento");
  });
});

describe("etapa do material", () => {
  beforeEach(() => resetMockSupabaseStore());

  it("editar o material pode trocar a etapa; sem etapa no envio, ela fica como está", async () => {
    const store = semear();
    const { atualizarMaterial } = await import("./receita");
    await atualizarMaterial(form({ id: "21", especificacao_insumo: "Kit" }));
    expect(linha(store, 21)).toMatchObject({ nome_etapa: "Extração", nome_atividade: "Coluna" });
    await atualizarMaterial(form({ id: "21", especificacao_insumo: "Kit", nome_etapa: "Sequenciamento", nome_atividade: "Corrida" }));
    expect(linha(store, 21)).toMatchObject({ nome_etapa: "Sequenciamento", nome_atividade: "Corrida" });
  });
});
