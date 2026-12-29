/**
 * Motores, modelos, preços e funções da inteligência artificial (0197, 0199).
 * Sem segredo nenhum: este arquivo também vai para o navegador.
 *
 * Preços em US$ por milhão de tokens, consultados em 26/12/2026 nas páginas dos
 * provedores. O gasto mostrado no app é estimativa; a fatura do provedor manda.
 */
export const PROVEDORES = ["deepseek", "anthropic", "openai"] as const;
export type Provedor = (typeof PROVEDORES)[number];

export const ROTULO_PROVEDOR: Record<Provedor, string> = {
  deepseek: "DeepSeek",
  anthropic: "Anthropic",
  openai: "OpenAI",
};

/** "do DeepSeek", "da Anthropic", "da OpenAI". */
export function doProvedor(provedor: Provedor): string {
  return `${provedor === "deepseek" ? "do" : "da"} ${ROTULO_PROVEDOR[provedor]}`;
}

/** Onde criar a chave de cada motor. */
export const SITE_DA_CHAVE: Record<Provedor, string> = {
  deepseek: "https://platform.deepseek.com/api_keys",
  anthropic: "https://platform.claude.com/settings/keys",
  openai: "https://platform.openai.com/api-keys",
};

type Tarifa = { entrada: number; cache: number; saida: number };

export type Modelo = {
  id: string;
  rotulo: string;
  tarifa: Tarifa;
  /** Tarifa do horário de pico (só DeepSeek). */
  pico?: Tarifa;
  /** Tarifa da consulta inteira quando a entrada passa de `acimaDe` tokens. */
  longa?: { acimaDe: number; tarifa: Tarifa };
  /** Não lê foto nem PDF. */
  soTexto?: boolean;
};

export const MODELOS: Record<Provedor, readonly Modelo[]> = {
  deepseek: [
    {
      id: "deepseek-flash",
      rotulo: "deepseek-flash",
      tarifa: { entrada: 0.15, cache: 0.003, saida: 0.6 },
      pico: { entrada: 0.3, cache: 0.006, saida: 1.2 },
    },
    {
      id: "deepseek-v4-pro",
      rotulo: "deepseek-v4-pro",
      tarifa: { entrada: 0.66, cache: 0.022, saida: 1.98 },
      pico: { entrada: 1.32, cache: 0.044, saida: 3.96 },
      soTexto: true,
    },
  ],
  anthropic: [
    { id: "claude-opus-5-6", rotulo: "Claude Opus 5.6", tarifa: { entrada: 4, cache: 0.2, saida: 20 } },
    { id: "claude-sonnet-5-6", rotulo: "Claude Sonnet 5.6", tarifa: { entrada: 2, cache: 0.1, saida: 10 } },
    {
      id: "claude-haiku-5-5",
      rotulo: "Claude Haiku 5.5",
      tarifa: { entrada: 0.1, cache: 0.01, saida: 0.5 },
      longa: { acimaDe: 100_000, tarifa: { entrada: 0.5, cache: 0.05, saida: 2.5 } },
    },
  ],
  openai: [
    {
      id: "gpt-6.2-sol",
      rotulo: "GPT-6.2 Sol",
      tarifa: { entrada: 2, cache: 0.1, saida: 10 },
      longa: { acimaDe: 272_000, tarifa: { entrada: 4, cache: 0.2, saida: 15 } },
    },
    {
      id: "gpt-6-luna",
      rotulo: "GPT-6 Luna",
      tarifa: { entrada: 0.1, cache: 0.01, saida: 0.5 },
      longa: { acimaDe: 272_000, tarifa: { entrada: 0.2, cache: 0.02, saida: 0.75 } },
    },
  ],
};

/** As funções dos planos de 26/12 (0197) e de 29/12/2026 (0199). */
export const FUNCOES_IA = [
  { id: "ler_orcamento", rotulo: "Ler orçamento do fornecedor" },
  { id: "comparar_orcamentos", rotulo: "Comparar os orçamentos item por item" },
  { id: "ler_rotulo", rotulo: "Ler o rótulo na chegada do material" },
  { id: "ler_nota_fiscal", rotulo: "Conferir a nota fiscal com o pedido" },
  { id: "cadastrar_insumo", rotulo: "Cadastrar insumo por foto ou descrição" },
  { id: "insumos_duplicados", rotulo: "Procurar insumos repetidos no cadastro" },
  { id: "textos_termo", rotulo: "Redigir textos do termo de referência" },
  { id: "pedido_texto_livre", rotulo: "Pedir em texto livre" },
  { id: "resumir_projeto", rotulo: "Resumir o projeto" },
  { id: "perguntas", rotulo: "Responder perguntas na busca do topo" },
  { id: "texto_proposta", rotulo: "Rascunhar a descrição da proposta" },
  { id: "prioridade_reposicao", rotulo: "Resumir o que pedir primeiro" },
] as const;
export type FuncaoIa = (typeof FUNCOES_IA)[number]["id"];

export function ehProvedor(valor: unknown): valor is Provedor {
  return PROVEDORES.some((item) => item === valor);
}

export function modeloDoProvedor(provedor: Provedor, id: unknown): Modelo | null {
  return MODELOS[provedor].find((modelo) => modelo.id === id) ?? null;
}

export function rotuloDaFuncao(id: string): string {
  if (id === "teste") return "Teste da chave";
  return FUNCOES_IA.find((funcao) => funcao.id === id)?.rotulo ?? id;
}

export type Tokens = { entrada: number; cache: number; saida: number; /** Páginas de PDF que o DeepSeek leu. */ paginas?: number };

/** O DeepSeek cobra a leitura de PDF por página, fora dos tokens (US$ 0,225 por mil). */
const DOLAR_POR_PAGINA = 0.225 / 1000;

/** Pico do DeepSeek: 01h–04h e 06h–10h UTC, de segunda a sexta (22h–1h e 3h–7h em Brasília). */
export function picoDeepSeek(quando: Date): boolean {
  const dia = quando.getUTCDay();
  if (dia === 0 || dia === 6) return false;
  const hora = quando.getUTCHours();
  return (hora >= 1 && hora < 4) || (hora >= 6 && hora < 10);
}

/**
 * Custo estimado da consulta em US$. `entrada` é o total enviado; `cache` é a
 * parte dele cobrada pela tarifa reduzida. Modelo fora da lista: custo zero.
 */
export function custoEmDolar(provedor: Provedor, modeloId: string, tokens: Tokens, quando: Date): number {
  const modelo = modeloDoProvedor(provedor, modeloId);
  if (!modelo) return 0;
  const leitura = provedor === "deepseek" ? (tokens.paginas ?? 0) * DOLAR_POR_PAGINA : 0;
  let tarifa = modelo.tarifa;
  if (modelo.pico && picoDeepSeek(quando)) tarifa = modelo.pico;
  if (modelo.longa && tokens.entrada > modelo.longa.acimaDe) tarifa = modelo.longa.tarifa;
  const cheia = Math.max(tokens.entrada - tokens.cache, 0);
  return leitura + (cheia * tarifa.entrada + tokens.cache * tarifa.cache + tokens.saida * tarifa.saida) / 1_000_000;
}

/** Início característico da chave: evita mandar a chave de um provedor para outro. */
export function donoDaChave(chave: string): Provedor | null {
  if (chave.startsWith("sk-ant-")) return "anthropic";
  if (/^sk-(proj|svcacct|admin)-/.test(chave)) return "openai";
  return null;
}

/** Confere o formato da chave colada. Devolve a mensagem do problema ou null. */
export function problemaDaChave(provedor: Provedor, chave: string): string | null {
  if (!chave) return "Cole a chave de API.";
  if (!/^[!-~]{20,400}$/.test(chave)) {
    return "A chave está incompleta ou tem espaços. Copie de novo no site do provedor.";
  }
  const dono = donoDaChave(chave);
  if (dono && dono !== provedor) {
    return `Esta chave é ${doProvedor(dono)}. Cole na linha certa.`;
  }
  return null;
}
