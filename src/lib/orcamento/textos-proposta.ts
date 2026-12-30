import { docDeTextoPlano, normalizarTexto, textoVazio, type DocTexto } from "./texto-rico";

/**
 * Textos do documento da proposta: descrição (objeto) e seções como Prazos,
 * Responsabilidades, Condições comerciais. Na elaboração vêm dos textos
 * padrão da empresa sobrepostos pelos salvos no orçamento; na versão
 * emitida, da coluna da versão, do snapshot ou, em versões antigas, do
 * escopo preliminar com a seção de condições que o documento usava antes.
 */
export type SecaoTexto = { chave: string; titulo: string; texto: DocTexto | null };
/**
 * Como a tabela de valores sai no documento: "servico" = uma linha por análise
 * e uma só para o projeto; "itens" = pessoal, material e diárias linha a linha.
 * Fica junto dos textos porque é escolha do documento, congelada com ele.
 */
export type DetalhamentoServicos = "servico" | "itens";
/** Parte de uma análise mostrada em linha própria (por ponto de coleta, por campanha). */
export type LinhaServico = { descricao: string; quantidade: number };
/**
 * Como uma análise aparece para o cliente: o nome escrito para ele e, se for o
 * caso, a divisão em linhas. Só muda o documento: o custo continua na análise
 * inteira, que é uma corrida só.
 */
export type ServicoCliente = { codigo: string; nome?: string; linhas?: LinhaServico[] };
/** Quem assina pela empresa: cópia do cadastro no dia da escolha, para o documento não mudar depois. */
export type Assinante = { nome: string; cargo?: string; registro?: string };
export type TextosProposta = {
  descricao: DocTexto | null;
  secoes: SecaoTexto[];
  detalhamento?: DetalhamentoServicos;
  /** impostos em linha própria, abaixo dos serviços; ausente = dentro de cada valor */
  impostoSeparado?: boolean;
  servicos?: ServicoCliente[];
  /** ausente = ninguém escolhido: a assinatura sai só com o nome da empresa */
  assinante?: Assinante;
};
export type SecaoPadrao = { chave: string; titulo: string; texto: unknown; ordem: number; ativo: boolean };

export const CHAVE_SECAO_REGEX = /^[a-z0-9_]{2,40}$/;

const LIMITE_TITULO = 120;
const LIMITE_SECOES = 30;
const LIMITE_SERVICOS = 200;
const LIMITE_LINHAS_SERVICO = 40;
export const LIMITE_NOME_SERVICO = 200;
export const LIMITE_NOME_ASSINANTE = 120;
export const LIMITE_REGISTRO_ASSINANTE = 60;

type Objeto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Objeto {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/** Título aparado e cortado no limite; vazio vira null. */
function normalizarTitulo(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const titulo = valor.trim().slice(0, LIMITE_TITULO).trim();
  return titulo || null;
}

function chaveValida(valor: unknown): valor is string {
  return typeof valor === "string" && CHAVE_SECAO_REGEX.test(valor);
}

function normalizarLinhas(valor: unknown): LinhaServico[] {
  if (!Array.isArray(valor)) return [];
  return valor.slice(0, LIMITE_LINHAS_SERVICO).flatMap((bruta): LinhaServico[] => {
    if (!ehObjeto(bruta) || typeof bruta.descricao !== "string") return [];
    const descricao = bruta.descricao.trim().slice(0, LIMITE_NOME_SERVICO).trim();
    const quantidade = Number(bruta.quantidade);
    return descricao && Number.isFinite(quantidade) && quantidade > 0 ? [{ descricao, quantidade }] : [];
  });
}

/** Quem assina, com espaços aparados; sem nome não há assinante. */
export function normalizarAssinante(valor: unknown): Assinante | null {
  if (!ehObjeto(valor)) return null;
  const campo = (bruto: unknown, limite: number) =>
    typeof bruto === "string" ? bruto.replace(/\s+/g, " ").trim().slice(0, limite).trim() : "";
  const nome = campo(valor.nome, LIMITE_NOME_ASSINANTE);
  if (!nome) return null;
  const cargo = campo(valor.cargo, LIMITE_NOME_ASSINANTE);
  const registro = campo(valor.registro, LIMITE_REGISTRO_ASSINANTE);
  return { nome, ...(cargo && { cargo }), ...(registro && { registro }) };
}

/** Nomes e divisões por análise; código repetido fica com o primeiro, sem nada a mostrar sai. */
function normalizarServicos(valor: unknown): ServicoCliente[] {
  if (!Array.isArray(valor)) return [];
  const servicos = new Map<string, ServicoCliente>();
  for (const bruto of valor.slice(0, LIMITE_SERVICOS)) {
    if (!ehObjeto(bruto) || typeof bruto.codigo !== "string") continue;
    const codigo = bruto.codigo.trim();
    if (!codigo || servicos.has(codigo)) continue;
    const nome = typeof bruto.nome === "string" ? bruto.nome.trim().slice(0, LIMITE_NOME_SERVICO).trim() : "";
    const linhas = normalizarLinhas(bruto.linhas);
    if (!nome && linhas.length < 2) continue;
    servicos.set(codigo, { codigo, ...(nome && { nome }), ...(linhas.length >= 2 && { linhas }) });
  }
  return [...servicos.values()];
}

/**
 * Textos gravados (demanda, versão ou snapshot) no formato aceito. Seções com
 * chave inválida ou sem título são descartadas; chave repetida fica com a
 * primeira; no máximo 30 seções. Não objeto vira null. Nunca lança.
 */
export function normalizarTextosProposta(valor: unknown): TextosProposta | null {
  if (!ehObjeto(valor)) return null;
  const secoes: SecaoTexto[] = [];
  const chaves = new Set<string>();
  const brutas = Array.isArray(valor.secoes) ? valor.secoes : [];
  for (const bruta of brutas) {
    if (secoes.length >= LIMITE_SECOES) break;
    if (!ehObjeto(bruta) || !chaveValida(bruta.chave) || chaves.has(bruta.chave)) continue;
    const titulo = normalizarTitulo(bruta.titulo);
    if (!titulo) continue;
    chaves.add(bruta.chave);
    secoes.push({ chave: bruta.chave, titulo, texto: normalizarTexto(bruta.texto) });
  }
  const detalhamento = valor.detalhamento === "servico" || valor.detalhamento === "itens" ? valor.detalhamento : undefined;
  const servicos = normalizarServicos(valor.servicos);
  const assinante = normalizarAssinante(valor.assinante);
  return {
    descricao: normalizarTexto(valor.descricao),
    secoes,
    ...(detalhamento && { detalhamento }),
    ...(valor.impostoSeparado === true && { impostoSeparado: true }),
    ...(servicos.length > 0 && { servicos }),
    ...(assinante && { assinante }),
  };
}

/**
 * Textos da elaboração. Sem textos salvos, a descrição vem do escopo
 * preliminar; com textos salvos, vale a descrição salva (mesmo vazia).
 * Seções: padrões ativos na ordem (a salva com a mesma chave substitui o
 * padrão, inclusive com texto vazio) e depois as salvas sem padrão ativo.
 */
export function resolverTextosDemanda(args: {
  salvos: unknown;
  padroes: SecaoPadrao[];
  escopoLegado: string | null;
}): TextosProposta {
  const salvo = normalizarTextosProposta(args.salvos);
  const salvasPorChave = new Map((salvo?.secoes ?? []).map((secao) => [secao.chave, secao]));

  // padrão com chave ou título inválido não poderia ser salvo: fica de fora
  const ativos = args.padroes
    .filter((padrao) => padrao.ativo && chaveValida(padrao.chave) && normalizarTitulo(padrao.titulo))
    .map((padrao) => ({ padrao, ordem: Number(padrao.ordem) || 0 }))
    .sort((a, b) => a.ordem - b.ordem || (a.padrao.chave < b.padrao.chave ? -1 : a.padrao.chave > b.padrao.chave ? 1 : 0))
    .map(({ padrao }) => padrao);

  const chavesAtivas = new Set<string>();
  const secoes: SecaoTexto[] = [];
  for (const padrao of ativos) {
    if (chavesAtivas.has(padrao.chave)) continue;
    chavesAtivas.add(padrao.chave);
    const salva = salvasPorChave.get(padrao.chave);
    secoes.push(
      salva
        ? { chave: salva.chave, titulo: salva.titulo, texto: salva.texto }
        : { chave: padrao.chave, titulo: normalizarTitulo(padrao.titulo) ?? padrao.chave, texto: normalizarTexto(padrao.texto) },
    );
  }
  for (const salva of salvo?.secoes ?? []) {
    if (!chavesAtivas.has(salva.chave)) secoes.push({ chave: salva.chave, titulo: salva.titulo, texto: salva.texto });
  }

  return {
    descricao: salvo ? salvo.descricao : docDeTextoPlano(args.escopoLegado),
    secoes,
    detalhamento: salvo?.detalhamento ?? "servico",
    ...(salvo?.impostoSeparado && { impostoSeparado: true }),
    ...(salvo?.servicos && { servicos: salvo.servicos }),
    ...(salvo?.assinante && { assinante: salvo.assinante }),
  };
}

/** Seção de condições que o documento legado imprimia fixa. */
export function secaoCondicoesLegado(validadeTexto: string): SecaoTexto {
  const linhas = [
    validadeTexto.trim(),
    "Alterações de escopo, quantidade de amostras, premissas técnicas ou cronograma podem exigir nova versão da proposta.",
  ].filter(Boolean);
  return {
    chave: "condicoes",
    titulo: "Condições comerciais",
    texto: {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: linhas.map((linha) => ({
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: linha }] }],
          })),
        },
      ],
    },
  };
}

/**
 * Textos de uma versão emitida: coluna da versão (editada depois da emissão),
 * senão os do snapshot, senão o legado (escopo + condições comerciais).
 */
export function textosDaVersao(args: {
  coluna: unknown;
  snapshot: unknown;
  escopoLegado: string | null;
  validadeTexto: string;
}): TextosProposta {
  const daColuna = normalizarTextosProposta(args.coluna);
  if (daColuna) return daColuna;
  const doSnapshot = ehObjeto(args.snapshot) ? normalizarTextosProposta(args.snapshot.textos_proposta) : null;
  if (doSnapshot) return doSnapshot;
  return {
    descricao: docDeTextoPlano(args.escopoLegado),
    secoes: [secaoCondicoesLegado(args.validadeTexto)],
  };
}

/** Seções que saem no documento: só as com texto visível. */
export function secoesImprimiveis(textos: TextosProposta): SecaoTexto[] {
  return textos.secoes.filter((secao) => !textoVazio(secao.texto));
}

/** Alguma linha de serviço enviada não foi aceita (sem descrição, sem quantidade): recusar em vez de sumir com ela. */
export function linhasDeServicoPerdidas(enviado: unknown, aceito: TextosProposta): boolean {
  const contar = (servicos: unknown) =>
    (Array.isArray(servicos) ? servicos : []).reduce(
      (total: number, s: unknown) => total + (ehObjeto(s) && Array.isArray(s.linhas) ? s.linhas.length : 0),
      0,
    );
  return ehObjeto(enviado) && contar(enviado.servicos) !== contar(aceito.servicos);
}
