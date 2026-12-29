import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;
const io = vi.hoisted(() => ({
  pode: vi.fn(async () => true),
  tabelas: {} as Record<string, Record<string, unknown>[]>,
  falhaLeitura: null as string | null,
  insert: vi.fn(),
  update: vi.fn(),
  devolver: [{ id: 50 }] as { id: number }[],
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/permissao-efetiva", () => ({ pode: io.pode }));
vi.mock("@/lib/monitoramento/erros", () => ({ registrarErro: vi.fn() }));
vi.mock("@/lib/formatters", async (original) => ({ ...(await original<typeof import("@/lib/formatters")>()), hojeIso: () => "2026-12-29" }));
vi.mock("@/lib/supabase/server", () => ({
  createClientUntyped: async () => ({
    from: (tabela: string) => ({
      select: () => {
        const consulta = {
          order: () => consulta,
          range: async () => (io.falhaLeitura === tabela ? { data: null, error: { message: "queda" } } : { data: io.tabelas[tabela] ?? [], error: null }),
        };
        return consulta;
      },
      insert: (linhas: unknown) => { io.insert(tabela, linhas); return { select: async () => ({ data: io.devolver, error: null }) }; },
      update: (linha: unknown) => ({ eq: (_coluna: string, id: number) => { io.update(tabela, id, linha); return { select: async () => ({ data: io.devolver, error: null }) }; } }),
    }),
  }),
}));

import { importarBens, salvarBem } from "./bens";
import { CAMPOS_BEM } from "@/lib/equipamentos/bens";
import { ABA_BENS, criarModeloBens } from "@/lib/equipamentos/bens-planilha";

const VAZIO = {
  codigo_patrimonio: null, bem: null, proprietario: null, proprietario_tipo: null, regime_uso: null, tipo_bem: null, responsavel_guarda: null,
  origem_recursos: null, data_aquisicao: null, nota_fiscal_aquisicao: null, projeto_id: null, projeto: null, local_id: null, local_uso: null,
  inicio_uso: null, valor_referencia: null, garantia_ate: null, vida_util_meses: null, valor_residual: null, evidencia: null, equipamento_id: null,
  numero_serie: null, fabricante: null, modelo: null, status_operacional: "operacional", ativo: true, observacoes: null, cadastro_completo: false,
};
const COMPLETO: Record<string, string> = {
  codigo_patrimonio: "PAT-1", bem: "Centrífuga", patrimonio_de: "atgc", projeto: "Projeto Rio", local_uso: "Sala 1", inicio_uso: "2026-01-10", evidencia: "Termo 3",
};
const form = (campos: Linha) => {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor as string | Blob);
  return dados;
};

beforeEach(() => {
  vi.clearAllMocks();
  io.pode.mockResolvedValue(true);
  io.falhaLeitura = null;
  io.devolver = [{ id: 50 }];
  io.tabelas = {
    v_patrimonio_bens: [],
    projetos: [{ id: 1, nome: "Projeto Rio" }],
    locais: [{ id: 7, nome: "Sala 1" }],
    equipamentos: [{ id: 30, nome: "Centrífuga" }],
    tecnicos: [],
  };
});

describe("salvar um bem", () => {
  it("cadastra com o proprietário padronizado e projeto, local e equipamento ligados", async () => {
    const estado = await salvarBem({ ok: false }, form({ ...COMPLETO, equipamento_id: "30", custo_aquisicao: "1.500,50" }));
    expect(estado).toMatchObject({ ok: true, id: 50, message: "Bem cadastrado." });
    expect(io.insert).toHaveBeenCalledWith("equipamento_unidades", [expect.objectContaining({
      codigo_patrimonio: "PAT-1", patrimonio_de: "ATGC", projeto_id: 1, local_id: 7, local_uso: null, equipamento_id: 30, descricao: null,
      inicio_uso: "2026-01-10", custo_aquisicao: 1500.5, status_operacional: "operacional", ativo: true,
    })]);
  });

  it("sem os obrigatórios não grava e diz quais faltam", async () => {
    const estado = await salvarBem({ ok: false }, form({ bem: "Mesa" }));
    expect(estado.ok).toBe(false);
    expect(Object.keys(estado.errors ?? {}).sort()).toEqual(["codigo_patrimonio", "evidencia", "inicio_uso", "local_uso", "patrimonio_de", "projeto"]);
    expect(io.insert).not.toHaveBeenCalled();
  });

  it("código que já existe é recusado, mesmo com outra caixa", async () => {
    io.tabelas.v_patrimonio_bens = [{ ...VAZIO, id: 9, codigo_patrimonio: "pat-1", bem: "Freezer" }];
    const estado = await salvarBem({ ok: false }, form(COMPLETO));
    expect(estado.errors?.codigo_patrimonio).toBe("PAT-1 já é o código de pat-1 (Freezer)");
    expect(io.insert).not.toHaveBeenCalled();
  });

  it("possível repetido só grava depois da confirmação", async () => {
    io.tabelas.v_patrimonio_bens = [{ ...VAZIO, id: 9, codigo_patrimonio: "A-9", bem: "Freezer", numero_serie: "SN 77" }];
    const campos = { ...COMPLETO, numero_serie: "sn77" };
    const estado = await salvarBem({ ok: false }, form(campos));
    expect(estado).toMatchObject({ ok: false });
    expect(estado.duplicidades).toHaveLength(1);
    expect(io.insert).not.toHaveBeenCalled();
    expect((await salvarBem(estado, form({ ...campos, confirmar_duplicidade: "on" }))).ok).toBe(true);
  });

  it("completa aos poucos o bem antigo, sem deixar apagar o que ele já tinha", async () => {
    io.tabelas.v_patrimonio_bens = [{ ...VAZIO, id: 9, codigo_patrimonio: "A-9", bem: "Centrífuga", equipamento_id: 30 }];
    const parcial = { id: "9", codigo_patrimonio: "A-9", bem: "Centrífuga", equipamento_id: "30", patrimonio_de: "UFPR" };
    const estado = await salvarBem({ ok: false }, form(parcial));
    expect(estado.ok).toBe(true);
    expect(estado.message).toContain("ainda falta Projeto");
    expect(io.update).toHaveBeenCalledWith("equipamento_unidades", 9, expect.objectContaining({ patrimonio_de: "UFPR", descricao: null }));
    expect((await salvarBem({ ok: false }, form({ ...parcial, codigo_patrimonio: "" }))).errors).toHaveProperty("codigo_patrimonio");
  });

  it("sem permissão, com leitura que falhou ou recusado pelo banco, não diz que salvou", async () => {
    io.pode.mockResolvedValue(false);
    expect((await salvarBem({ ok: false }, form(COMPLETO))).message).toBe("Sua função não permite alterar equipamentos.");
    io.pode.mockResolvedValue(true);
    io.falhaLeitura = "v_patrimonio_bens";
    expect((await salvarBem({ ok: false }, form(COMPLETO))).ok).toBe(false);
    expect(io.insert).not.toHaveBeenCalled();
    io.falhaLeitura = null;
    io.devolver = [];
    expect(await salvarBem({ ok: false }, form(COMPLETO))).toMatchObject({ ok: false, message: expect.stringContaining("não foi cadastrado") });
  });
});

async function arquivo(linhas: Record<string, string>[]): Promise<File> {
  const workbook = criarModeloBens({ projetos: [{ id: 1, nome: "Projeto Rio" }], locais: [], proprietarios: [], tipos: [], responsaveis: [] });
  const sheet = workbook.getWorksheet(ABA_BENS)!;
  linhas.forEach((linha, indice) => CAMPOS_BEM.forEach((campo, coluna) => { if (linha[campo.chave]) sheet.getCell(indice + 2, coluna + 1).value = linha[campo.chave]; }));
  return new File([(await workbook.xlsx.writeBuffer()) as ArrayBuffer], "bens.xlsx");
}

describe("importar a planilha", () => {
  it("confere sem gravar; depois grava só as linhas certas do mesmo arquivo", async () => {
    const file = await arquivo([COMPLETO, { ...COMPLETO, codigo_patrimonio: "PAT-2", projeto: "Projeto que não existe" }]);
    const conferido = await importarBens({ ok: false }, form({ arquivo: file }));
    expect(conferido).toMatchObject({ ok: true, etapa: "conferido", resumo: { linhas: 2, novos: 1, comErro: 1 } });
    expect(io.insert).not.toHaveBeenCalled();

    const outro = await importarBens(conferido, form({ arquivo: await arquivo([COMPLETO]), etapa: "gravar", arquivo_conferido: conferido.arquivo! }));
    expect(outro).toMatchObject({ etapa: "conferido", message: expect.stringContaining("O arquivo mudou") });
    expect(io.insert).not.toHaveBeenCalled();

    const importado = await importarBens(conferido, form({ arquivo: file, etapa: "gravar", arquivo_conferido: conferido.arquivo! }));
    expect(importado).toMatchObject({ ok: true, etapa: "importado", message: "1 bem cadastrado; 1 linha com erro ficou de fora." });
    expect(io.insert).toHaveBeenCalledTimes(1);
    expect(io.insert.mock.calls[0][1]).toHaveLength(1);
  });

  it("bem que já está no Kontrol só muda com a opção marcada", async () => {
    io.tabelas.v_patrimonio_bens = [{ ...VAZIO, id: 9, codigo_patrimonio: "PAT-1", bem: "Centrífuga", observacoes: "guardar" }];
    const file = await arquivo([COMPLETO]);
    const conferido = await importarBens({ ok: false }, form({ arquivo: file }));
    expect(conferido.resumo).toMatchObject({ novos: 0, comMudanca: 1 });
    const gravar = { arquivo: file, etapa: "gravar", arquivo_conferido: conferido.arquivo! };
    expect((await importarBens(conferido, form(gravar))).ok).toBe(false);
    expect(io.update).not.toHaveBeenCalled();
    expect(await importarBens(conferido, form({ ...gravar, atualizar_existentes: "on" }))).toMatchObject({ ok: true, etapa: "importado" });
    expect(io.update).toHaveBeenCalledTimes(1);
    // só o que a planilha traz: a observação e a situação do bem ficam como estão
    expect(io.update.mock.calls[0][2]).not.toHaveProperty("observacoes");
    expect(io.update.mock.calls[0][2]).not.toHaveProperty("status_operacional");
  });

  it("recusa o que não é planilha do Excel", async () => {
    const estado = await importarBens({ ok: false }, form({ arquivo: new File(["a;b;c"], "bens.csv") }));
    expect(estado).toMatchObject({ ok: false });
    expect(estado.etapa).toBeUndefined();
  });
});
