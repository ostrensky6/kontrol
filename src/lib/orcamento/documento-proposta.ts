// Modelo ÚNICO do documento do cliente (A4 retrato, 28/09): a página da
// proposta, a prévia da elaboração, o link público e o DOCX leem daqui.
// Nunca carrega custo, percentual, parâmetro ou código de rubrica.
import { roundMoney } from "@/lib/costing/pricing";
import { formatDate } from "@/lib/formatters";
import { valorPorExtenso } from "@/lib/valor-extenso";
import { empresaPadrao, type EmpresaEmissora } from "./empresas-emissoras";
import { resolverIdentidadeComAviso, type IdentidadeInstitucional } from "./identidade-institucional";
import { rotuloModalidade } from "./orcamento-economico";
import { rotuloStatusVersaoFinal, statusEfetivoVersaoFinal } from "./rotulos-status";
import { STATUS_VIVOS } from "./transicoes-versao";
import { textoParaPlano, type DocTexto } from "./texto-rico";
import { secoesImprimiveis, type Assinante, type DetalhamentoServicos, type ServicoCliente, type TextosProposta } from "./textos-proposta";
import { formatarQuantidade, type GrupoCustoId, type ItemInterno, type VisaoInterna } from "./visao-interna";

export type VersaoDoc = {
  numero: string;
  versao: number;
  status: string;
  criado_em?: string | null;
  valido_ate?: string | null;
  validade_dias?: number | null;
  total_final?: number | null;
};

export type DemandaDoc = {
  titulo?: string | null;
  instituicao?: string | null;
  modalidade?: string | null;
  cliente_nome?: string | null;
  cliente_cnpj?: string | null;
  cliente_contato?: string | null;
  cliente_email?: string | null;
  cliente_telefone?: string | null;
  cliente_endereco?: string | null;
  matriz_amostra?: string | null;
  quantidade_amostras_estimada?: number | null;
  prazo_tecnico_dias?: number | null;
} | null;

export type ItemServico = { descricao: string; quantidade: string; valorUnitario: number; valorTotal: number };
export type GrupoServico = { id: GrupoCustoId | "servicos"; titulo: string; itens: ItemServico[]; subtotal: number };
/** Análise que a equipe pode renomear ou dividir na tabela do cliente (só na edição). */
export type AnaliseEditavel = { codigo: string; nomeCatalogo: string; quantidade: number };
export type SecaoDocumento = {
  numero: number;
  chave: string;
  titulo: string;
  linhasAutomaticas: string[];
  texto: DocTexto | null;
};

export type ModeloDocumentoProposta = {
  identidade: IdentidadeInstitucional;
  empresa: EmpresaEmissora;
  rascunho: boolean;
  numero: string;
  versao: number;
  statusRotulo: string;
  emitidoEm: string | null;
  validoAte: string | null;
  validadeDias: number | null;
  cliente: {
    nome: string;
    /** "Razão social" só com CNPJ; pessoa física e cliente sem documento são "Nome" */
    rotuloNome: string;
    documento: string | null;
    /** "CNPJ", "CPF" ou, sem saber qual é, "CNPJ/CPF" */
    rotuloDocumento: string;
    endereco: string | null;
    contato: string | null;
    email: string | null;
    telefone: string | null;
  };
  resumo: { total: number; totalPorExtenso: string | null; prazoDias: number | null; amostras: number | null };
  objeto: { titulo: string; modalidade: string | null; descricao: DocTexto | null };
  escopo: { matriz: string | null; amostras: number | null; analises: string[]; prazoDias: number | null } | null;
  servicos: {
    grupos: GrupoServico[];
    total: number;
    detalhamento: DetalhamentoServicos;
    /** impostos em linha própria: os serviços saem sem eles e o total é o mesmo; null = dentro dos valores */
    imposto: number | null;
    /** há imposto na proposta: a equipe pode escolher a linha separada */
    temImposto: boolean;
    analises: AnaliseEditavel[];
    /** algum unitário × quantidade não fecha com o total da linha: o documento avisa */
    unitarioArredondado: boolean;
  };
  secoes: SecaoDocumento[];
  /** quem assina pela empresa; null = só o nome da empresa */
  assinante: Assinante | null;
  numeracao: { objeto: number; escopo: number | null; servicos: number; aceite: number };
  /** avisos para a equipe (não vão ao papel) */
  avisos: string[];
};

export const NOTA_UNITARIO_ARREDONDADO = "Valor unitário arredondado ao centavo; vale o valor total de cada linha.";

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const inteiroPositivo = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function linhaValidade(dias: number | null, validoAte: string | null) {
  if (!dias && !validoAte) return null;
  const ate = validoAte ? ` (até ${formatDate(validoAte)})` : "";
  return dias
    ? `Validade da proposta: ${dias} dias a partir da emissão${ate}.`
    : `Validade da proposta: até ${formatDate(validoAte)}.`;
}

const GRUPOS_ANALISES: ReadonlySet<GrupoCustoId> = new Set(["laboratorio", "analises_projeto"]);

type LinhaComNumero = ItemServico & { quantidadeNumerica: number };
type GrupoComNumero = Omit<GrupoServico, "itens"> & { itens: LinhaComNumero[] };

const somaDinheiro = (valores: number[]) => roundMoney(valores.reduce((soma, v) => soma + v, 0));

/** Reparte `valor` na proporção dos pesos; o resíduo de centavo vai para a última parte com peso. */
function repartirValor(valor: number, pesos: number[]): number[] {
  const base = pesos.reduce((soma, p) => soma + p, 0);
  if (base <= 0) return pesos.map(() => 0);
  const partes = pesos.map((p) => roundMoney((valor * p) / base));
  const ultima = pesos.findLastIndex((p) => p > 0);
  partes[ultima] = roundMoney(partes[ultima] + valor - somaDinheiro(partes));
  return partes;
}

/** Uma linha por análise e uma só para o que é do projeto (pessoal, material, viagens). */
function resumirPorServico(grupos: GrupoComNumero[]): GrupoComNumero[] {
  const itens = grupos.filter((g) => GRUPOS_ANALISES.has(g.id as GrupoCustoId)).flatMap((g) => g.itens);
  const projeto = grupos.filter((g) => !GRUPOS_ANALISES.has(g.id as GrupoCustoId));
  if (projeto.length > 0) {
    const valor = somaDinheiro(projeto.map((g) => g.subtotal));
    itens.push({ descricao: "Execução do projeto", quantidade: "1", quantidadeNumerica: 1, valorUnitario: valor, valorTotal: valor });
  }
  return itens.length > 0
    ? [{ id: "servicos", titulo: "Serviços", itens, subtotal: somaDinheiro(grupos.map((g) => g.subtotal)) }]
    : [];
}

/** A divisão só vale enquanto fecha com as amostras do orçamento. */
function divisaoFecha(servico: ServicoCliente | undefined, quantidade: number) {
  const soma = (servico?.linhas ?? []).reduce((total, linha) => total + linha.quantidade, 0);
  return (servico?.linhas?.length ?? 0) > 1 && Math.abs(soma - quantidade) < 0.005;
}

function linhasDoItem(item: ItemInterno, valor: number, nome: string, servico: ServicoCliente | undefined): LinhaComNumero[] {
  const linha = (descricao: string, quantidade: number, valorTotal: number): LinhaComNumero => ({
    descricao,
    quantidade: formatarQuantidade(quantidade, item.unidade),
    quantidadeNumerica: quantidade,
    valorUnitario: quantidade > 0 ? roundMoney(valorTotal / quantidade) : valorTotal,
    valorTotal,
  });
  if (!servico?.linhas || !divisaoFecha(servico, item.quantidade)) return [linha(nome, item.quantidade, valor)];
  const valores = repartirValor(valor, servico.linhas.map((l) => l.quantidade));
  return servico.linhas.map((l, i) => linha(l.descricao, l.quantidade, valores[i]));
}

export function montarDocumentoProposta(args: {
  versao: VersaoDoc;
  demanda: DemandaDoc;
  visao: VisaoInterna;
  textos: TextosProposta;
  empresa: EmpresaEmissora | null;
  rascunho?: boolean;
}): ModeloDocumentoProposta {
  const { versao, demanda, visao, textos } = args;
  const rascunho = Boolean(args.rascunho);
  const { identidade, aviso } = resolverIdentidadeComAviso(demanda?.instituicao);
  const empresa = args.empresa ?? empresaPadrao(identidade);
  const validadeDias = inteiroPositivo(versao.validade_dias);
  const validoAte = rascunho ? null : versao.valido_ate ?? null;
  // 14 dígitos é CNPJ, 11 é CPF; outra coisa não diz o que o cliente é
  const digitosDoCliente = String(demanda?.cliente_cnpj ?? "").replace(/\D/g, "").length;

  const servicosCliente = new Map((textos.servicos ?? []).map((s) => [s.codigo, s]));
  const servicoDe = (item: ItemInterno) =>
    GRUPOS_ANALISES.has(item.grupo) && item.codigo ? servicosCliente.get(item.codigo) : undefined;

  const valorImposto = somaDinheiro(visao.operacionais.filter((o) => o.tipo === "imposto").map((o) => o.valorLimpo));
  const temImposto = valorImposto > 0 && valorImposto < visao.total;
  const imposto = textos.impostoSeparado && temImposto ? valorImposto : null;
  const itensVisao = visao.grupos.flatMap((g) => g.itens);
  const semImposto = imposto == null ? null : repartirValor(roundMoney(visao.total - imposto), itensVisao.map((i) => i.naProposta));
  const valorDe = new Map(itensVisao.map((item, i) => [item, semImposto ? semImposto[i] : item.naProposta]));

  const porItem: GrupoComNumero[] = visao.grupos.map((grupo) => ({
    id: grupo.id,
    titulo: grupo.rotuloCliente,
    subtotal: semImposto ? somaDinheiro(grupo.itens.map((item) => valorDe.get(item) ?? 0)) : grupo.naProposta,
    itens: grupo.itens.flatMap((item) => {
      const servico = servicoDe(item);
      // item sem descrição congelada: o nome do grupo basta ao cliente
      const nome = servico?.nome ?? (item.descricaoAusente ? grupo.rotuloCliente : item.descricao);
      return linhasDoItem(item, valorDe.get(item) ?? 0, nome, servico);
    }),
  }));

  // versão emitida antes da escolha existir continua como foi enviada
  const detalhamento = textos.detalhamento ?? "itens";
  const linhas = detalhamento === "servico" ? resumirPorServico(porItem) : porItem;
  const unitarioArredondado = linhas.some((g) =>
    g.itens.some((i) => i.quantidadeNumerica > 0 && roundMoney(i.valorUnitario * i.quantidadeNumerica) !== roundMoney(i.valorTotal)),
  );
  const servicos: GrupoServico[] = linhas.map((g) => ({
    ...g,
    itens: g.itens.map(({ descricao, quantidade, valorUnitario, valorTotal }) => ({ descricao, quantidade, valorUnitario, valorTotal })),
  }));

  const itensAnalises = itensVisao.filter((i) => GRUPOS_ANALISES.has(i.grupo));
  const analises = [...new Set(itensAnalises.map((i) => servicoDe(i)?.nome ?? i.descricao))];
  const analisesEditaveis = new Map<string, AnaliseEditavel>();
  for (const item of itensAnalises) {
    if (item.codigo && !analisesEditaveis.has(item.codigo)) {
      analisesEditaveis.set(item.codigo, { codigo: item.codigo, nomeCatalogo: item.descricao, quantidade: item.quantidade });
    }
  }
  const escopoBase = {
    matriz: texto(demanda?.matriz_amostra),
    amostras: inteiroPositivo(demanda?.quantidade_amostras_estimada),
    analises,
    prazoDias: inteiroPositivo(demanda?.prazo_tecnico_dias),
  };
  const temEscopo = Boolean(escopoBase.matriz || escopoBase.amostras || escopoBase.prazoDias || analises.length);

  const numeroEscopo = temEscopo ? 2 : null;
  const numeroServicos = temEscopo ? 3 : 2;
  const validade = linhaValidade(validadeDias, validoAte);
  const secoes: SecaoDocumento[] = secoesImprimiveis(textos).map((secao, i) => ({
    numero: numeroServicos + 1 + i,
    chave: secao.chave,
    titulo: secao.titulo,
    linhasAutomaticas: secao.chave === "prazos" && validade ? [validade] : [],
    texto: secao.texto,
  }));

  const avisos: string[] = [];
  if (aviso) avisos.push(aviso);
  if (!empresa.cnpj || !empresa.endereco) {
    avisos.push("CNPJ ou endereço da empresa emissora em branco: preencha em Orçamentos › Documento da proposta.");
  }

  for (const { codigo, nomeCatalogo, quantidade } of analisesEditaveis.values()) {
    const servico = servicosCliente.get(codigo);
    if (!servico?.linhas || itensAnalises.some((i) => i.codigo === codigo && divisaoFecha(servico, i.quantidade))) continue;
    const soma = servico.linhas.reduce((total, l) => total + l.quantidade, 0);
    avisos.push(
      `A divisão de ${servico.nome ?? nomeCatalogo} soma ${formatarQuantidade(soma, "amostra")} e o orçamento tem ${formatarQuantidade(quantidade, "amostra")}: a análise saiu em uma linha só. Refaça em Nomes e linhas.`,
    );
  }

  if (!escopoBase.prazoDias && [textos.descricao, ...secoes.map((s) => s.texto)].some((t) => /prazo técnico/i.test(textoParaPlano(t)))) {
    avisos.push("O texto cita o prazo técnico em branco: informe o prazo em Dados do orçamento ou ajuste o texto.");
  }

  if (!textos.assinante && (rascunho || (STATUS_VIVOS as readonly string[]).includes(versao.status))) {
    avisos.push("Falta escolher quem assina pela empresa: a lista está na seção Aceite.");
  }

  return {
    identidade,
    empresa,
    rascunho,
    numero: rascunho ? "Prévia" : versao.numero,
    versao: versao.versao,
    statusRotulo: rascunho
      ? "Prévia, ainda não emitida"
      : rotuloStatusVersaoFinal(statusEfetivoVersaoFinal({ status: versao.status, valido_ate: versao.valido_ate })),
    emitidoEm: rascunho ? null : versao.criado_em ?? null,
    validoAte,
    validadeDias,
    cliente: {
      nome: texto(demanda?.cliente_nome) ?? "—",
      rotuloNome: digitosDoCliente === 14 ? "Razão social" : "Nome",
      documento: texto(demanda?.cliente_cnpj),
      rotuloDocumento: digitosDoCliente === 14 ? "CNPJ" : digitosDoCliente === 11 ? "CPF" : "CNPJ/CPF",
      endereco: texto(demanda?.cliente_endereco),
      contato: texto(demanda?.cliente_contato),
      email: texto(demanda?.cliente_email),
      telefone: texto(demanda?.cliente_telefone),
    },
    resumo: { total: visao.total, totalPorExtenso: valorPorExtenso(visao.total), prazoDias: escopoBase.prazoDias, amostras: escopoBase.amostras },
    objeto: {
      titulo: texto(demanda?.titulo) ?? "Proposta comercial",
      modalidade: demanda?.modalidade ? rotuloModalidade(demanda.modalidade) : null,
      descricao: textos.descricao,
    },
    escopo: temEscopo ? escopoBase : null,
    servicos: {
      grupos: servicos,
      total: visao.total,
      detalhamento,
      imposto,
      temImposto,
      analises: [...analisesEditaveis.values()],
      unitarioArredondado,
    },
    secoes,
    assinante: textos.assinante ?? null,
    numeracao: { objeto: 1, escopo: numeroEscopo, servicos: numeroServicos, aceite: numeroServicos + secoes.length + 1 },
    avisos,
  };
}
