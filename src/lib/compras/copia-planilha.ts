import ExcelJS from "exceljs";

import { statusInfo } from "@/components/app/status";
import { formatDateTime } from "@/lib/formatters";

/**
 * Planilha com a cópia do que uma limpeza do histórico de compras apagou
 * (0201). A cópia guarda as linhas como estavam no banco: as colunas mais lidas
 * vêm primeiro, com nome de gente, e o resto do que estava preenchido vem depois.
 */
type Linha = Record<string, unknown>;
export type CopiaDaLimpeza = Record<string, unknown>;

type Aba = { tabela: string; nome: string; colunas: [campo: string, titulo: string][] };

const ABAS: Aba[] = [
  {
    tabela: "pedidos_internos",
    nome: "Pedidos",
    colunas: [
      ["id", "Pedido nº"], ["titulo", "Título"], ["status", "Situação"], ["solicitante", "Quem pediu"], ["projeto_id", "Projeto"],
      ["criado_em", "Aberto em"], ["pedido_compra_id", "Compra nº"], ["justificativa", "Justificativa"], ["fonte_recurso", "Fonte de pagamento"],
      ["orcamento_previo_total", "Orçamento prévio (R$)"], ["concluido_em", "Concluído em"],
    ],
  },
  {
    tabela: "pedidos_internos_itens",
    nome: "Itens dos pedidos",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["especificacao", "Item"], ["quantidade", "Quantidade"], ["unidade", "Unidade"],
      ["quantidade_recebida", "Recebido"], ["orcamento_previo", "Orçamento prévio (R$)"], ["insumo_id", "Insumo do cadastro"],
    ],
  },
  {
    tabela: "pedidos_internos_cotacoes",
    nome: "Orçamentos",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["fornecedor_nome", "Fornecedor"], ["valor_total", "Valor (R$)"], ["prazo_entrega_dias", "Prazo (dias)"],
      ["validade", "Validade"], ["escolhida", "Escolhido"], ["justificativa_escolha", "Por que foi escolhido"],
    ],
  },
  {
    tabela: "pedidos_internos_aprovacoes",
    nome: "Aprovações",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["criado_em", "Quando"], ["etapa", "Etapa"], ["decisao", "Decisão"], ["responsavel", "Quem"], ["comentario", "Comentário"],
    ],
  },
  {
    tabela: "pedidos_internos_comunicacoes",
    nome: "Comunicações",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["criado_em", "Quando"], ["assunto", "Assunto"], ["remetente", "De"], ["destinatarios", "Para"], ["observacao", "Texto"],
    ],
  },
  {
    tabela: "pedidos_internos_anexos",
    nome: "Documentos",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["titulo", "Documento"], ["tipo", "Tipo"], ["arquivo_nome", "Arquivo"], ["url", "Link"],
      ["storage_path", "Onde o arquivo está guardado"], ["usuario", "Quem anexou"], ["criado_em", "Quando"],
    ],
  },
  {
    tabela: "pedidos_compra",
    nome: "Compras",
    colunas: [
      ["id", "Compra nº"], ["status", "Situação"], ["fornecedor_id", "Fornecedor"], ["projeto_id", "Projeto"], ["solicitante", "Quem pediu"],
      ["aprovador", "Quem aprovou"], ["data_solicitacao", "Solicitada em"], ["data_aprovacao", "Aprovada em"], ["data_prevista_entrega", "Entrega prevista"],
      ["compra_origem_id", "Nasceu da compra nº"],
    ],
  },
  {
    tabela: "pedidos_compra_itens",
    nome: "Itens das compras",
    colunas: [
      ["pedido_id", "Compra nº"], ["insumo_id", "Insumo"], ["quantidade", "Quantidade"], ["quantidade_recebida", "Recebido"],
      ["custo_unitario_estimado", "Custo unitário estimado (R$)"],
    ],
  },
  {
    tabela: "pedidos_compra_item_recebimentos",
    nome: "Chegadas das compras",
    colunas: [
      ["pedido_compra_id", "Compra nº"], ["recebido_em", "Quando"], ["insumo_id", "Insumo"], ["quantidade", "Quantidade"],
      ["custo_unitario", "Custo unitário (R$)"], ["codigo_lote", "Lote"], ["validade", "Validade"], ["fornecedor", "Fornecedor"], ["responsavel", "Quem recebeu"],
      ["estornado_em", "Desfeita em"],
    ],
  },
  {
    tabela: "pedidos_internos_item_recebimentos",
    nome: "Chegadas dos pedidos",
    colunas: [
      ["pedido_interno_id", "Pedido nº"], ["recebido_em", "Quando"], ["insumo_id", "Insumo"], ["quantidade", "Quantidade"],
      ["custo_unitario", "Custo unitário (R$)"], ["codigo_lote", "Lote"], ["validade", "Validade"], ["fornecedor", "Fornecedor"], ["responsavel", "Quem recebeu"],
      ["estornado_em", "Desfeita em"],
    ],
  },
  {
    tabela: "eventos_status",
    nome: "Mudanças de situação",
    colunas: [
      ["entidade", "Registro"], ["entidade_id", "Nº"], ["criado_em", "Quando"], ["de_status", "De"], ["para_status", "Para"], ["usuario", "Quem"], ["observacao", "Observação"],
    ],
  },
  { tabela: "previsao_equipamentos", nome: "Equipamentos previstos", colunas: [["pedido_interno_id", "Pedido nº"]] },
];

/** controle interno das chamadas: não diz nada a quem lê a planilha */
const FORA = new Set(["operacao_id", "operacao_payload", "hash_sha256"]);
const COM_NOME: Record<string, "projetos" | "fornecedores" | "insumos"> = {
  projeto_id: "projetos",
  projeto_solicitado_id: "projetos",
  validacao_projeto_id: "projetos",
  fornecedor_id: "fornecedores",
  insumo_id: "insumos",
};
const COM_SITUACAO = new Set(["status", "de_status", "para_status", "status_origem", "status_destino"]);
const REGISTRO: Record<string, string> = { pedido_interno: "Pedido", pedido_compra: "Compra" };

function tituloDaColuna(campo: string): string {
  const palavras = campo.replaceAll("_", " ");
  return palavras.charAt(0).toUpperCase() + palavras.slice(1);
}

function celula(campo: string, valor: unknown, nomes: Record<string, Linha>): ExcelJS.CellValue {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  const cadastro = COM_NOME[campo];
  if (cadastro) return String(nomes[cadastro]?.[String(valor)] ?? valor);
  if (typeof valor === "number") return valor;
  if (typeof valor !== "string") return JSON.stringify(valor);
  if (COM_SITUACAO.has(campo)) return valor === "excluido" ? "Apagado" : statusInfo(valor).label;
  if (campo === "entidade") return REGISTRO[valor] ?? valor;
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return new Date(`${valor}T00:00:00Z`);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valor)) return formatDateTime(valor);
  return valor;
}

export function montarPlanilhaDaCopia(copia: CopiaDaLimpeza, resumo: [string, string][]): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  const capa = workbook.addWorksheet("Resumo");
  capa.columns = [{ width: 28 }, { width: 90 }];
  for (const linha of resumo) capa.addRow(linha);
  capa.getColumn(1).font = { bold: true };
  capa.getColumn(2).alignment = { wrapText: true, vertical: "top" };

  const nomes = (copia.nomes ?? {}) as Record<string, Linha>;
  for (const aba of ABAS) {
    const linhas = (Array.isArray(copia[aba.tabela]) ? copia[aba.tabela] : []) as Linha[];
    if (linhas.length === 0) continue;
    const principais = new Set(aba.colunas.map(([campo]) => campo));
    const outras = [...new Set(linhas.flatMap((linha) => Object.keys(linha)))].filter(
      (campo) => !principais.has(campo) && !FORA.has(campo) && linhas.some((linha) => linha[campo] !== null && linha[campo] !== ""),
    );
    const colunas = [...aba.colunas, ...outras.map((campo): [string, string] => [campo, tituloDaColuna(campo)])];
    const sheet = workbook.addWorksheet(aba.nome, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = colunas.map(([campo, titulo]) => ({
      key: campo,
      header: titulo,
      width: Math.min(48, Math.max(12, titulo.length + 2)),
      style: { numFmt: "General" },
    }));
    sheet.getRow(1).font = { bold: true };
    for (const linha of linhas) {
      const row = sheet.addRow(Object.fromEntries(colunas.map(([campo]) => [campo, celula(campo, linha[campo], nomes)])));
      row.eachCell((c) => {
        if (c.value instanceof Date) c.numFmt = "dd/mm/yyyy";
      });
    }
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colunas.length } };
  }
  return workbook;
}
