import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { carregarPlanilha } from "@/lib/cadastros/leitura-planilha";
import { CAMPOS_BEM, type BemPatrimonial, type CatalogosBem } from "@/lib/equipamentos/bens";
import { lerAbaBens, planejarImportacao, resumirImportacao } from "@/lib/equipamentos/bens-importacao";
import { ABA_BENS, ABA_INSTRUCOES, ABA_LISTAS, criarBaseBens, criarModeloBens, type ListasBens } from "@/lib/equipamentos/bens-planilha";

const HOJE = "2026-12-29";
const LISTAS: ListasBens = {
  projetos: [{ id: 1, nome: "Projeto Rio" }, { id: 2, nome: "Projeto Mar" }],
  locais: [{ id: 7, nome: "Sala 1" }],
  proprietarios: ["UFPR", "Instituto Exemplo"],
  tipos: ["Aquário"],
  responsaveis: ["Pessoa A"],
};
const CATALOGOS: CatalogosBem = { ...LISTAS, equipamentos: [{ id: 30, nome: "Centrífuga" }] };

function bem(parcial: Partial<BemPatrimonial>): BemPatrimonial {
  return {
    id: 1, codigo_patrimonio: null, bem: null, proprietario: null, proprietario_tipo: null, regime_uso: null, tipo_bem: null,
    responsavel_guarda: null, origem_recursos: null, data_aquisicao: null, nota_fiscal_aquisicao: null, projeto_id: null, projeto: null,
    local_id: null, local_uso: null, inicio_uso: null, valor_referencia: null, garantia_ate: null, vida_util_meses: null, valor_residual: null,
    evidencia: null, equipamento_id: null, numero_serie: null, fabricante: null, modelo: null, status_operacional: "operacional", ativo: true,
    observacoes: null, cadastro_completo: false, ...parcial,
  };
}

const LINHA = {
  codigo_patrimonio: "PAT-10", bem: "Bancada", patrimonio_de: "ufpr", regime_uso: "Comodato", tipo_bem: "Mobiliário", responsavel_guarda: "Pessoa A",
  origem_recursos: "Convênio", data_aquisicao: "15/03/2024", nota_fiscal_aquisicao: "99", projeto: "projeto rio", local_uso: "sala 1",
  inicio_uso: new Date(Date.UTC(2024, 3, 1)), custo_aquisicao: "R$ 1.500,50", garantia_ate: "15/03/2026", vida_util_meses: 120, valor_residual: 150, evidencia: "Termo 1",
};

/** Preenche a planilha modelo e passa pelo arquivo de verdade, como a pessoa faria. */
async function planilha(linhas: Record<string, unknown>[], preparar: (sheet: ExcelJS.Worksheet) => void = () => {}) {
  const workbook = criarModeloBens(LISTAS);
  const sheet = workbook.getWorksheet(ABA_BENS)!;
  linhas.forEach((linha, indice) => {
    CAMPOS_BEM.forEach((campo, coluna) => {
      if (linha[campo.chave] != null) sheet.getCell(indice + 2, coluna + 1).value = linha[campo.chave] as ExcelJS.CellValue;
    });
  });
  preparar(sheet);
  const { workbook: lida, leitor } = await carregarPlanilha((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
  expect(leitor).toBe("exceljs");
  return lida;
}

async function conferir(linhas: Record<string, unknown>[], existentes: BemPatrimonial[] = [], catalogos = CATALOGOS) {
  const aba = lerAbaBens(await planilha(linhas));
  expect(aba.erro).toBeUndefined();
  return planejarImportacao(aba.linhas, existentes, catalogos, HOJE);
}

describe("planilha modelo", () => {
  it("tem a aba Bens com os 17 títulos, instruções e listas de escolha", async () => {
    const workbook = await planilha([]);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([ABA_BENS, ABA_INSTRUCOES, ABA_LISTAS]);
    const bens = workbook.getWorksheet(ABA_BENS)!;
    expect((bens.getRow(1).values as string[]).slice(1)).toEqual(CAMPOS_BEM.map((campo) => campo.rotulo + (campo.obrigatorio ? " *" : "")));
    expect(bens.getColumn(1).numFmt).toBe("@");
    const listas = workbook.getWorksheet(ABA_LISTAS)!;
    expect((listas.getRow(2).values as string[]).slice(1)).toEqual(["ATGC", "Próprio da ATGC", "Equipamento de laboratório", "Pessoa A", "Projeto Mar", "Sala 1"]);
    // projeto (coluna J) só aceita a lista; proprietário (C) sugere
    expect(bens.getCell("J2").dataValidation).toMatchObject({ type: "list", showErrorMessage: true, formulae: ["Listas!$E$2:$E$3"] });
    expect(bens.getCell("C500").dataValidation.type).toBe("list");
    expect(bens.getCell("C500").dataValidation.showErrorMessage).not.toBe(true);
  });

  it("em branco, diz que não há bem preenchido", async () => {
    expect(lerAbaBens(await planilha([])).erro).toMatch(/não tem nenhum bem preenchido/);
  });
});

describe("leitura da aba", () => {
  it("aceita outra ordem, títulos parecidos e cabeçalho abaixo da primeira linha", () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Planilha1");
    sheet.addRow(["Levantamento de bens"]);
    sheet.addRow(["PROJETO", "Descrição do bem", "Nº do patrimônio", "Proprietário*", "Local", "INICIO DO USO", "Evidência", "Cor"]);
    sheet.addRow(["Projeto Rio", "Mesa", 1234, "ATGC", "Galpão", "01/02/2025", "Termo 2", "azul"]);
    const aba = lerAbaBens(workbook);
    expect(aba.erro).toBeUndefined();
    expect(aba.avisos.join(" ")).toMatch(/ficam de fora: Cor/);
    const [item] = planejarImportacao(aba.linhas, [], CATALOGOS, HOJE);
    expect(item).toMatchObject({ linha: 3, situacao: "novo", gravar: { codigo_patrimonio: "1234", descricao: "Mesa", patrimonio_de: "ATGC", local_uso: "Galpão", inicio_uso: "2025-02-01" } });
  });

  it("recusa planilha sem coluna obrigatória ou de outro assunto", () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Bens").addRow(["Código patrimonial", "Bem", "Projeto"]);
    expect(lerAbaBens(workbook).erro).toMatch(/faltam as colunas obrigatórias Proprietário, Local de uso, Início do uso, Evidência ou protocolo/);
    const outra = new ExcelJS.Workbook();
    outra.addWorksheet("Notas").addRow(["Aluno", "Nota"]);
    expect(lerAbaBens(outra).erro).toMatch(/planilha modelo/);
  });
});

describe("conferência da importação", () => {
  it("converte e resolve a linha completa", async () => {
    const [item] = await conferir([LINHA]);
    expect(item.erros).toEqual([]);
    expect(item).toMatchObject({
      situacao: "novo",
      nome: "PAT-10 · Bancada",
      gravar: {
        codigo_patrimonio: "PAT-10", descricao: "Bancada", equipamento_id: null, patrimonio_de: "UFPR", regime_uso: "comodato", projeto_id: 1,
        local_id: 7, local_uso: null, data_aquisicao: "2024-03-15", inicio_uso: "2024-04-01", custo_aquisicao: 1500.5, garantia_ate: "2026-03-15",
        vida_util_meses: 120, valor_residual: 150, evidencia: "Termo 1",
      },
    });
  });

  it("aponta cada obrigatório vazio e cada valor que não dá para ler", async () => {
    const [vazia, errada] = await conferir([
      { origem_recursos: "x" },
      { ...LINHA, codigo_patrimonio: "PAT-11", projeto: "Outro", inicio_uso: "abril", custo_aquisicao: "mil", regime_uso: "Alugado", vida_util_meses: "10,5" },
    ]);
    // o projeto é o único que pode ficar para depois
    expect(vazia.erros).toHaveLength(6);
    expect(vazia.erros.some((erro) => erro.includes("Projeto"))).toBe(false);
    expect(vazia.erros[0]).toBe("Linha 2, Código patrimonial: campo obrigatório");
    expect(errada.situacao).toBe("erro");
    expect(errada.erros.map((erro) => erro.split(":")[0])).toEqual([
      "Linha 3, Regime de uso", "Linha 3, Projeto", "Linha 3, Início do uso", "Linha 3, Valor de referência (R$)", "Linha 3, Vida útil em meses",
    ]);
  });

  it("bem novo sem projeto entra com o projeto a definir; projeto que não existe continua erro", async () => {
    const [semProjeto, desconhecido] = await conferir([
      { ...LINHA, projeto: undefined },
      { ...LINHA, codigo_patrimonio: "PAT-13", projeto: "Projeto que não existe" },
    ]);
    expect(semProjeto).toMatchObject({ situacao: "novo", erros: [], gravar: { projeto_id: null } });
    expect(semProjeto.avisos).toEqual(["Linha 2: sem projeto, entra com o projeto a definir."]);
    expect(desconhecido.situacao).toBe("erro");
  });

  it("código repetido na planilha é erro; já cadastrado não vira bem novo", async () => {
    const existentes = [bem({ id: 5, codigo_patrimonio: "pat-10", bem: "Bancada", projeto_id: 1, projeto: "Projeto Rio" })];
    const itens = await conferir([LINHA, { ...LINHA, codigo_patrimonio: "PAT-12" }, { ...LINHA, codigo_patrimonio: "pat-12" }], existentes);
    expect(itens[0]).toMatchObject({ situacao: "mudanca", id: 5 });
    expect(itens[0].mudancas).toContain("Proprietário");
    expect(itens[0].mudancas).not.toContain("Projeto");
    expect(itens[1].situacao).toBe("novo");
    expect(itens[2].erros[0]).toMatch(/também está na linha 3/);
    expect(resumirImportacao(itens)).toMatchObject({ linhas: 3, novos: 1, comMudanca: 1, comErro: 1 });
  });

  it("avisa possível repetição e liga ao catálogo pelo nome", async () => {
    const existentes = [bem({ id: 5, codigo_patrimonio: "PAT-0010", bem: "Outra" })];
    const [item] = await conferir([{ ...LINHA, bem: "centrifuga" }], existentes);
    expect(item.avisos[0]).toMatch(/^Linha 2: código PAT-10 parecido com PAT-0010/);
    expect(item).toMatchObject({ situacao: "novo", ligadoAoCatalogo: true, gravar: { equipamento_id: 30, descricao: null } });
  });

  it("nomes de instituição diferentes só na caixa ficam com a primeira grafia", async () => {
    const itens = await conferir([
      { ...LINHA, patrimonio_de: "Fundação Teste" },
      { ...LINHA, codigo_patrimonio: "PAT-20", patrimonio_de: "FUNDAÇÃO TESTE" },
      { ...LINHA, codigo_patrimonio: "PAT-21", patrimonio_de: "Outra instituição" },
    ]);
    expect(itens[1].gravar?.patrimonio_de).toBe("Fundação Teste");
    expect(itens[2].erros[0]).toMatch(/Proprietário: escreva o nome da instituição/);
  });
});

describe("base exportada", () => {
  const completo = bem({
    id: 8, codigo_patrimonio: "0042", bem: "Centrífuga", proprietario: "ATGC", proprietario_tipo: "atgc", regime_uso: "proprio_atgc", tipo_bem: "Equipamento de laboratório",
    responsavel_guarda: "Pessoa A", data_aquisicao: "2024-03-15", nota_fiscal_aquisicao: "123", projeto_id: 2, projeto: "Projeto Mar", local_id: 7, local_uso: "Sala 1",
    inicio_uso: "2024-04-01", valor_referencia: "2500.00", vida_util_meses: 60, valor_residual: 0, evidencia: "Termo", equipamento_id: 30, numero_serie: "SN1", cadastro_completo: true,
  });
  const antigo = bem({ id: 9, bem: "Centrífuga", equipamento_id: 30, numero_serie: "SN2" });

  async function base(alterar: (sheet: ExcelJS.Worksheet) => void = () => {}) {
    const workbook = criarBaseBens([completo, antigo], LISTAS);
    alterar(workbook.getWorksheet(ABA_BENS)!);
    const { workbook: lida } = await carregarPlanilha((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    return lerAbaBens(lida);
  }

  it("sai com valores de verdade e volta sem mudar nada", async () => {
    const workbook = criarBaseBens([completo, antigo], LISTAS);
    const sheet = workbook.getWorksheet(ABA_BENS)!;
    expect(sheet.getCell("A2").value).toBe("0042");
    expect(sheet.getCell("H2").value).toEqual(new Date(Date.UTC(2024, 2, 15)));
    expect(sheet.getCell("M2").value).toBe(2500);
    const aba = await base();
    expect(aba.erro).toBeUndefined();
    expect(aba.avisos).toEqual([]);
    const itens = planejarImportacao(aba.linhas, [completo, antigo], CATALOGOS, HOJE);
    expect(itens.map((item) => [item.id, item.situacao, item.erros])).toEqual([[8, "igual", []], [9, "igual", []]]);
  });

  it("completa pelo ID o bem que não tinha código, sem apagar o que ficou em branco", async () => {
    const aba = await base((sheet) => {
      sheet.getCell("A3").value = "0043";
      sheet.getCell("C3").value = "UFPR";
      sheet.getCell("B2").value = null; // célula vazia mantém o valor
    });
    const itens = planejarImportacao(aba.linhas, [completo, antigo], CATALOGOS, HOJE);
    expect(itens[0].situacao).toBe("igual");
    expect(itens[1]).toMatchObject({ id: 9, situacao: "mudanca", gravar: { codigo_patrimonio: "0043", patrimonio_de: "UFPR" } });
    expect(itens[1].avisos.join(" ")).toMatch(/continua incompleto, falta Projeto, Local de uso, Início do uso, Evidência/);
  });

  it("não troca o código para o de outro bem nem aceita ID que não existe", async () => {
    const aba = await base((sheet) => {
      sheet.getCell("A3").value = "0042";
      sheet.getCell("A2").value = "0050";
    });
    const itens = planejarImportacao(aba.linhas, [completo, antigo], CATALOGOS, HOJE);
    expect(itens[1].erros[0]).toMatch(/já é o código de 0042 \(Centrífuga\)/);
    const semId = planejarImportacao(aba.linhas, [completo], CATALOGOS, HOJE);
    expect(semId[1].erros[0]).toMatch(/ID no Kontrol: “9” não existe/);
  });
});
