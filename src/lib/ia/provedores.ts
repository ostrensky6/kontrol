import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import type { Provedor, Tokens } from "./catalogo";

/** Por que a consulta falhou. É o que vai para `ia_uso.erro`; o texto do provedor nunca é guardado. */
export type MotivoFalha = "sem_chave" | "chave" | "saldo" | "limite" | "modelo" | "recusa" | "tempo" | "fora" | "resposta";

export const MENSAGEM_FALHA: Record<MotivoFalha, string> = {
  sem_chave: "Falta a chave de API deste motor.",
  chave: "O provedor não aceitou a chave. Confira se ela está ativa ou cole outra.",
  saldo: "A conta no provedor está sem saldo ou chegou ao limite de gasto dela.",
  limite: "O provedor pediu para esperar: muitas consultas seguidas. Tente de novo em um minuto.",
  modelo: "O provedor não reconheceu o modelo escolhido, ou a sua conta não tem acesso a ele.",
  recusa: "O provedor se recusou a responder a esta consulta.",
  tempo: "O provedor demorou demais para responder. Tente de novo.",
  fora: "O provedor está fora do ar ou sem conexão. Tente de novo mais tarde.",
  resposta: "O provedor respondeu de um jeito inesperado.",
};

const SEM_TOKENS: Tokens = { entrada: 0, cache: 0, saida: 0 };

export class FalhaIa extends Error {
  constructor(
    readonly motivo: MotivoFalha,
    /** Consulta recusada também é cobrada. */
    readonly tokens: Tokens = SEM_TOKENS,
    readonly status?: number,
  ) {
    super(MENSAGEM_FALHA[motivo]);
    this.name = "FalhaIa";
  }
}

export type Pergunta = {
  provedor: Provedor;
  modelo: string;
  chave: string;
  instrucoes: string;
  mensagem: string;
  maxTokens: number;
  timeoutMs?: number;
};

export type Resposta = { texto: string; tokens: Tokens };

const BASE_OPENAI: Record<"deepseek" | "openai", string> = {
  deepseek: "https://api.deepseek.com",
  openai: "https://api.openai.com/v1",
};

function clienteOpenAI(provedor: "deepseek" | "openai", chave: string, timeout: number) {
  return new OpenAI({ apiKey: chave, baseURL: BASE_OPENAI[provedor], timeout, maxRetries: 1 });
}

/** Códigos de 429 que são falta de crédito ou teto de gasto, não excesso de consultas. */
const SEM_CREDITO = /insufficient_quota|credit_balance|spend_limit|usage_limit|billing/i;

function traduzirErro(erro: unknown): FalhaIa {
  if (erro instanceof FalhaIa) return erro;
  if (erro instanceof OpenAI.APIConnectionTimeoutError || erro instanceof Anthropic.APIConnectionTimeoutError) {
    return new FalhaIa("tempo");
  }
  if (erro instanceof OpenAI.APIError || erro instanceof Anthropic.APIError) {
    const status = typeof erro.status === "number" ? erro.status : undefined;
    const codigo = [(erro as { code?: unknown }).code, (erro as { type?: unknown }).type].filter(Boolean).join(" ");
    const motivo = motivoDoStatus(status, codigo);
    return new FalhaIa(motivo, SEM_TOKENS, status);
  }
  return new FalhaIa("resposta");
}

function motivoDoStatus(status: number | undefined, codigo: string): MotivoFalha {
  if (status === undefined) return "fora";
  if (status === 402 || SEM_CREDITO.test(codigo)) return "saldo";
  if (status === 401 || status === 403) return "chave";
  if (status === 404) return "modelo";
  if (status === 429) return "limite";
  if (status === 408 || status === 504) return "tempo";
  if (status >= 500) return "fora";
  return "resposta";
}

async function perguntarOpenAI(provedor: "deepseek" | "openai", p: Pergunta, timeout: number): Promise<Resposta> {
  const resposta = await clienteOpenAI(provedor, p.chave, timeout).chat.completions.create({
    model: p.modelo,
    messages: [
      { role: "system", content: p.instrucoes },
      { role: "user", content: p.mensagem },
    ],
    // DeepSeek: "none" desliga o raciocínio, que é cobrado como saída.
    ...(provedor === "deepseek"
      ? { reasoning_effort: "none" as const, max_tokens: p.maxTokens }
      : { reasoning_effort: "low" as const, max_completion_tokens: p.maxTokens }),
  });
  const uso = resposta.usage;
  const tokens: Tokens = {
    entrada: uso?.prompt_tokens ?? 0,
    cache: uso?.prompt_tokens_details?.cached_tokens ?? 0,
    saida: uso?.completion_tokens ?? 0,
  };
  const escolha = resposta.choices?.[0];
  if (!escolha) throw new FalhaIa("resposta", tokens);
  if (escolha.message.refusal || escolha.finish_reason === "content_filter") throw new FalhaIa("recusa", tokens);
  return { texto: escolha.message.content ?? "", tokens };
}

async function perguntarAnthropic(p: Pergunta, timeout: number): Promise<Resposta> {
  // Chave e endereço explícitos: nenhuma credencial ou endereço do ambiente entra aqui.
  const cliente = new Anthropic({ apiKey: p.chave, baseURL: "https://api.anthropic.com", timeout, maxRetries: 1 });
  const resposta = await cliente.beta.messages.create({
    model: p.modelo,
    max_tokens: p.maxTokens,
    output_config: { effort: "low" },
    system: p.instrucoes,
    messages: [{ role: "user", content: p.mensagem }],
    // Reagente de laboratório pode acionar o filtro de segurança à toa: nesse
    // caso a própria Anthropic refaz a consulta em outro modelo dela.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  const uso = resposta.usage;
  const lidos = uso.cache_read_input_tokens ?? 0;
  const tokens: Tokens = {
    entrada: uso.input_tokens + lidos + (uso.cache_creation_input_tokens ?? 0),
    cache: lidos,
    saida: uso.output_tokens,
  };
  if (resposta.stop_reason === "refusal") throw new FalhaIa("recusa", tokens);
  const texto = resposta.content.map((bloco) => (bloco.type === "text" ? bloco.text : "")).join("");
  return { texto, tokens };
}

/** Nos testes de tela nada sai do computador: a resposta é fixa. */
function simulado() {
  return process.env.PLAYWRIGHT_MOCK_SUPABASE === "1";
}

/** Uma pergunta de texto ao motor. Falha sempre como `FalhaIa`, sem o texto do provedor. */
export async function perguntar(p: Pergunta): Promise<Resposta> {
  if (simulado()) return { texto: "ok", tokens: { entrada: 30, cache: 0, saida: 2 } };
  const timeout = p.timeoutMs ?? 60_000;
  try {
    return p.provedor === "anthropic" ? await perguntarAnthropic(p, timeout) : await perguntarOpenAI(p.provedor, p, timeout);
  } catch (erro) {
    throw traduzirErro(erro);
  }
}

export type SaldoDeepSeek = { disponivel: boolean; valores: { moeda: string; total: number }[] };

/** Saldo pré-pago da conta no DeepSeek (GET /user/balance). */
export async function saldoDeepSeek(chave: string): Promise<SaldoDeepSeek> {
  if (simulado()) return { disponivel: true, valores: [{ moeda: "USD", total: 4.2 }] };
  try {
    const bruto = (await clienteOpenAI("deepseek", chave, 6_000).get("/user/balance")) as {
      is_available?: unknown;
      balance_infos?: { currency?: unknown; total_balance?: unknown }[];
    };
    const valores = (bruto?.balance_infos ?? []).map((item) => ({
      moeda: String(item.currency ?? ""),
      total: Number(item.total_balance),
    }));
    if (typeof bruto?.is_available !== "boolean" || valores.some((v) => !/^[A-Z]{3}$/.test(v.moeda) || !Number.isFinite(v.total))) {
      throw new FalhaIa("resposta");
    }
    return { disponivel: bruto.is_available, valores };
  } catch (erro) {
    throw traduzirErro(erro);
  }
}
