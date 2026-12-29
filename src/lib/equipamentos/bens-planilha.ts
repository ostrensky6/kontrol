/**
 * Planilhas dos bens patrimoniais (0200): o modelo em branco e a base
 * exportada. As duas têm a mesma aba "Bens", com os 17 campos da planilha
 * padrão, então a base exportada volta pela importação.
 */
import ExcelJS from "exceljs";

import {
  CAMPOS_BEM,
  PROPRIETARIOS_PADRAO,
  REGIMES_USO,
  TIPOS_BEM,
  rotuloRegime,
  rotulosPorId,
  rotuloSituacao,
  valoresEmUso,
  type BemPatrimonial,
  type ChaveCampoBem,
  type Nomeado,
} from "@/lib/equipamentos/bens";
import { COLUNA_ID, COLUNAS_EXTRAS, MAX_LINHAS } from "@/lib/equipamentos/bens-importacao";

export const ABA_BENS = "Bens";
export const ABA_INSTRUCOES = "Instruções";
export const ABA_LISTAS = "Listas";

export type ListasBens = {
  projetos: readonly Nomeado[];
  locais: readonly Nomeado[];
  proprietarios: readonly string[];
  tipos: readonly string[];
  responsaveis: readonly string[];
};

const AZUL = "FF1D4ED8";
const CINZA = "FF475569";

const LARGURAS: Partial<Record<ChaveCampoBem, number>> = { bem: 38, projeto: 34, evidencia: 34, local_uso: 28, responsavel_guarda: 28, origem_recursos: 24, tipo_bem: 26 };

/** Colunas com lista de escolha. Fora da lista: recusa (`fixa`) ou só sugere. */
const LISTAS: readonly { campo: ChaveCampoBem; titulo: string; fixa: boolean }[] = [
  { campo: "patrimonio_de", titulo: "Proprietário", fixa: false },
  { campo: "regime_uso", titulo: "Regime de uso", fixa: true },
  { campo: "tipo_bem", titulo: "Tipo do bem", fixa: false },
  { campo: "responsavel_guarda", titulo: "Responsável pela guarda", fixa: false },
  { campo: "projeto", titulo: "Projeto", fixa: true },
  { campo: "local_uso", titulo: "Local de uso", fixa: false },
];

function valoresDaLista(campo: ChaveCampoBem, listas: ListasBens): string[] {
  switch (campo) {
    case "patrimonio_de":
      return [...PROPRIETARIOS_PADRAO, ...valoresEmUso(listas.proprietarios).filter((nome) => !(PROPRIETARIOS_PADRAO as readonly string[]).includes(nome))];
    case "regime_uso":
      return REGIMES_USO.map((regime) => regime.rotulo);
    case "tipo_bem":
      return [...TIPOS_BEM, ...valoresEmUso(listas.tipos).filter((tipo) => !(TIPOS_BEM as readonly string[]).includes(tipo))];
    case "responsavel_guarda":
      return valoresEmUso(listas.responsaveis);
    case "projeto":
      return [...rotulosPorId(listas.projetos).values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
    case "local_uso":
      return valoresEmUso(listas.locais.map((local) => local.nome));
    default:
      return [];
  }
}

type ValidacaoLista = ExcelJS.DataValidation;
/** `dataValidations` existe no ExcelJS, mas não nos tipos dele. */
type AbaComValidacao = ExcelJS.Worksheet & { dataValidations: { add(intervalo: string, regra: ValidacaoLista): void } };

function letraDaColuna(numero: number): string {
  let letras = "";
  for (let resto = numero; resto > 0; resto = Math.floor((resto - 1) / 26)) letras = String.fromCharCode(65 + ((resto - 1) % 26)) + letras;
  return letras;
}

function adicionarAbaBens(workbook: ExcelJS.Workbook, extras: boolean): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(ABA_BENS, { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
  sheet.columns = [
    ...CAMPOS_BEM.map((campo) => ({
      key: campo.chave as string,
      header: campo.obrigatorio ? `${campo.rotulo} *` : campo.rotulo,
      width: LARGURAS[campo.chave] ?? Math.max(campo.rotulo.length + 5, 16),
    })),
    ...(extras
      ? [
          ...COLUNAS_EXTRAS.map((coluna) => ({ key: coluna.chave as string, header: coluna.rotulo as string, width: 20 })),
          { key: "situacao", header: "Situação", width: 20 },
          { key: "id", header: COLUNA_ID, width: 15 },
        ]
      : []),
  ];
  for (const campo of CAMPOS_BEM) {
    const coluna = sheet.getColumn(campo.chave);
    if (campo.tipo === "texto") coluna.numFmt = "@";
    if (campo.tipo === "data") coluna.numFmt = "dd/mm/yyyy";
    if (campo.tipo === "valor") coluna.numFmt = "#,##0.00";
    if (campo.tipo === "inteiro") coluna.numFmt = "0";
  }
  const titulos = sheet.getRow(1);
  titulos.height = 32;
  titulos.eachCell((celula, numero) => {
    const campo = CAMPOS_BEM[numero - 1];
    celula.numFmt = "@";
    celula.font = { bold: true, color: { argb: "FFFFFFFF" } };
    celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: campo?.obrigatorio ? AZUL : CINZA } };
    celula.alignment = { vertical: "middle", wrapText: true };
    if (campo) celula.note = `${campo.obrigatorio ? "Obrigatório. " : "Opcional. "}${campo.dica}`;
  });
  return sheet;
}

function adicionarInstrucoes(workbook: ExcelJS.Workbook, base: boolean) {
  const sheet = workbook.addWorksheet(ABA_INSTRUCOES);
  sheet.columns = [{ width: 30 }, { width: 14 }, { width: 74 }, { width: 34 }];
  const textos = [
    "Cadastro patrimonial dos bens",
    `Preencha a aba “${ABA_BENS}”, um bem por linha. As colunas azuis, com *, são obrigatórias; só o projeto pode ficar em branco, para definir depois. Não mude a linha de títulos.`,
    `Projeto, proprietário, local, tipo e responsável têm lista para escolher (aba “${ABA_LISTAS}”). O projeto precisa ser um dos cadastrados no Kontrol.`,
    "Proprietário: escreva ATGC, UFPR ou o nome da outra instituição, sempre do mesmo jeito.",
    "O código patrimonial não se repete. Bem que já está no Kontrol só é atualizado se você marcar isso na importação; célula vazia mantém o que já está lá.",
    `Para importar: Estoque, Equipamentos, “Importar planilha”. O Kontrol confere tudo antes e mostra erros e possíveis repetidos. São até ${MAX_LINHAS} bens por vez.`,
    ...(base ? [`A coluna “${COLUNA_ID}” identifica o bem. Não mude; em bem novo, deixe em branco.`] : []),
  ];
  for (const texto of textos) {
    const linha = sheet.addRow([texto]);
    sheet.mergeCells(linha.number, 1, linha.number, 4);
    linha.alignment = { wrapText: true, vertical: "top" };
    linha.height = texto.length > 130 ? 32 : 17;
  }
  sheet.getRow(1).font = { bold: true, size: 14 };
  sheet.getRow(1).height = 22;
  sheet.addRow([]);
  const cabecalho = sheet.addRow(["Campo", "Preenchimento", "O que escrever", "Exemplo"]);
  cabecalho.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cabecalho.eachCell((celula) => {
    celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CINZA } };
  });
  for (const campo of CAMPOS_BEM) {
    const linha = sheet.addRow([campo.rotulo, campo.obrigatorio ? "Obrigatório" : "Opcional", campo.dica, campo.exemplo]);
    linha.alignment = { wrapText: true, vertical: "top" };
    if (campo.obrigatorio) linha.getCell(2).font = { bold: true, color: { argb: AZUL } };
  }
}

function adicionarListas(workbook: ExcelJS.Workbook, bens: ExcelJS.Worksheet, listas: ListasBens, linhasComLista: number) {
  const sheet = workbook.addWorksheet(ABA_LISTAS, { views: [{ state: "frozen", ySplit: 1 }] });
  LISTAS.forEach((lista, indice) => {
    const coluna = indice + 1;
    const valores = valoresDaLista(lista.campo, listas);
    sheet.getColumn(coluna).width = 34;
    sheet.getColumn(coluna).numFmt = "@";
    sheet.getCell(1, coluna).value = lista.titulo;
    sheet.getCell(1, coluna).font = { bold: true };
    valores.forEach((valor, posicao) => {
      sheet.getCell(posicao + 2, coluna).value = valor;
    });
    if (valores.length === 0) return;
    const daLista = letraDaColuna(coluna);
    const dosBens = letraDaColuna(CAMPOS_BEM.findIndex((campo) => campo.chave === lista.campo) + 1);
    (bens as AbaComValidacao).dataValidations.add(`${dosBens}2:${dosBens}${linhasComLista + 1}`, {
      type: "list",
      allowBlank: true,
      formulae: [`${ABA_LISTAS}!$${daLista}$2:$${daLista}$${valores.length + 1}`],
      showErrorMessage: lista.fixa,
      errorStyle: "stop",
      errorTitle: lista.titulo,
      error: lista.campo === "projeto" ? "Escolha um projeto da lista. O projeto precisa estar cadastrado no Kontrol." : "Escolha uma opção da lista.",
    });
  });
}

function novaPasta(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Kontrol";
  workbook.created = new Date();
  return workbook;
}

/** Planilha padrão em branco. */
export function criarModeloBens(listas: ListasBens): ExcelJS.Workbook {
  const workbook = novaPasta();
  const bens = adicionarAbaBens(workbook, false);
  adicionarInstrucoes(workbook, false);
  adicionarListas(workbook, bens, listas, MAX_LINHAS);
  return workbook;
}

function numeroDaCelula(valor: number | string | null): number | null {
  if (valor == null || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/** Data do Excel; o texto "aaaa-mm-dd" não ordena nem filtra como data. */
function dataDaCelula(valor: string | null): Date | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}/.test(valor)) return null;
  const data = new Date(`${valor.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Base patrimonial (a lista inteira ou o que os filtros deixaram). */
export function criarBaseBens(bens: readonly BemPatrimonial[], listas: ListasBens): ExcelJS.Workbook {
  const workbook = novaPasta();
  const sheet = adicionarAbaBens(workbook, true);
  const projetos = rotulosPorId(listas.projetos);
  for (const bem of bens) {
    sheet.addRow({
      codigo_patrimonio: bem.codigo_patrimonio,
      bem: bem.bem,
      patrimonio_de: bem.proprietario,
      regime_uso: rotuloRegime(bem.regime_uso),
      tipo_bem: bem.tipo_bem,
      responsavel_guarda: bem.responsavel_guarda,
      origem_recursos: bem.origem_recursos,
      data_aquisicao: dataDaCelula(bem.data_aquisicao),
      nota_fiscal_aquisicao: bem.nota_fiscal_aquisicao,
      projeto: bem.projeto_id == null ? null : (projetos.get(Number(bem.projeto_id)) ?? bem.projeto),
      local_uso: bem.local_uso,
      inicio_uso: dataDaCelula(bem.inicio_uso),
      custo_aquisicao: numeroDaCelula(bem.valor_referencia),
      garantia_ate: dataDaCelula(bem.garantia_ate),
      vida_util_meses: bem.vida_util_meses,
      valor_residual: numeroDaCelula(bem.valor_residual),
      evidencia: bem.evidencia,
      numero_serie: bem.numero_serie,
      fabricante: bem.fabricante,
      modelo: bem.modelo,
      situacao: rotuloSituacao(bem.status_operacional, bem.ativo),
      id: Number(bem.id),
    });
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, bens.length + 1), column: sheet.columnCount } };
  adicionarInstrucoes(workbook, true);
  adicionarListas(workbook, sheet, listas, Math.max(bens.length + 200, 500));
  return workbook;
}
