/**
 * Importação em lote dos bens patrimoniais (planilha padrão, 0200).
 *
 * Funções puras: leem a aba, conferem cada linha e dizem o que vai acontecer
 * (bem novo, bem já cadastrado com ou sem mudança, linha com erro). Quem grava é
 * a ação `importarBens`, com o mesmo plano que a pessoa conferiu na tela.
 *
 * - linha com erro fica de fora; as outras entram;
 * - código que já está no Kontrol não vira bem novo: só é atualizado se a pessoa
 *   marcar isso, e célula vazia mantém o valor atual;
 * - a coluna ID, que vem na planilha exportada, identifica o bem que ainda não
 *   tem código patrimonial.
 */
import type ExcelJS from "exceljs";

import { erroLinha, LINHAS_BUSCA_CABECALHO, normalizarChave, parseDataBr, parseNumeroBr, valorCelula } from "@/lib/cadastros/importacao";
import {
  CAMPOS_BEM,
  FICHA_VAZIA,
  chaveCodigo,
  donoDoCodigo,
  duplicidadesPossiveis,
  fichaDoBem,
  indiceDuplicidade,
  linhaDoBanco,
  nomeDoBem,
  padronizarProprietario,
  resolverEquipamento,
  resolverLocal,
  resolverProjeto,
  resolverRegime,
  textoLimpo,
  validarFicha,
  type BemPatrimonial,
  type CatalogosBem,
  type ChaveCampoBem,
  type FichaBem,
  type LinhaBemBanco,
} from "@/lib/equipamentos/bens";

/** Colunas a mais que a exportação leva e a importação aceita. */
export const COLUNAS_EXTRAS = [
  { chave: "numero_serie", rotulo: "Número de série", max: 80 },
  { chave: "fabricante", rotulo: "Fabricante", max: 120 },
  { chave: "modelo", rotulo: "Modelo", max: 120 },
] as const;

export const COLUNA_ID = "ID no Kontrol";
export const MAX_LINHAS = 2000;

type ChaveExtra = (typeof COLUNAS_EXTRAS)[number]["chave"];
export type ChaveColuna = ChaveCampoBem | ChaveExtra | "id";

/** Outros nomes que as planilhas da equipe usam para a mesma coluna. */
const OUTROS_NOMES: Partial<Record<ChaveColuna, readonly string[]>> = {
  codigo_patrimonio: ["codigo do patrimonio", "codigo de patrimonio", "patrimonio", "numero do patrimonio", "numero de patrimonio", "n do patrimonio", "tombamento", "plaqueta"],
  bem: ["descricao", "descricao do bem", "nome do bem"],
  patrimonio_de: ["proprietario do bem", "patrimonio de", "dono"],
  regime_uso: ["regime"],
  tipo_bem: ["tipo", "tipo de bem"],
  responsavel_guarda: ["responsavel", "guarda", "responsavel de guarda"],
  origem_recursos: ["origem do recurso", "origem de recursos", "fonte dos recursos"],
  data_aquisicao: ["aquisicao", "data da aquisicao"],
  nota_fiscal_aquisicao: ["nota fiscal", "nf", "nota fiscal da aquisicao"],
  local_uso: ["local", "local do uso"],
  inicio_uso: ["inicio de uso", "data de inicio do uso"],
  custo_aquisicao: ["valor", "valor referencia"],
  garantia_ate: ["garantia"],
  vida_util_meses: ["vida util"],
  evidencia: ["evidencia", "protocolo", "evidencia protocolo"],
  numero_serie: ["serie", "n de serie", "numero serie"],
  id: ["id", "id kontrol"],
};

/** "Valor de referência (R$) *" → "valor de referencia" */
export function chaveCabecalho(valor: unknown): string {
  return normalizarChave(valor)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const COLUNA_POR_CABECALHO: ReadonlyMap<string, ChaveColuna> = new Map(
  [
    ...CAMPOS_BEM.map((campo) => [campo.chave, campo.rotulo] as const),
    ...COLUNAS_EXTRAS.map((coluna) => [coluna.chave, coluna.rotulo] as const),
    ["id", COLUNA_ID] as const,
  ].flatMap(([chave, rotulo]): [string, ChaveColuna][] => [
    ...(OUTROS_NOMES[chave] ?? []).map((nome): [string, ChaveColuna] => [nome, chave]),
    [chaveCabecalho(rotulo), chave],
  ]),
);

const ROTULOS: Record<ChaveColuna, string> = Object.fromEntries([
  ...CAMPOS_BEM.map((campo) => [campo.chave, campo.rotulo]),
  ...COLUNAS_EXTRAS.map((coluna) => [coluna.chave, coluna.rotulo]),
  ["id", COLUNA_ID],
]) as Record<ChaveColuna, string>;

export type LinhaPlanilhaBens = { linha: number; celulas: Partial<Record<ChaveColuna, unknown>> };

export type AbaBens = { linhas: LinhaPlanilhaBens[]; erro?: string; avisos: string[] };

function vazio(valor: unknown): boolean {
  return valor == null || (typeof valor === "string" && valor.trim() === "");
}

/** Acha a aba e a linha de títulos e devolve as linhas preenchidas. */
export function lerAbaBens(workbook: ExcelJS.Workbook): AbaBens {
  type Achado = { sheet: ExcelJS.Worksheet; linha: number; colunas: Map<number, ChaveColuna>; naoReconhecidas: string[]; repetidas: string[] };
  let melhor: Achado | null = null;
  for (const sheet of workbook.worksheets) {
    for (let linha = 1; linha <= Math.min(LINHAS_BUSCA_CABECALHO, sheet.rowCount); linha += 1) {
      const colunas = new Map<number, ChaveColuna>();
      const usadas = new Set<ChaveColuna>();
      const naoReconhecidas: string[] = [];
      const repetidas: string[] = [];
      sheet.getRow(linha).eachCell((celula, numero) => {
        const titulo = textoLimpo(valorCelula(celula));
        if (!titulo) return;
        const chave = COLUNA_POR_CABECALHO.get(chaveCabecalho(titulo));
        if (!chave) naoReconhecidas.push(titulo);
        else if (usadas.has(chave)) repetidas.push(titulo);
        else {
          usadas.add(chave);
          colunas.set(numero, chave);
        }
      });
      if (colunas.size > (melhor?.colunas.size ?? 1)) melhor = { sheet, linha, colunas, naoReconhecidas, repetidas };
    }
  }
  if (!melhor) {
    return { linhas: [], avisos: [], erro: "Não achei as colunas da planilha padrão. Baixe a planilha modelo e preencha a aba “Bens” sem mudar a linha de títulos." };
  }
  const presentes = new Set(melhor.colunas.values());
  // com a coluna ID (planilha exportada), a obrigatória que falta fica como está no Kontrol
  const ausentes = CAMPOS_BEM.filter((campo) => campo.obrigatorio && !presentes.has(campo.chave));
  if (ausentes.length > 0 && !presentes.has("id")) {
    return {
      linhas: [],
      avisos: [],
      erro: `Na aba “${melhor.sheet.name}” ${ausentes.length === 1 ? "falta a coluna obrigatória" : "faltam as colunas obrigatórias"} ${ausentes.map((campo) => campo.rotulo).join(", ")}. Use a planilha modelo.`,
    };
  }

  const avisos: string[] = [];
  if (melhor.repetidas.length > 0) avisos.push(`Coluna repetida, vale só a primeira: ${melhor.repetidas.join(", ")}.`);
  const ignoradas = melhor.naoReconhecidas.filter((titulo) => chaveCabecalho(titulo) !== "situacao");
  if (ignoradas.length > 0) avisos.push(`Colunas que não são da planilha padrão e ficam de fora: ${ignoradas.join(", ")}.`);

  const linhas: LinhaPlanilhaBens[] = [];
  for (let numero = melhor.linha + 1; numero <= melhor.sheet.rowCount; numero += 1) {
    const row = melhor.sheet.getRow(numero);
    if (!row.hasValues) continue;
    const celulas: LinhaPlanilhaBens["celulas"] = {};
    for (const [coluna, chave] of melhor.colunas) {
      const valor = valorCelula(row.getCell(coluna));
      if (!vazio(valor)) celulas[chave] = valor;
    }
    if (Object.keys(celulas).length > 0) linhas.push({ linha: numero, celulas });
  }
  if (linhas.length === 0) return { linhas, avisos, erro: `A aba “${melhor.sheet.name}” não tem nenhum bem preenchido.` };
  if (linhas.length > MAX_LINHAS) {
    return { linhas: [], avisos, erro: `A planilha tem ${linhas.length} bens. Envie até ${MAX_LINHAS} por vez.` };
  }
  return { linhas, avisos };
}

/** Número digitado numa coluna de texto: 1234 vira "1234", sem casas decimais inventadas. */
function comoTexto(valor: unknown): string {
  if (valor instanceof Date) return parseDataBr(valor) ?? "";
  if (typeof valor === "number") return Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  return textoLimpo(valor);
}

/** Converte as células preenchidas. Devolve só o que a linha trouxe. */
export function interpretarLinha(
  celulas: LinhaPlanilhaBens["celulas"],
  catalogos: CatalogosBem,
): { valores: Partial<FichaBem>; erros: { coluna: ChaveColuna; mensagem: string }[]; avisos: string[] } {
  const valores: Partial<FichaBem> = {};
  const erros: { coluna: ChaveColuna; mensagem: string }[] = [];
  const avisos: string[] = [];
  const falhar = (coluna: ChaveColuna, mensagem: string) => erros.push({ coluna, mensagem });

  for (const campo of CAMPOS_BEM) {
    const bruto = celulas[campo.chave];
    if (vazio(bruto)) continue;
    switch (campo.chave) {
      case "patrimonio_de": {
        const dono = padronizarProprietario(comoTexto(bruto), catalogos.proprietarios);
        if (dono.erro) falhar(campo.chave, dono.erro);
        else valores.patrimonio_de = dono.valor;
        if (dono.aviso) avisos.push(dono.aviso);
        break;
      }
      case "regime_uso": {
        const { regime, erro } = resolverRegime(comoTexto(bruto));
        if (erro) falhar(campo.chave, erro);
        else valores.regime_uso = regime;
        break;
      }
      case "projeto": {
        const { projeto_id, erro } = resolverProjeto(comoTexto(bruto), catalogos.projetos);
        if (erro) falhar(campo.chave, erro);
        else valores.projeto_id = projeto_id;
        break;
      }
      case "local_uso":
        Object.assign(valores, resolverLocal(comoTexto(bruto), catalogos.locais));
        break;
      case "data_aquisicao":
      case "inicio_uso":
      case "garantia_ate": {
        const data = parseDataBr(bruto);
        if (data) valores[campo.chave] = data;
        else falhar(campo.chave, `“${comoTexto(bruto)}” não é uma data. Use dd/mm/aaaa`);
        break;
      }
      case "custo_aquisicao":
      case "valor_residual": {
        const valor = parseNumeroBr(bruto);
        if (valor == null) falhar(campo.chave, `“${comoTexto(bruto)}” não é um valor. Use 1.234,56`);
        else valores[campo.chave] = Math.round(valor * 100) / 100;
        break;
      }
      case "vida_util_meses": {
        const meses = parseNumeroBr(typeof bruto === "string" ? bruto.replace(/\s*m[eê]s(es)?\s*$/i, "") : bruto);
        if (meses == null) falhar(campo.chave, `“${comoTexto(bruto)}” não é um número de meses`);
        else valores.vida_util_meses = meses;
        break;
      }
      default:
        valores[campo.chave] = comoTexto(bruto) || null;
    }
  }
  for (const coluna of COLUNAS_EXTRAS) {
    const bruto = celulas[coluna.chave];
    if (vazio(bruto)) continue;
    const texto = comoTexto(bruto);
    if (texto.length > coluna.max) falhar(coluna.chave, `mais de ${coluna.max} caracteres`);
    else valores[coluna.chave] = texto || null;
  }
  return { valores, erros, avisos };
}

export type SituacaoLinha = "novo" | "mudanca" | "igual" | "erro";

export type ItemImportacao = {
  linha: number;
  situacao: SituacaoLinha;
  /** como o bem aparece na conferência */
  nome: string;
  erros: string[];
  avisos: string[];
  /** bem que já está no Kontrol */
  id?: number;
  /** nomes dos campos que mudam */
  mudancas?: string[];
  /** colunas a gravar: todas no bem novo, só as que mudaram no que já existe */
  gravar?: Partial<LinhaBemBanco>;
  ligadoAoCatalogo?: boolean;
};

const ROTULO_COLUNA_BANCO: Record<string, string> = {
  ...ROTULOS,
  descricao: "Bem (descrição)",
  equipamento_id: "Equipamento do catálogo",
  projeto_id: "Projeto",
  local_id: "Local de uso",
};

function mudancasDoBanco(antes: LinhaBemBanco, depois: LinhaBemBanco): Partial<LinhaBemBanco> {
  return Object.fromEntries(
    Object.entries(depois).filter(([coluna, valor]) => (antes[coluna as keyof LinhaBemBanco] ?? null) !== (valor ?? null)),
  ) as Partial<LinhaBemBanco>;
}

/** Diz o que acontece com cada linha, sem gravar nada. */
export function planejarImportacao(
  linhas: readonly LinhaPlanilhaBens[],
  existentes: readonly BemPatrimonial[],
  catalogos: CatalogosBem,
  hoje: string,
): ItemImportacao[] {
  const indice = indiceDuplicidade(existentes);
  const porId = new Map(existentes.map((bem) => [Number(bem.id), bem]));
  const equipamentos = new Map(catalogos.equipamentos.map((item) => [item.id, item]));
  // o dono escrito numa linha vale de grafia para as seguintes
  const proprietarios = [...catalogos.proprietarios];
  const codigosDaPlanilha = new Map<string, number>();
  const idsDaPlanilha = new Map<number, number>();
  const seriesDaPlanilha = new Map<string, number>();

  return linhas.map(({ linha, celulas }): ItemImportacao => {
    const { valores, erros: errosLeitura, avisos } = interpretarLinha(celulas, { ...catalogos, proprietarios });
    const erros = errosLeitura.map((erro) => erroLinha(linha, ROTULOS[erro.coluna], erro.mensagem));
    const comErro = new Set<string>(errosLeitura.map((erro) => erro.coluna));
    const falhar = (coluna: ChaveColuna, mensagem: string) => erros.push(erroLinha(linha, ROTULOS[coluna], mensagem));
    if (valores.patrimonio_de) proprietarios.push(valores.patrimonio_de);

    // bem que já está no Kontrol: pela coluna ID ou pelo código
    let atual: BemPatrimonial | null = null;
    const codigo = valores.codigo_patrimonio ?? null;
    if (!vazio(celulas.id)) {
      const id = parseNumeroBr(celulas.id);
      atual = id == null ? null : (porId.get(id) ?? null);
      if (!atual) falhar("id", `“${comoTexto(celulas.id)}” não existe. Para cadastrar um bem novo, deixe o ID em branco`);
    }
    const doCodigo = donoDoCodigo(codigo, indice, atual?.id);
    if (doCodigo) {
      if (atual) falhar("codigo_patrimonio", `${codigo} já é o código de ${nomeDoBem(doCodigo)}`);
      else if (vazio(celulas.id)) atual = porId.get(Number(doCodigo.id)) ?? null;
    }

    // repetição dentro da própria planilha
    const chave = chaveCodigo(codigo);
    const linhaDoCodigo = chave ? codigosDaPlanilha.get(chave) : undefined;
    if (linhaDoCodigo) falhar("codigo_patrimonio", `${codigo} também está na linha ${linhaDoCodigo}`);
    else if (chave) codigosDaPlanilha.set(chave, linha);
    if (atual) {
      const linhaDoId = idsDaPlanilha.get(Number(atual.id));
      if (linhaDoId && !linhaDoCodigo) falhar("id", `o mesmo bem também está na linha ${linhaDoId}`);
      else idsDaPlanilha.set(Number(atual.id), linha);
    }

    const anterior = atual ? fichaDoBem(atual) : null;
    const ficha: FichaBem = { ...(anterior ?? FICHA_VAZIA), ...valores };
    const conferida = validarFicha(ficha, { hoje, anterior, semProjeto: true });
    for (const erro of conferida.erros) {
      // a coluna que nem deu para ler já tem a mensagem dela
      if (!comErro.has(erro.campo)) falhar(erro.campo, erro.mensagem);
    }
    const nome = atual
      ? nomeDoBem({ id: Number(atual.id), codigo_patrimonio: ficha.codigo_patrimonio, bem: ficha.bem })
      : [ficha.codigo_patrimonio, ficha.bem].filter(Boolean).join(" · ") || "sem código e sem descrição";
    const avisosLinha = [...avisos, ...conferida.avisos];
    if (atual && conferida.faltam.length > 0 && erros.length === 0) {
      avisosLinha.push(`continua incompleto, falta ${conferida.faltam.map((campo) => campo.rotulo).join(", ")}`);
    }
    if (!atual && erros.length === 0 && ficha.projeto_id == null) avisosLinha.push("sem projeto, entra com o projeto a definir");
    avisosLinha.push(...duplicidadesPossiveis(ficha, indice, atual ? Number(atual.id) : null));
    const serie = textoLimpo(valores.numero_serie).toLowerCase();
    if (serie.length >= 4) {
      const linhaDaSerie = seriesDaPlanilha.get(serie);
      if (linhaDaSerie) avisosLinha.push(`mesmo número de série da linha ${linhaDaSerie}`);
      else seriesDaPlanilha.set(serie, linha);
    }
    const base = { linha, nome, erros, avisos: avisosLinha.map((aviso) => `Linha ${linha}: ${aviso}.`) };
    if (erros.length > 0) return { ...base, situacao: "erro" };

    const antigoId = atual?.equipamento_id == null ? null : Number(atual.equipamento_id);
    // quem já está ligado ao catálogo continua ligado, mesmo com outra descrição
    const equipamentoId = antigoId ?? resolverEquipamento(ficha.bem, catalogos.equipamentos);
    const equipamento = equipamentoId == null ? null : (equipamentos.get(equipamentoId) ?? null);
    const depois = linhaDoBanco(ficha, equipamento);
    if (!atual || !anterior) return { ...base, situacao: "novo", gravar: depois, ligadoAoCatalogo: equipamento != null };

    const antes = linhaDoBanco(anterior, antigoId == null ? null : (equipamentos.get(antigoId) ?? null));
    const gravar = mudancasDoBanco(antes, depois);
    const mudancas = [...new Set(Object.keys(gravar).map((coluna) => ROTULO_COLUNA_BANCO[coluna] ?? coluna))];
    return { ...base, id: Number(atual.id), situacao: mudancas.length > 0 ? "mudanca" : "igual", mudancas, gravar };
  });
}

export type ResumoImportacao = { linhas: number; novos: number; comMudanca: number; iguais: number; comErro: number; ligados: number };

export function resumirImportacao(itens: readonly ItemImportacao[]): ResumoImportacao {
  const contar = (situacao: SituacaoLinha) => itens.filter((item) => item.situacao === situacao).length;
  return {
    linhas: itens.length,
    novos: contar("novo"),
    comMudanca: contar("mudanca"),
    iguais: contar("igual"),
    comErro: contar("erro"),
    ligados: itens.filter((item) => item.situacao === "novo" && item.ligadoAoCatalogo).length,
  };
}
