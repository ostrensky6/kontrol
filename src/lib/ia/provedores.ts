import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

import { paginasDoPdf, type ArquivoIa } from "./arquivo";
import type { Provedor, Tokens } from "./catalogo";
import { lerJson, molde, type EsquemaIa } from "./esquema";

/** Por que a consulta falhou. É o que vai para `ia_uso.erro`; o texto do provedor nunca é guardado. */
export type MotivoFalha = "sem_chave" | "chave" | "saldo" | "limite" | "modelo" | "recusa" | "tempo" | "fora" | "arquivo" | "resposta";

export const MENSAGEM_FALHA: Record<MotivoFalha, string> = {
  sem_chave: "Falta a chave de API deste motor.",
  chave: "O provedor não aceitou a chave. Confira se ela está ativa ou cole outra.",
  saldo: "A conta no provedor está sem saldo ou chegou ao limite de gasto dela.",
  limite: "O provedor pediu para esperar: muitas consultas seguidas. Tente de novo em um minuto.",
  modelo: "O provedor não reconheceu o modelo escolhido, ou a sua conta não tem acesso a ele.",
  recusa: "O provedor se recusou a responder a esta consulta.",
  tempo: "O provedor demorou demais para responder. Tente de novo.",
  fora: "O provedor está fora do ar ou sem conexão. Tente de novo mais tarde.",
  arquivo: "O provedor não conseguiu ler este arquivo. Ele pode ter senha ou estar danificado.",
  resposta: "O provedor respondeu de um jeito inesperado. Tente de novo.",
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
  /** PDF ou foto que vai junto com a mensagem. */
  arquivo?: ArquivoIa;
  /** Pede a resposta em campos. O `texto` que volta é sempre um objeto JSON válido. */
  esquema?: EsquemaIa;
  /** Prazo da consulta inteira, com envio do arquivo e nova tentativa. */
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

const base64 = (arquivo: ArquivoIa) => Buffer.from(arquivo.dados).toString("base64");
const emDataUrl = (arquivo: ArquivoIa) => `data:${arquivo.tipo};base64,${base64(arquivo)}`;

/** Códigos de 429 que são falta de crédito ou teto de gasto, não excesso de consultas. */
const SEM_CREDITO = /insufficient_quota|credit_balance|spend_limit|usage_limit|billing/i;

function traduzirErro(erro: unknown): FalhaIa {
  if (erro instanceof FalhaIa) return erro;
  if (
    erro instanceof OpenAI.APIConnectionTimeoutError ||
    erro instanceof Anthropic.APIConnectionTimeoutError ||
    erro instanceof OpenAI.APIUserAbortError ||
    erro instanceof Anthropic.APIUserAbortError
  ) {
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

type ParteOpenAI = OpenAI.Chat.Completions.ChatCompletionContentPart;

function mensagemOpenAI(p: Pergunta, parteDoPdf?: ParteOpenAI): string | ParteOpenAI[] {
  if (!p.arquivo) return p.mensagem;
  const arquivo: ParteOpenAI =
    p.arquivo.tipo === "application/pdf"
      ? parteDoPdf ?? { type: "file", file: { filename: p.arquivo.nome, file_data: emDataUrl(p.arquivo) } }
      : { type: "image_url", image_url: { url: emDataUrl(p.arquivo), detail: "high" } };
  return [arquivo, { type: "text", text: p.mensagem }];
}

async function perguntarOpenAI(p: Pergunta, signal: AbortSignal): Promise<Resposta> {
  const resposta = await clienteOpenAI("openai", p.chave, PRAZO_MS).chat.completions.create(
    {
      model: p.modelo,
      messages: [
        { role: "system", content: p.instrucoes },
        { role: "user", content: mensagemOpenAI(p) },
      ],
      reasoning_effort: "low",
      max_completion_tokens: p.maxTokens,
      ...(p.esquema
        ? { response_format: { type: "json_schema" as const, json_schema: { name: p.esquema.nome, schema: p.esquema.schema, strict: true } } }
        : {}),
    },
    { signal },
  );
  return lerRespostaOpenAI(resposta);
}

/**
 * O DeepSeek só lê PDF que foi enviado e guardado lá. O arquivo é apagado logo
 * depois da leitura e, se o app cair no meio, vence sozinho em uma hora.
 */
async function perguntarDeepSeek(p: Pergunta, signal: AbortSignal): Promise<Resposta> {
  const cliente = clienteOpenAI("deepseek", p.chave, PRAZO_MS);
  let guardado: string | null = null;
  let paginas: number | undefined;
  try {
    if (p.arquivo?.tipo === "application/pdf") {
      const envio = {
        // a finalidade vai antes do arquivo: o DeepSeek exige essa ordem
        purpose: "rich_layout_recognition",
        expires_after: { anchor: "created_at", seconds: 3600 },
        // nome neutro: o do arquivo pode dizer mais do que o necessário
        file: new File([p.arquivo.dados], "documento.pdf", { type: "application/pdf" }),
      } as unknown as OpenAI.Files.FileCreateParams;
      guardado = (await cliente.files.create(envio, { signal, maxRetries: 0 })).id;
      paginas = paginasDoPdf(p.arquivo.dados);
    }
    const parteDoPdf = guardado ? ({ type: "file", file_id: guardado } as unknown as ParteOpenAI) : undefined;
    const instrucoes = p.esquema
      ? `${p.instrucoes}\n\nResponda só com um objeto json neste modelo, com todas as chaves:\n${JSON.stringify(molde(p.esquema.schema))}`
      : p.instrucoes;
    const resposta = await cliente.chat.completions.create(
      {
        model: p.modelo,
        messages: [
          { role: "system", content: instrucoes },
          { role: "user", content: mensagemOpenAI(p, parteDoPdf) },
        ],
        // "none" desliga o raciocínio, que é cobrado como saída
        reasoning_effort: "none",
        max_tokens: p.maxTokens,
        ...(p.esquema ? { response_format: { type: "json_object" as const } } : {}),
      },
      { signal },
    );
    return lerRespostaOpenAI(resposta, paginas);
  } catch (erro) {
    const falha = traduzirErro(erro);
    throw paginas && !falha.tokens.paginas ? new FalhaIa(falha.motivo, { ...falha.tokens, paginas }, falha.status) : falha;
  } finally {
    if (guardado) await cliente.files.delete(guardado, { timeout: 4_000, maxRetries: 1 }).catch(() => undefined);
  }
}

function lerRespostaOpenAI(resposta: OpenAI.Chat.Completions.ChatCompletion, paginas?: number): Resposta {
  const uso = resposta.usage;
  const tokens: Tokens = {
    entrada: uso?.prompt_tokens ?? 0,
    cache: uso?.prompt_tokens_details?.cached_tokens ?? 0,
    saida: uso?.completion_tokens ?? 0,
    ...(paginas ? { paginas } : {}),
  };
  const escolha = resposta.choices?.[0];
  if (!escolha) throw new FalhaIa("resposta", tokens);
  if (escolha.message.refusal || escolha.finish_reason === "content_filter") throw new FalhaIa("recusa", tokens);
  return { texto: escolha.message.content ?? "", tokens };
}

function mensagemAnthropic(p: Pergunta): string | Anthropic.Beta.BetaContentBlockParam[] {
  if (!p.arquivo) return p.mensagem;
  const data = base64(p.arquivo);
  const arquivo: Anthropic.Beta.BetaContentBlockParam =
    p.arquivo.tipo === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: p.arquivo.tipo, data } }
      : { type: "image", source: { type: "base64", media_type: p.arquivo.tipo, data } };
  return [arquivo, { type: "text", text: p.mensagem }];
}

async function perguntarAnthropic(p: Pergunta, signal: AbortSignal): Promise<Resposta> {
  // Chave e endereço explícitos: nenhuma credencial ou endereço do ambiente entra aqui.
  const cliente = new Anthropic({ apiKey: p.chave, baseURL: "https://api.anthropic.com", timeout: PRAZO_MS, maxRetries: 1 });
  const resposta = await cliente.beta.messages.create(
    {
      model: p.modelo,
      max_tokens: p.maxTokens,
      output_config: { effort: "low", ...(p.esquema ? { format: { type: "json_schema" as const, schema: p.esquema.schema } } : {}) },
      system: p.instrucoes,
      messages: [{ role: "user", content: mensagemAnthropic(p) }],
      // Reagente de laboratório pode acionar o filtro de segurança à toa: nesse
      // caso a própria Anthropic refaz a consulta em outro modelo dela.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    },
    { signal },
  );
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

/** As páginas que consultam a IA têm 60 s no servidor; sobra tempo para apagar o arquivo e responder. */
const PRAZO_MS = 50_000;

const CONSULTA = { deepseek: perguntarDeepSeek, openai: perguntarOpenAI, anthropic: perguntarAnthropic };

/** Uma pergunta ao motor. Falha sempre como `FalhaIa`, sem o texto do provedor. */
export async function perguntar(p: Pergunta): Promise<Resposta> {
  if (simulado()) {
    const { respostaSimulada } = await import("@/lib/testing/ia-simulada");
    return { texto: respostaSimulada(p.esquema?.nome, p.arquivo?.nome, p.mensagem), tokens: { entrada: 30, cache: 0, saida: 2 } };
  }
  try {
    const resposta = await CONSULTA[p.provedor](p, AbortSignal.timeout(p.timeoutMs ?? PRAZO_MS));
    // resposta cortada no limite de tamanho também cai aqui
    if (p.esquema && !lerJson(resposta.texto)) throw new FalhaIa("resposta", resposta.tokens);
    return resposta;
  } catch (erro) {
    const falha = traduzirErro(erro);
    // com arquivo, 400 e 413 são arquivo com senha, danificado ou grande demais
    if (p.arquivo && (falha.status === 400 || falha.status === 413)) throw new FalhaIa("arquivo", falha.tokens, falha.status);
    throw falha;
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
