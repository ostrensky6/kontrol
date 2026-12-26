import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
let papelNoCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (papelNoCookie ? { value: papelNoCookie } : undefined) }),
}));
const perguntar = vi.fn();
const registrarErro = vi.fn();
vi.mock("@/lib/monitoramento/erros", () => ({ registrarErro: (...a: unknown[]) => registrarErro(...a) }));
vi.mock("./provedores", async (original) => ({ ...(await original<typeof import("./provedores")>()), perguntar: (...a: unknown[]) => perguntar(...a) }));

import { apagarChaveIa, salvarChaveIa, salvarConfiguracaoIa, testarMotorIa } from "@/lib/actions/configuracoes-ia";
import { ESTADO_INICIAL } from "@/lib/erros";
import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { FUNCOES_IA } from "./catalogo";
import { FalhaIa } from "./provedores";
import { consultarIa, consultarIaEmCampos, funcaoIaDisponivel } from "./servidor";

const CHAVE = "sk-inventada-para-teste-0000AB12";
const PERGUNTA = { instrucoes: "Resuma.", mensagem: "texto do orçamento", maxTokens: 100 };

function dados(campos: Record<string, string>) {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}
const configuracao = (campos: Record<string, string> = {}) =>
  dados({
    provedor: "deepseek",
    cotacao: "5,70",
    "modelo:deepseek": "deepseek-flash",
    "modelo:anthropic": "claude-opus-5-6",
    "modelo:openai": "gpt-6.2-sol",
    ...Object.fromEntries(FUNCOES_IA.map((f) => [`funcao:${f.id}`, "1"])),
    ...campos,
  });
const guardarChave = (provedor = "deepseek") => salvarChaveIa(ESTADO_INICIAL, dados({ provedor, chave: ` ${CHAVE} ` }));

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  papelNoCookie = undefined;
  resetMockSupabaseStore();
  perguntar.mockReset().mockResolvedValue({ texto: "ok", tokens: { entrada: 1000, cache: 0, saida: 100 } });
});
afterEach(() => vi.unstubAllEnvs());

describe("Configurações da IA", () => {
  it("só o administrador muda", async () => {
    papelNoCookie = "supervisor";
    getMockSupabaseStore().perfis[0].papel = "supervisor";
    for (const resposta of [
      await guardarChave(),
      await apagarChaveIa(dados({ provedor: "deepseek" })),
      await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao()),
      await testarMotorIa("deepseek", "deepseek-flash"),
    ]) {
      expect(resposta).toMatchObject({ ok: false, message: expect.stringMatching(/Só o administrador/) });
    }
    expect(perguntar).not.toHaveBeenCalled();
  });

  it("guarda a chave sem devolvê-la: a tela só recebe o final", async () => {
    const resposta = await guardarChave();
    expect(resposta).toEqual({ ok: true, message: "Chave do DeepSeek guardada." });
    const { ia_provedores } = getMockSupabaseStore();
    expect(ia_provedores[0].chave_final).toBe("AB12");
    expect(JSON.stringify(ia_provedores)).not.toContain(CHAVE);
  });

  it("não liga sem a chave do motor escolhido nem do motor próprio de uma função ligada", async () => {
    expect(await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao({ ligada: "1" }))).toMatchObject({
      ok: false, message: "Cole a chave do DeepSeek antes de ligar.",
    });
    await guardarChave();
    expect(await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao({ ligada: "1", "motor:ler_orcamento": "openai" }))).toMatchObject({
      ok: false, message: "Falta a chave da OpenAI, usada em “Ler orçamento do fornecedor”.",
    });
    expect(await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao({ ligada: "1" }))).toMatchObject({ ok: true });
    expect(getMockSupabaseStore().ia_configuracao[0]).toMatchObject({ ligada: true, provedor: "deepseek", cotacao_dolar: 5.7 });
  });

  it.each([
    [{ provedor: "outro" }, /Escolha o motor/],
    [{ cotacao: "zero" }, /dólar/],
    [{ cotacao: "0" }, /dólar/],
    [{ "modelo:openai": "deepseek-flash" }, /modelo da OpenAI/],
    [{ "motor:ler_orcamento": "outro" }, /Ler orçamento/],
  ])("recusa configuração inválida: %o", async (campos, mensagem) => {
    expect(await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao(campos))).toMatchObject({
      ok: false, message: expect.stringMatching(mensagem),
    });
  });

  it("Testar usa a chave guardada e registra o uso com o gasto em reais", async () => {
    expect(await testarMotorIa("deepseek", "deepseek-flash")).toMatchObject({ ok: false, message: expect.stringMatching(/Falta a chave/) });
    await guardarChave();
    expect(await testarMotorIa("deepseek", "deepseek-flash")).toMatchObject({ ok: true });
    expect(perguntar).toHaveBeenCalledWith(expect.objectContaining({ provedor: "deepseek", chave: CHAVE }));
    expect(getMockSupabaseStore().ia_uso).toEqual([
      expect.objectContaining({ funcao: "teste", provedor: "deepseek", ok: true, erro: null, tokens_entrada: 1000, usuario_id: "user-e2e", cotacao_dolar: 5.65 }),
    ]);
  });
});

describe("consultarIa", () => {
  async function ligar(campos: Record<string, string> = {}) {
    await guardarChave();
    await guardarChave("openai");
    expect(await salvarConfiguracaoIa(ESTADO_INICIAL, configuracao({ ligada: "1", ...campos }))).toMatchObject({ ok: true });
  }

  it("sem o privilégio não consulta; com ele, sim", async () => {
    await ligar();
    papelNoCookie = "coordenador";
    expect(await consultarIa("ler_orcamento", PERGUNTA)).toMatchObject({ ok: false, message: expect.stringMatching(/Usar inteligência artificial/) });
    expect(perguntar).not.toHaveBeenCalled();
    const categoria = getMockSupabaseStore().permissoes_categorias.find((linha) => linha.papel === "coordenador")!;
    categoria.permissoes = { ...(categoria.permissoes as object), "ia.usar": true };
    expect(await consultarIa("ler_orcamento", PERGUNTA)).toEqual({ ok: true, texto: "ok" });
  });

  it("respeita a chave geral, a da função e o motor próprio", async () => {
    expect(await consultarIa("ler_orcamento", PERGUNTA)).toMatchObject({ ok: false, message: expect.stringMatching(/desligada/) });
    await ligar({ "funcao:resumir_projeto": "", "motor:ler_orcamento": "openai" });
    expect(await consultarIa("resumir_projeto", PERGUNTA)).toMatchObject({ ok: false, message: expect.stringMatching(/“Resumir o projeto” está desligada/) });
    expect(perguntar).not.toHaveBeenCalled();
    await consultarIa("ler_orcamento", PERGUNTA);
    expect(perguntar).toHaveBeenLastCalledWith(expect.objectContaining({ provedor: "openai", modelo: "gpt-6.2-sol" }));
    await consultarIa("textos_termo", PERGUNTA);
    expect(perguntar).toHaveBeenLastCalledWith(expect.objectContaining({ provedor: "deepseek", modelo: "deepseek-flash" }));
  });

  it("falha do provedor vira mensagem, é registrada e o conteúdo não fica guardado", async () => {
    await ligar();
    perguntar.mockRejectedValueOnce(new FalhaIa("saldo"));
    expect(await consultarIa("ler_orcamento", PERGUNTA)).toMatchObject({ ok: false, message: expect.stringMatching(/^DeepSeek: .*sem saldo/) });
    const { ia_uso } = getMockSupabaseStore();
    expect(ia_uso).toEqual([expect.objectContaining({ ok: false, erro: "saldo", funcao: "ler_orcamento" })]);
    expect(JSON.stringify(ia_uso)).not.toContain("texto do orçamento");
  });

  it("o botão da tela só aparece com privilégio, IA e função ligadas e chave guardada", async () => {
    expect(await funcaoIaDisponivel("ler_orcamento")).toBe(false);
    await ligar({ "funcao:resumir_projeto": "" });
    expect(await funcaoIaDisponivel("ler_orcamento")).toBe(true);
    expect(await funcaoIaDisponivel("resumir_projeto")).toBe(false);
    getMockSupabaseStore().ia_provedores.find((linha) => linha.provedor === "deepseek")!.chave_final = null;
    expect(await funcaoIaDisponivel("ler_orcamento")).toBe(false);
    papelNoCookie = "coordenador";
    expect(await funcaoIaDisponivel("ler_orcamento")).toBe(false);
  });

  it("modelo só de texto não recebe arquivo", async () => {
    await ligar({ "modelo:deepseek": "deepseek-v4-pro" });
    const arquivo = { nome: "a.pdf", tipo: "application/pdf" as const, dados: new Uint8Array(1) };
    expect(await consultarIa("ler_orcamento", { ...PERGUNTA, arquivo })).toMatchObject({ ok: false, message: expect.stringMatching(/deepseek-v4-pro não lê arquivos/) });
    expect(perguntar).not.toHaveBeenCalled();
  });

  it("resposta em campos; fora do formato, registra só o código do erro", async () => {
    await ligar();
    const esquema = { nome: "teste", schema: {} };
    perguntar.mockResolvedValueOnce({ texto: '{"valor":10}', tokens: { entrada: 1, cache: 0, saida: 1 } });
    expect(await consultarIaEmCampos("ler_orcamento", { ...PERGUNTA, esquema })).toEqual({ ok: true, dados: { valor: 10 } });
    perguntar.mockRejectedValueOnce(new FalhaIa("arquivo", undefined, 400));
    expect(await consultarIaEmCampos("ler_orcamento", { ...PERGUNTA, esquema })).toMatchObject({ ok: false, message: expect.stringMatching(/não conseguiu ler este arquivo/) });
    expect(registrarErro).toHaveBeenLastCalledWith({ origem: "servidor", mensagem: "IA (ler_orcamento, deepseek-flash): arquivo, HTTP 400" });
  });
});
