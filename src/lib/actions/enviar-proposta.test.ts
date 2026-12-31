import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/scanner/origem", () => ({ origemPublicaKontrol: async () => "https://kontrol.exemplo" }));
const conferir = vi.fn();
const enviar = vi.fn();
const conta = vi.fn();
vi.mock("@/lib/notifications/email-proposta", async (original) => ({
  ...(await original<typeof import("@/lib/notifications/email-proposta")>()),
  contaDaProposta: () => conta(),
  conferirContaDaProposta: (...a: unknown[]) => conferir(...a),
  enviarEmailDaProposta: (...a: unknown[]) => enviar(...a),
}));

import { getMockSupabaseStore, resetMockSupabaseStore } from "@/lib/testing/mock-supabase";
import { conferirEmailDasPropostas, enviarPropostaPorEmail } from "./enviar-proposta";

const formulario = (campos: Record<string, string> = {}) => {
  const dados = new FormData();
  const padrao = { versao_id: "900", para: "cliente@cliente.com", assunto: "Proposta 106/2026", corpo: "Olá.\r\n\r\n[link da proposta]" };
  for (const [campo, valor] of Object.entries({ ...padrao, ...campos })) dados.set(campo, valor);
  return dados;
};
const mandar = (campos?: Record<string, string>) => enviarPropostaPorEmail({ ok: false }, formulario(campos));
const versao = (extra: Record<string, unknown> = {}) => ({
  id: 900, demanda_id: 1, versao: 1, numero: "106/2026", status: "emitido", valido_ate: "2099-12-31", ...extra,
});

beforeEach(() => {
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
  resetMockSupabaseStore();
  const banco = getMockSupabaseStore();
  banco.orcamento_final_versoes = [versao()];
  banco.orcamento_projeto_links = [];
  conta.mockReset().mockReturnValue({ endereco: "propostas@empresa.com", senha: "x", host: "h", porta: 465 });
  conferir.mockReset().mockResolvedValue(undefined);
  enviar.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("enviar a proposta por e-mail", () => {
  it("cria o link, envia e passa a proposta para enviada", async () => {
    expect(await mandar()).toEqual({ ok: true, message: "Proposta 106/2026 enviada a cliente@cliente.com." });
    const envio = enviar.mock.calls[0][1];
    expect(envio).toMatchObject({ para: "cliente@cliente.com", mensagem: { corpo: "Olá.\n\n[link da proposta]" } });
    expect(envio.link).toMatch(/^https:\/\/kontrol\.exemplo\/aprovar\/.{20,}$/);
    const banco = getMockSupabaseStore();
    expect(banco.orcamento_final_versoes[0].status).toBe("enviado");
    expect(banco.orcamento_projeto_links).toHaveLength(1);
    expect(banco.orcamento_projeto_links[0].revogado).not.toBe(true);
  });

  it("se o e-mail não sai, o link é revogado e a situação não muda", async () => {
    enviar.mockRejectedValue(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
    expect(await mandar()).toEqual({ ok: false, message: "O endereço do cliente foi recusado. Confira o e-mail e tente de novo." });
    const banco = getMockSupabaseStore();
    expect(banco.orcamento_projeto_links[0].revogado).toBe(true);
    expect(banco.orcamento_final_versoes[0].status).toBe("emitido");
  });

  it("se o e-mail não sai e o link não é revogado, avisa que ele continua valendo", async () => {
    enviar.mockImplementation(async () => {
      // o banco não alcança o link na hora de revogar
      getMockSupabaseStore().orcamento_projeto_links = [];
      throw Object.assign(new Error("550 no such user"), { responseCode: 550 });
    });
    const estado = await mandar();
    expect(estado.ok).toBe(false);
    expect(estado.message).toMatch(/endereço do cliente foi recusado.*link criado continua valendo.*Revogue/);
  });

  // Rodada 2 da auditoria de 30/12: o retorno do cliente passou a ser registrado na própria proposta.
  it("o e-mail sai mas a situação não muda: a mensagem diz onde registrar, na própria proposta", async () => {
    enviar.mockImplementation(async () => {
      // o banco não alcança a versão na hora de trocar a situação
      getMockSupabaseStore().orcamento_final_versoes = [];
    });
    expect(await mandar()).toEqual({
      ok: true,
      message:
        "Proposta 106/2026 enviada a cliente@cliente.com. A situação não mudou sozinha: registre “Enviada ao cliente” em “Registrar retorno do cliente”, nesta página.",
    });
  });

  it("senha recusada não chega a criar link", async () => {
    conferir.mockRejectedValue(Object.assign(new Error("Invalid login"), { code: "EAUTH" }));
    expect((await mandar()).message).toContain("senha de app na Vercel");
    expect(getMockSupabaseStore().orcamento_projeto_links).toHaveLength(0);
    expect(enviar).not.toHaveBeenCalled();
  });

  it.each([
    ["sem conta ligada", () => conta.mockReturnValue(null), {}, /ainda não está ligado/],
    ["endereço inválido", () => {}, { para: "cliente" }, /um endereço só/],
    ["dois endereços", () => {}, { para: "a@b.com, c@d.com" }, /um endereço só/],
    ["sem mensagem", () => {}, { corpo: " " }, /Preencha o assunto e a mensagem/],
    ["proposta vencida", () => { getMockSupabaseStore().orcamento_final_versoes = [versao({ valido_ate: "2020-01-01" })]; }, {}, /vencida/],
    ["versão mais nova em vigor", () => { getMockSupabaseStore().orcamento_final_versoes = [versao(), versao({ id: 901, versao: 2, numero: "106/2026-v2" })]; }, {}, /106\/2026-v2/],
    ["proposta já aprovada", () => { getMockSupabaseStore().orcamento_final_versoes = [versao({ status: "aprovado" })]; }, {}, /ainda não aprovada/],
  ])("não envia: %s", async (_caso, preparar, campos, mensagem) => {
    preparar();
    const estado = await mandar(campos as Record<string, string>);
    expect(estado.ok).toBe(false);
    expect(estado.message).toMatch(mensagem);
    expect(enviar).not.toHaveBeenCalled();
  });
});

describe("conferir a conta que envia as propostas", () => {
  it("entra na conta e não manda nada", async () => {
    expect(await conferirEmailDasPropostas()).toEqual({
      ok: true,
      message: "Tudo certo: o Kontrol entrou na conta propostas@empresa.com. Nenhum e-mail foi enviado.",
    });
    expect(conferir).toHaveBeenCalledOnce();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("senha recusada: diz o que conferir, sem mostrar a senha", async () => {
    conta.mockReturnValue({ endereco: "propostas@empresa.com", senha: "segredo-de-teste", host: "h", porta: 465 });
    conferir.mockRejectedValue(Object.assign(new Error("Invalid login"), { code: "EAUTH" }));
    const estado = await conferirEmailDasPropostas();
    expect(estado.ok).toBe(false);
    expect(estado.message).toMatch(/recusou a senha.*senha de app na Vercel/);
    expect(JSON.stringify(estado)).not.toContain("segredo-de-teste");
  });

  it("sem conta ligada, avisa o que falta", async () => {
    conta.mockReturnValue(null);
    expect(await conferirEmailDasPropostas()).toEqual({
      ok: false,
      message: "O envio pelo Kontrol ainda não está ligado: falta a senha do e-mail na Vercel.",
    });
    expect(conferir).not.toHaveBeenCalled();
  });
});
