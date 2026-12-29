import { beforeEach, describe, expect, it, vi } from "vitest";
import { calcularAnalise, calcularAnaliseOrcamento, type Breakdown, type BreakdownOrcamento } from "@/lib/costing/engine";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const revalidatePath = vi.fn();
const from = vi.fn();
const rpc = vi.fn();
const insert = vi.fn();
const select = vi.fn();
const single = vi.fn();
const eq = vi.fn();
const deleteRow = vi.fn();
const deleteEq = vi.fn();
const deleteSelect = vi.fn();
const update = vi.fn();
const registrarEvento = vi.fn();
const exigirPapelOrcamento = vi.fn();
type Custeio = { breakdowns: Breakdown[]; paraAmostras: (codigo: string, n: number, opcoes?: { dividirCorrida?: boolean }) => BreakdownOrcamento | null };
const semCusteio: Custeio = { breakdowns: [], paraAmostras: () => null };
const calcularTodas = vi.fn(async (): Promise<Custeio> => semCusteio);

const insumoA1 = (insumo_id: number, nome: string, modo_cobranca: string, custo: number) => ({
  nome_etapa: "PCR", nome_atividade: "Placa", especificacao_insumo: nome, grupo_escolha: null, quantidade_por_amostra: 1, modo_cobranca,
  custo_unitario: custo, insumo_id, unidade_estoque: "un", unidade_consumo: "un", fator_conversao: 1,
  custo_unitario_estoque: custo, custo_unitario_consumo: custo, fonte_custo: "custo_padrao", referencia_custo: `insumos:${insumo_id}`,
});
/** Kit de R$ 1.000 por corrida de 20 + R$ 10 por amostra, com a engine de verdade. */
const receitaA1 = {
  codigo: "A1",
  etapas: [{ nome_etapa: "PCR", nome_atividade: "Placa", execucoes_por_dia: 1, amostras_por_execucao: 20, tempo_maquina_h: 0, tempo_bancada_h: 0 }],
  equip: [],
  insumos: [insumoA1(9, "Kit", "por_execucao", 1000), insumoA1(10, "Ponteira", "por_amostra", 10)],
  valorHoraPessoal: 0,
  custoHoraOverhead: 0,
  params: { dias_uteis_ano: 222, margem_lucro: 0, impostos: 0, taxas: 0, fundo_reserva: 0, fundo_investimento: 0 },
};
const custeioA1 = (): Custeio => ({
  breakdowns: [calcularAnalise(receitaA1)],
  paraAmostras: (codigo, n, opcoes) => (codigo === "A1" ? calcularAnaliseOrcamento({ ...receitaA1, numeroAmostras: n, cenario: opcoes }) : null),
});
const provenienciaKit = {
  insumo_id: 9,
  unidade_estoque: "un",
  unidade_consumo: "un",
  fator_conversao: 1,
  quantidade_consumo: 1,
  quantidade_estoque: 1,
  fonte_custo: "custo_padrao",
  custo_unitario_estoque: 1000,
  custo_unitario_consumo: 1000,
  referencia_custo: "insumos:9",
};

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/costing/loader", () => ({
  calcularTodas,
}));
vi.mock("./eventos", () => ({ registrarEvento }));
vi.mock("@/lib/orcamento/governanca", () => ({ exigirPapelOrcamento }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from,
    rpc,
  })),
}));

describe("actions de orcamentos", () => {
  beforeEach(() => {
    redirect.mockClear();
    revalidatePath.mockClear();
    from.mockReset();
    rpc.mockReset();
    rpc.mockResolvedValue({ error: null });
    insert.mockClear();
    select.mockClear();
    single.mockClear();
    eq.mockReset();
    deleteRow.mockReset();
    deleteEq.mockReset();
    deleteSelect.mockReset();
    deleteEq.mockReturnValue({ eq: deleteEq, select: deleteSelect });
    deleteSelect.mockResolvedValue({ data: [{ id: 42 }], error: null });
    update.mockReset();
    registrarEvento.mockReset();
    exigirPapelOrcamento.mockReset();
    calcularTodas.mockReset();
    calcularTodas.mockResolvedValue(semCusteio);
    from.mockReturnValue({ insert, select, delete: deleteRow, update });
    insert.mockReturnValue({ select });
    select.mockReturnValue({ single, eq });
    eq.mockReturnValue({ single });
    deleteRow.mockReturnValue({ eq: deleteEq });
    // a ação confere a linha devolvida: update(...).eq(...).select("id")
    update.mockReturnValue({ eq: vi.fn(() => ({ select: vi.fn(async () => ({ data: [{ id: 42 }], error: null })) })) });
    single.mockResolvedValue({ data: { id: 42 }, error: null });
  });

  it("bloqueia exclusao de orcamento enviado", async () => {
    const { excluirOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    single.mockResolvedValue({ data: { status: "enviado" }, error: null });

    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento/42?erro_exclusao=");

    expect(exigirPapelOrcamento).toHaveBeenCalledWith("cancelar_documento");
    expect(deleteRow).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith(expect.stringContaining("/orcamento/42?erro_exclusao="));
  });

  it("permite exclusao de orcamento em rascunho", async () => {
    const { excluirOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    single.mockResolvedValue({ data: { status: "rascunho" }, error: null });

    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento");

    expect(exigirPapelOrcamento).toHaveBeenCalledWith("cancelar_documento");
    expect(deleteRow).toHaveBeenCalled();
    expect(deleteEq).toHaveBeenCalledWith("id", 42);
    expect(deleteEq).toHaveBeenCalledWith("status", "rascunho");
    expect(deleteSelect).toHaveBeenCalledWith("id");
    expect(from.mock.calls.map(([table]) => table)).toEqual(["orcamentos", "orcamentos"]);
    expect(revalidatePath).toHaveBeenCalledWith("/orcamento");
    expect(redirect).toHaveBeenCalledWith("/orcamento");
  });

  it("não anuncia sucesso quando a exclusão falha no banco", async () => {
    const { excluirOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    single.mockResolvedValue({ data: { status: "rascunho" }, error: null });
    deleteSelect.mockResolvedValue({ data: null, error: { message: "violação de chave" } });

    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento/42?erro_exclusao=");
    expect(revalidatePath).not.toHaveBeenCalledWith("/orcamento");
  });

  it.each(["aprovado", "recusado", "cancelado", "arquivado"])("não tenta excluir estado %s", async (status) => {
    const { excluirOrcamento } = await import("./orcamentos");
    single.mockResolvedValue({ data: { status }, error: null });
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento/42?erro_exclusao=");
    expect(deleteRow).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("nega sem permissão antes de qualquer acesso ao banco", async () => {
    const { excluirOrcamento } = await import("./orcamentos");
    exigirPapelOrcamento.mockRejectedValueOnce(new Error("Sem permissão"));
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    await expect(excluirOrcamento(formData)).resolves.toEqual({ ok: false, message: "Sem permissão" });
    expect(from).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([{ data: [] }, { data: [{ id: 99 }] }])("não anuncia exclusão sem o ID removido exato: %j", async ({ data }) => {
    const { excluirOrcamento } = await import("./orcamentos");
    single.mockResolvedValue({ data: { status: "rascunho" }, error: null });
    deleteSelect.mockResolvedValue({ data, error: null });
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento/42?erro_exclusao=");
    expect(redirect).not.toHaveBeenCalledWith("/orcamento");
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(from.mock.calls.map(([table]) => table)).toEqual(["orcamentos", "orcamentos"]);
  });

  it.each([
    { data: null, error: null },
    { data: { status: "rascunho" }, error: { message: "leitura negada" } },
  ])("não escreve quando a leitura não confirma rascunho: %j", async (result) => {
    const { excluirOrcamento } = await import("./orcamentos");
    single.mockResolvedValue(result);
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    await expect(excluirOrcamento(formData)).rejects.toThrow("NEXT_REDIRECT:/orcamento/42?erro_exclusao=");
    expect(deleteRow).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("remove análise pela RPC e devolve a recusa do banco sem lançar", async () => {
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { status: "rascunho", status_operacional: "preenchido", fonte_custo_insumos: "custo_padrao" }, error: null }) }) }) };
      }
      if (table === "orcamento_itens") {
        return { select: () => ({ eq: async () => ({ data: [{ codigo_analise: "A1", n_amostras: 2, custo_unitario: 1, preco_unitario: 1, valor_snapshot: {} }], error: null }) }) };
      }
      throw new Error(`Tabela inesperada no teste: ${table}`);
    });
    rpc.mockResolvedValueOnce({ error: { code: "42501", message: "Sem permissão para esta ação (orcamentos.criar_editar). Peça ao administrador para liberar em Usuários." } });
    const { salvarItemOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("codigo_analise", "A1");
    formData.set("acao", "remover");

    const estado = await salvarItemOrcamento({ ok: false }, formData);

    expect(estado.ok).toBe(false);
    expect(estado.message).toMatch(/Sem permissão/);
    expect(rpc).toHaveBeenCalledWith("salvar_item_orcamento", expect.objectContaining({
      p_orcamento_id: 42,
      p_codigo_analise: "A1",
      p_n_amostras: 0,
    }));
  });

  it("não chama o banco para módulo revisado", async () => {
    from.mockImplementation(() => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: { status: "enviado", status_operacional: "revisado" }, error: null }) }) }),
    }));
    const { salvarItemOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("codigo_analise", "A1");
    formData.set("n_amostras", "3");

    const estado = await salvarItemOrcamento({ ok: false }, formData);
    expect(estado.ok).toBe(false);
    expect(estado.message).toMatch(/travadas/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("cancela orcamento com o motivo digitado, preservando historico", async () => {
    const { cancelarOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("motivo", "Cliente pediu cancelamento");
    single.mockResolvedValue({ data: { status: "aprovado" }, error: null });
    const estado = await cancelarOrcamento({ ok: false }, formData);

    expect(estado.ok).toBe(true);
    expect(exigirPapelOrcamento).toHaveBeenCalledWith("cancelar_documento");
    expect(rpc).toHaveBeenCalledWith("transicionar_orcamento", expect.objectContaining({
      p_orcamento_id: 42,
      p_status_destino: "cancelado",
      p_observacao: "Cliente pediu cancelamento",
    }));
    expect(revalidatePath).toHaveBeenCalledWith("/orcamento/42");
    expect(revalidatePath).toHaveBeenCalledWith("/orcamento");
  });

  it("não cancela sem motivo", async () => {
    const { cancelarOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    const estado = await cancelarOrcamento({ ok: false }, formData);
    expect(estado).toEqual({ ok: false, message: "Informe o motivo do cancelamento." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("inclui análise gravando item e custo congelado na mesma RPC (ORC2-1)", async () => {
    calcularTodas.mockResolvedValue(custeioA1());
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { status: "rascunho", status_operacional: "pendente", fonte_custo_insumos: "custo_medio_ponderado" }, error: null }) }) }) };
      }
      if (table === "orcamento_itens") {
        return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
      }
      throw new Error(`Tabela inesperada no teste: ${table}`);
    });

    const { salvarItemOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("codigo_analise", "A1");
    formData.set("n_amostras", "10");
    formData.set("acao", "incluir");

    const estado = await salvarItemOrcamento({ ok: false }, formData);

    expect(estado.ok).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("salvar_item_orcamento", expect.objectContaining({
      p_orcamento_id: 42,
      p_codigo_analise: "A1",
      p_n_amostras: 10,
      p_valor_snapshot: expect.objectContaining({
        proveniencia_dimensional: expect.arrayContaining([provenienciaKit]),
      }),
      p_custo_snapshot: expect.objectContaining({
        linhas: expect.arrayContaining([
          expect.objectContaining({ proveniencia_dimensional: expect.arrayContaining([provenienciaKit]) }),
        ]),
      }),
    }));
  });

  it("cobra só a parte da corrida quando ela é dividida com outros trabalhos", async () => {
    calcularTodas.mockResolvedValue(custeioA1());
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { status: "rascunho", status_operacional: "pendente", fonte_custo_insumos: "custo_padrao" }, error: null }) }) }) };
      }
      return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    });

    const { salvarItemOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("codigo_analise", "A1");
    formData.set("n_amostras", "5");
    formData.set("acao", "quantidade");
    formData.set("dividir_corrida", "on");
    const estado = await salvarItemOrcamento({ ok: false }, formData);

    // 5 de 20 lugares: R$ 250 do kit + 5 × R$ 10 = R$ 300
    expect(rpc).toHaveBeenCalledWith("salvar_item_orcamento", expect.objectContaining({
      p_custo_unitario: 60,
      p_valor_snapshot: expect.objectContaining({ corrida_dividida: true }),
    }));
    expect(estado.message).toBe("A1: 5 amostras salvas, dividindo a corrida com outros trabalhos.");
  });

  it("grava o custo da corrida inteira quando o pedido não enche o lote", async () => {
    calcularTodas.mockResolvedValue(custeioA1());
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { status: "rascunho", status_operacional: "pendente", fonte_custo_insumos: "custo_padrao" }, error: null }) }) }) };
      }
      return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    });

    const { salvarItemOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("codigo_analise", "A1");
    formData.set("n_amostras", "5");
    formData.set("acao", "incluir");
    await salvarItemOrcamento({ ok: false }, formData);

    // 1 kit de R$ 1.000 + 5 × R$ 10 = R$ 1.050 (o lote cheio daria 5 × R$ 60 = R$ 300)
    expect(rpc).toHaveBeenCalledWith("salvar_item_orcamento", expect.objectContaining({
      p_custo_unitario: 210,
      p_valor_snapshot: expect.objectContaining({
        numero_execucoes: 1,
        composicao_totais: expect.objectContaining({ custo_total: 1050, reagentes: 1050 }),
      }),
      p_custo_snapshot: expect.objectContaining({
        totais: expect.objectContaining({ custo: 1050, reagentes: 1050 }),
      }),
    }));
  });

  it("traz as análises do orçamento com o custo da quantidade pedida", async () => {
    calcularTodas.mockResolvedValue(custeioA1());
    from.mockImplementation((table: string) => {
      if (table === "demanda_analises") {
        return { select: () => ({ eq: async () => ({ data: [{ codigo_analise: "A1", quantidade_amostras: 3 }, { codigo_analise: "A1", quantidade_amostras: 2 }], error: null }) }) };
      }
      return { select: () => ({ eq: () => ({ single: async () => ({ data: { fonte_custo_insumos: "custo_padrao" }, error: null }) }) }) };
    });

    const { incluirAnalisesDaDemandaNoOrcamento } = await import("./orcamentos");
    const estado = await incluirAnalisesDaDemandaNoOrcamento(42, 7);

    expect(estado.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("salvar_item_orcamento", expect.objectContaining({
      p_n_amostras: 5,
      p_custo_unitario: 210,
    }));
  });

  it("mantém a corrida dividida ao recalcular", async () => {
    calcularTodas.mockResolvedValue(custeioA1());
    from.mockImplementation((table: string) => ({
      select: () => ({
        eq: () => table === "orcamentos"
          ? { maybeSingle: async () => ({ data: { status: "rascunho", fonte_custo_insumos: "custo_padrao", custo_revisao: 3 }, error: null }) }
          : Promise.resolve({
              data: [{ id: 7, codigo_analise: "A1", n_amostras: 5, custo_unitario: 4, preco_unitario: 4, valor_snapshot: { corrida_dividida: true } }],
              error: null,
            }),
      }),
    }));
    const { recalcularOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("operacao_id", "11111111-1111-4111-8111-111111111111");
    const resultado = await recalcularOrcamento(formData);

    expect(resultado.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith("recalcular_orcamento_transacional", expect.objectContaining({
      p_itens: [expect.objectContaining({ id: 7, custo_unitario: 60, valor_snapshot: expect.objectContaining({ corrida_dividida: true }) })],
    }));
  });

  it("recalcula com operacao fornecida e nao atualiza status depois da RPC", async () => {
    const operacaoId = "11111111-1111-4111-8111-111111111111";
    calcularTodas.mockResolvedValue(custeioA1());
    const updateOrcamento = vi.fn(() => ({
      eq: vi.fn(async () => ({ error: null })),
    }));
    let leituraOrcamento = 0;
    let leituraItens = 0;
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: leituraOrcamento++ === 0
                  ? {
                      status: "rascunho",
                      fonte_custo_insumos: "custo_padrao",
                      custo_revisao: 3,
                    }
                  : { status: "rascunho" },
                error: null,
              }),
            }),
          }),
          update: updateOrcamento,
        };
      }
      if (table === "orcamento_itens") {
        return {
          select: () => ({
            eq: async () => ({
              data: leituraItens++ === 0
                ? [{
                    id: 7,
                    codigo_analise: "A1",
                    n_amostras: 10,
                    custo_unitario: 4,
                    preco_unitario: 4,
                    valor_snapshot: null,
                  }]
                : [{ id: 7 }],
              error: null,
            }),
          }),
        };
      }
      throw new Error(`Tabela inesperada no teste: ${table}`);
    });

    const { recalcularOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("motivo", "Atualização controlada");
    formData.set("fonte_custo_insumos", "custo_padrao");
    formData.set("operacao_id", operacaoId);

    const resultado = await recalcularOrcamento(formData);

    expect.soft(rpc).toHaveBeenCalledWith(
      "recalcular_orcamento_transacional",
      expect.objectContaining({
        p_operacao_id: operacaoId,
        // 10 amostras numa corrida de 20: R$ 1.000 + 10 × R$ 10 = R$ 1.100
        p_itens: [expect.objectContaining({ id: 7, codigo_analise: "A1", n_amostras: 10, custo_unitario: 110 })],
      }),
    );
    expect.soft(updateOrcamento).not.toHaveBeenCalled();
    expect.soft(resultado).toEqual({
      ok: true,
      message: "Orçamento recalculado com sucesso.",
    });
  });

  it("retorna falha explicita quando o id do orcamento e invalido", async () => {
    const { recalcularOrcamento } = await import("./orcamentos");

    const resultado = await recalcularOrcamento(new FormData());

    expect(resultado).toEqual({
      ok: false,
      message: "Informe um orçamento válido para recalcular.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("retorna falha explicita quando o orcamento nao existe", async () => {
    from.mockImplementation((table: string) => {
      if (table === "orcamentos") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: null, error: null }),
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Tabela inesperada no teste: ${table}`);
    });
    const { recalcularOrcamento } = await import("./orcamentos");
    const formData = new FormData();
    formData.set("orcamento_id", "42");
    formData.set("operacao_id", "55555555-5555-4555-8555-555555555555");

    const resultado = await recalcularOrcamento(formData);

    expect(resultado).toEqual({
      ok: false,
      message: "Orçamento não encontrado para recálculo.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
