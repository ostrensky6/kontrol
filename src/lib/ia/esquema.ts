import { parseDataBr, parseNumeroBr } from "@/lib/cadastros/importacao";

/**
 * Formato das respostas da IA e leitura do que voltou. A Anthropic e a OpenAI
 * garantem o formato; o DeepSeek só garante que é JSON. Por isso nada do que
 * volta é usado sem passar pelas funções `...Lido` daqui.
 */
type No = { description?: string; [chave: string]: unknown };
export type EsquemaIa = { nome: string; schema: No };

/** Todo campo é obrigatório e aceita null: o motor diz "não achei" em vez de inventar. */
export const objeto = (campos: Record<string, No>, description?: string): No => ({
  type: "object",
  ...(description ? { description } : {}),
  properties: campos,
  required: Object.keys(campos),
  additionalProperties: false,
});
export const lista = (itens: No, description: string): No => ({ type: "array", description, items: itens });
export const texto = (description: string): No => ({ type: ["string", "null"], description });
export const numero = (description: string): No => ({ type: ["number", "null"], description });
export const opcao = (valores: readonly string[], description: string): No => ({ type: "string", enum: [...valores], description });

/** Modelo de JSON para o motor que não aceita o esquema (DeepSeek). */
export function molde(no: No): unknown {
  if (no.type === "object") {
    return Object.fromEntries(Object.entries(no.properties as Record<string, No>).map(([chave, filho]) => [chave, molde(filho)]));
  }
  if (no.type === "array") return [molde(no.items as No)];
  if (Array.isArray(no.enum)) return `um destes: ${no.enum.join(", ")} (${no.description})`;
  return `${(no.type as string[])[0] === "number" ? "número" : "texto"} ou null: ${no.description}`;
}

export function lerJson(resposta: string): Record<string, unknown> | null {
  try {
    const valor: unknown = JSON.parse(resposta.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
    return ehObjeto(valor) ? valor : null;
  } catch {
    return null;
  }
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export function objetoLido(valor: unknown): Record<string, unknown> {
  return ehObjeto(valor) ? valor : {};
}

export function listaLida(valor: unknown, maximo = 100): Record<string, unknown>[] {
  return Array.isArray(valor) ? valor.filter(ehObjeto).slice(0, maximo) : [];
}

/** Texto em uma linha, sem espaços sobrando. "null" e "não informado" contam como vazio. */
export function textoLido(valor: unknown, maximo = 300): string | null {
  if (typeof valor !== "string" && typeof valor !== "number") return null;
  const limpo = String(valor).replace(/\s+/g, " ").trim();
  if (!limpo || /^(null|n\/a|-+|não (informado|consta))$/i.test(limpo)) return null;
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1).trimEnd()}…` : limpo;
}

/** Texto com quebras de linha. Alguns motores devolvem uma lista: vira uma linha por item. */
export function textoLongoLido(valor: unknown, maximo = 4_000): string | null {
  const partes = Array.isArray(valor) ? valor : [valor];
  const linhas = partes.flatMap((parte) => (typeof parte === "string" ? parte.split(/\r?\n/) : []));
  const limpas = linhas.map((linha) => textoLido(linha, maximo)).filter((linha) => linha !== null);
  return limpas.join("\n").slice(0, maximo).trimEnd() || null;
}

export function textosLidos(valor: unknown, maximo = 300): string[] {
  return Array.isArray(valor) ? valor.map((item) => textoLido(item, maximo)).filter((item) => item !== null) : [];
}

/** Aceita número ou texto em português ("R$ 1.234,56"). */
export const numeroLido: (valor: unknown) => number | null = parseNumeroBr;

export function inteiroLido(valor: unknown): number | null {
  const lido = numeroLido(valor);
  return lido !== null && Number.isInteger(lido) ? lido : null;
}

/** Data que existe no calendário, em AAAA-MM-DD. Número solto não é data. */
export function dataLida(valor: unknown): string | null {
  const data = typeof valor === "string" ? parseDataBr(valor) : null;
  return data?.startsWith("20") ? data : null;
}

export function opcaoLida<T extends string>(valor: unknown, valores: readonly T[], padrao: T): T {
  return valores.find((item) => item === valor) ?? padrao;
}
