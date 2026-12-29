import { nomeNormalizado } from "@/lib/pedido/item-novo";

/**
 * Ligação das receitas das análises ao cadastro de insumos. Sem ela, o reagente
 * entra a R$ 0,00 no custo. A mesma decisão ("Microtubo 1,5 mL" é este item do
 * cadastro) vale para todas as linhas com o mesmo nome, em todas as análises.
 */
export type LinhaReceita = {
  id: number;
  codigo_analise: string;
  especificacao_insumo: string | null;
  unidade: string | null;
  quantidade_por_amostra: number | null;
  insumo_id: number | null;
};

export type InsumoLigavel = {
  id: number;
  especificacao: string | null;
  unidade: string | null;
  unidade_consumo: string | null;
  sinonimos?: string[] | null;
};

export type GrupoSemLigacao = {
  nome: string;
  linhas: number[];
  analises: string[];
  unidades: string[];
  /** falso quando toda linha tem quantidade zero (alternativa não usada): não pesa no custo */
  emUso: boolean;
};

export function agruparSemLigacao(linhas: readonly LinhaReceita[]): GrupoSemLigacao[] {
  const grupos = new Map<string, GrupoSemLigacao>();
  for (const linha of linhas) {
    const nome = (linha.especificacao_insumo ?? "").trim().replace(/\s+/g, " ");
    if (linha.insumo_id || !nome) continue;
    const chave = comMicro(nome).toLowerCase();
    const grupo = grupos.get(chave) ?? { nome, linhas: [], analises: [], unidades: [], emUso: false };
    grupo.linhas.push(linha.id);
    if (!grupo.analises.includes(linha.codigo_analise)) grupo.analises.push(linha.codigo_analise);
    const unidade = (linha.unidade ?? "").trim();
    if (unidade && !grupo.unidades.includes(unidade)) grupo.unidades.push(unidade);
    if (Number(linha.quantidade_por_amostra ?? 0) > 0) grupo.emUso = true;
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].sort((a, b) => Number(b.emUso) - Number(a.emUso) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Os dois sinais de micro (µ e μ) viram "u", como a equipe digita. */
function comMicro(texto: string) {
  return texto.replace(/[µμ]/g, "u");
}

function medidas(nome: string): Set<string> {
  const achadas = comMicro(nome).toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|ul|mm|um|mg|kg|g|l)\b/g);
  return new Set([...achadas].map(([, numero, unidade]) => `${Number(numero.replace(",", "."))}${unidade}`));
}

function filtro(nome: string): "com" | "sem" | null {
  const achado = /\b(com|sem) filtro\b/.exec(nomeNormalizado(nome));
  return achado ? (achado[1] as "com" | "sem") : null;
}

/** Volume, tamanho ou filtro diferentes: o nome parece, mas é outro item. */
function eOutroItem(a: string, b: string): boolean {
  const [ma, mb] = [medidas(a), medidas(b)];
  if (ma.size > 0 && mb.size > 0 && ![...ma].some((m) => mb.has(m))) return true;
  const [fa, fb] = [filtro(a), filtro(b)];
  return fa !== null && fb !== null && fa !== fb;
}

const SEM_PESO = new Set(["de", "da", "do", "das", "dos", "para", "com", "sem", "por", "em", "un", "ml", "ul", "kit", "cx", "pacote", "unidades"]);

/** Palavras que identificam o item, com as medidas ("1.5ml") contando como palavra. */
function palavras(nome: string): Set<string> {
  const soltas = nomeNormalizado(comMicro(nome)).split(" ").filter((p) => p.length > 1 && !/^\d+[a-z]{0,2}$/.test(p) && !SEM_PESO.has(p));
  return new Set([...soltas, ...medidas(nome)]);
}

/** O item do cadastro que parece ser o da receita; `igual` quando o nome é o mesmo. */
export function sugerirInsumo(nome: string, cadastro: readonly InsumoLigavel[]): { id: number; igual: boolean } | null {
  const alvoNormalizado = nomeNormalizado(comMicro(nome));
  const alvo = palavras(nome);
  let melhor: { id: number; emComum: number; sobra: number } | null = null;
  for (const insumo of cadastro) {
    const especificacao = insumo.especificacao ?? "";
    if (nomeNormalizado(comMicro(especificacao)) === alvoNormalizado) return { id: insumo.id, igual: true };
    if (alvo.size === 0 || eOutroItem(nome, especificacao)) continue;
    const doItem = palavras([especificacao, ...(insumo.sinonimos ?? [])].join(" "));
    // a primeira palavra diz o que é o item (hipoclorito, ponteira): sem ela, é outro
    if (!doItem.has([...alvo][0])) continue;
    const emComum = [...alvo].filter((p) => doItem.has(p)).length;
    // metade do nome ou mais; no empate, o item com menos palavras a mais
    if (emComum / alvo.size < 0.5) continue;
    const sobra = doItem.size - emComum;
    if (!melhor || emComum > melhor.emComum || (emComum === melhor.emComum && sobra < melhor.sobra)) melhor = { id: insumo.id, emComum, sobra };
  }
  return melhor ? { id: melhor.id, igual: false } : null;
}

const UNIDADES: Record<string, string> = {
  und: "un", unid: "un", unidade: "un", unidades: "un",
  reacao: "reacao", reacoes: "reacao", rxn: "reacao", rxns: "reacao",
  amostras: "amostra",
  litro: "l", litros: "l", grama: "g", gramas: "g", mililitro: "ml", mililitros: "ml", microlitro: "ul", microlitros: "ul",
};

function unidadePadrao(unidade: string | null | undefined): string {
  const limpa = nomeNormalizado(comMicro(unidade ?? ""));
  return UNIDADES[limpa] ?? limpa;
}

/**
 * A quantidade da receita só pode ser multiplicada pelo custo do cadastro se as
 * duas usarem a mesma unidade: 0,5 mL a preço de frasco sai centenas de vezes mais caro.
 */
export function conferirUnidade(
  unidadesDaReceita: readonly string[],
  insumo: Pick<InsumoLigavel, "unidade" | "unidade_consumo">,
): "igual" | "diferente" | "sem_unidade" {
  const doCadastro = unidadePadrao(insumo.unidade_consumo?.trim() || insumo.unidade);
  const daReceita = unidadesDaReceita.map(unidadePadrao).filter(Boolean);
  if (!doCadastro || daReceita.length === 0) return "sem_unidade";
  return daReceita.every((u) => u === doCadastro) ? "igual" : "diferente";
}

/** Lê os insumos marcados na tela: grupo marcado sem item escolhido volta em `semEscolha`. */
export function lerLigacoes(formData: FormData) {
  const ligacoes: { nome: string; insumoId: number; linhas: number[] }[] = [];
  const semEscolha: string[] = [];
  for (const grupo of formData.getAll("grupo").map(String)) {
    const linhas = [...new Set(String(formData.get(`linhas_${grupo}`) ?? "").split(",").map(Number))]
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const nome = String(formData.get(`nome_${grupo}`) ?? "").trim() || "um insumo";
    const insumoId = Number(formData.get(`insumo_${grupo}`) || 0);
    if (!Number.isSafeInteger(insumoId) || insumoId <= 0) {
      semEscolha.push(nome);
    } else if (linhas.length > 0) {
      ligacoes.push({ nome, insumoId, linhas });
    }
  }
  return { ligacoes, semEscolha };
}
