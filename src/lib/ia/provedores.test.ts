import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { FalhaIa, perguntar, saldoDeepSeek } from "./provedores";

const CHAVE = "chave-inventada-de-teste-0001";
const BASE = { chave: CHAVE, instrucoes: "Responda ok.", mensagem: "oi", maxTokens: 50 };
const fetchFalso = vi.fn<typeof fetch>();

/** O que foi enviado na última chamada: endereço, cabeçalhos e corpo. */
function enviado() {
  const [url, opcoes] = fetchFalso.mock.calls.at(-1)!;
  return { url: String(url), cabecalhos: new Headers(opcoes?.headers), corpo: opcoes?.body ? JSON.parse(String(opcoes.body)) : null };
}
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", "x-should-retry": "false" } });
const conversa = (extra: object = {}) =>
  json({
    id: "1",
    object: "chat.completion",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "ok" } }],
    usage: { prompt_tokens: 100, completion_tokens: 3, total_tokens: 103, prompt_tokens_details: { cached_tokens: 40 } },
    ...extra,
  });

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "");
  vi.stubGlobal("fetch", fetchFalso);
});
afterEach(() => {
  fetchFalso.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function falhaDe(promessa: Promise<unknown>): Promise<FalhaIa> {
  const erro = await promessa.then(() => null, (e) => e);
  expect(erro).toBeInstanceOf(FalhaIa);
  return erro;
}

describe("perguntar", () => {
  it("DeepSeek: endereço próprio, sem raciocínio, com a chave só no cabeçalho", async () => {
    fetchFalso.mockResolvedValueOnce(conversa());
    const resposta = await perguntar({ ...BASE, provedor: "deepseek", modelo: "deepseek-flash" });
    expect(resposta).toEqual({ texto: "ok", tokens: { entrada: 100, cache: 40, saida: 3 } });
    const { url, cabecalhos, corpo } = enviado();
    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(cabecalhos.get("authorization")).toBe(`Bearer ${CHAVE}`);
    expect(corpo).toMatchObject({ model: "deepseek-flash", reasoning_effort: "none", max_tokens: 50 });
    expect(JSON.stringify(corpo)).not.toContain(CHAVE);
  });

  it("OpenAI: endereço e limite de saída próprios", async () => {
    fetchFalso.mockResolvedValueOnce(conversa());
    await perguntar({ ...BASE, provedor: "openai", modelo: "gpt-6.2-sol" });
    const { url, corpo } = enviado();
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(corpo).toMatchObject({ reasoning_effort: "low", max_completion_tokens: 50 });
    expect(corpo).not.toHaveProperty("max_tokens");
  });

  it("Anthropic: soma o cache à entrada e usa só a chave de Configurações", async () => {
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "credencial-do-ambiente");
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://outro.example.com");
    fetchFalso.mockResolvedValueOnce(
      json({
        id: "1", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: "end_turn",
        content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "ok" }],
        usage: { input_tokens: 10, cache_read_input_tokens: 5, cache_creation_input_tokens: 2, output_tokens: 4 },
      }),
    );
    const resposta = await perguntar({ ...BASE, provedor: "anthropic", modelo: "claude-opus-5-6" });
    expect(resposta).toEqual({ texto: "ok", tokens: { entrada: 17, cache: 5, saida: 4 } });
    const { url, cabecalhos } = enviado();
    expect(url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    expect(cabecalhos.get("authorization")).toBe(`Bearer ${CHAVE}`);
  });

  it("recusa do provedor é falha, com os tokens cobrados", async () => {
    fetchFalso.mockResolvedValueOnce(
      json({
        id: "1", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: "refusal", content: [],
        usage: { input_tokens: 10, output_tokens: 1 },
      }),
    );
    const falha = await falhaDe(perguntar({ ...BASE, provedor: "anthropic", modelo: "claude-opus-5-6" }));
    expect(falha.motivo).toBe("recusa");
    expect(falha.tokens).toEqual({ entrada: 10, cache: 0, saida: 1 });
  });

  it.each([
    [401, { error: { message: `Incorrect API key provided: ${CHAVE}` } }, "chave"],
    [402, { error: { message: "Insufficient Balance" } }, "saldo"],
    [429, { error: { message: "x", type: "insufficient_quota", code: "credit_balance_exhausted" } }, "saldo"],
    [429, { error: { message: "x", type: "rate_limit_error", code: "slow_down" } }, "limite"],
    [404, { error: { message: "x", code: "model_not_found" } }, "modelo"],
    [400, { error: { message: "x" } }, "resposta"],
    [503, { error: { message: "x" } }, "fora"],
  ])("HTTP %i vira mensagem em português, sem o texto do provedor nem a chave", async (status, corpo, motivo) => {
    fetchFalso.mockResolvedValue(json(corpo, status));
    const falha = await falhaDe(perguntar({ ...BASE, provedor: "deepseek", modelo: "deepseek-flash" }));
    expect(falha.motivo).toBe(motivo);
    expect(`${falha.message} ${falha.stack}`).not.toContain(CHAVE);
  });

  it("sem conexão", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fetch failed"));
    expect((await falhaDe(perguntar({ ...BASE, provedor: "deepseek", modelo: "deepseek-flash" }))).motivo).toBe("fora");
  });

  it("nos testes de tela nada sai do computador", async () => {
    vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
    expect((await perguntar({ ...BASE, provedor: "openai", modelo: "gpt-6.2-sol" })).texto).toBe("ok");
    await saldoDeepSeek(CHAVE);
    expect(fetchFalso).not.toHaveBeenCalled();
  });
});

describe("saldoDeepSeek", () => {
  it("lê os valores, que chegam como texto", async () => {
    fetchFalso.mockResolvedValueOnce(
      json({ is_available: true, balance_infos: [{ currency: "USD", total_balance: "4.20", granted_balance: "0", topped_up_balance: "4.20" }] }),
    );
    expect(await saldoDeepSeek(CHAVE)).toEqual({ disponivel: true, valores: [{ moeda: "USD", total: 4.2 }] });
    expect(enviado().url).toBe("https://api.deepseek.com/user/balance");
  });

  it("resposta fora do formato não vira saldo zero", async () => {
    fetchFalso.mockResolvedValueOnce(json({ balance_infos: [{ currency: "USD" }] }));
    expect((await falhaDe(saldoDeepSeek(CHAVE))).motivo).toBe("resposta");
  });
});
