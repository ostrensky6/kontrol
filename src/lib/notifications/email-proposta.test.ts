import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.fn();
const verify = vi.fn();
const createTransport = vi.fn((..._args: unknown[]) => ({ sendMail, verify }));
vi.mock("nodemailer", () => ({ default: { createTransport: (...args: unknown[]) => createTransport(...args) } }));

import { conferirContaDaProposta, contaDaProposta, enviarEmailDaProposta, htmlDaMensagem, motivoDaFalha } from "./email-proposta";

const env = (valores: Record<string, string>) => valores as unknown as NodeJS.ProcessEnv;
const conta = contaDaProposta(env({ PROPOSTA_SMTP_USER: " propostas@empresa.com ", PROPOSTA_SMTP_PASS: "abcd efgh ijkl mnop" }))!;

beforeEach(() => {
  // a CI liga o modo de teste para tudo; aqui o envio de verdade é o que se confere
  vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "");
  for (const mock of [sendMail, verify, createTransport]) mock.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("conta que envia a proposta", () => {
  it("lê o endereço e a senha de app, com os espaços que o Google mostra", () => {
    expect(conta).toEqual({ endereco: "propostas@empresa.com", senha: "abcdefghijklmnop", host: "smtp.gmail.com", porta: 465 });
  });
  it("muda de provedor só com as variáveis", () => {
    const outra = contaDaProposta(env({ PROPOSTA_SMTP_USER: "a@b.com", PROPOSTA_SMTP_PASS: "x", PROPOSTA_SMTP_HOST: "smtp.b.com", PROPOSTA_SMTP_PORT: "587" }));
    expect(outra).toMatchObject({ host: "smtp.b.com", porta: 587 });
  });
  it("sem endereço ou senha não há conta, e a dos avisos de compras não serve no lugar", () => {
    expect(contaDaProposta(env({ PROPOSTA_SMTP_USER: "a@b.com" }))).toBeNull();
    expect(contaDaProposta(env({ PROPOSTA_SMTP_PASS: "x" }))).toBeNull();
    expect(contaDaProposta(env({ SMTP_USER: "compras@b.com", SMTP_PASS: "x" }))).toBeNull();
  });
});

describe("envio", () => {
  it("manda o texto que a pessoa conferiu, com o endereço no lugar da marca", async () => {
    await conferirContaDaProposta(conta);
    expect(verify).toHaveBeenCalledOnce();
    await enviarEmailDaProposta(conta, {
      para: "cliente@cliente.com",
      empresa: "Empresa Emissora",
      mensagem: { assunto: "Proposta 106/2026", corpo: "Olá.\n\nLeia aqui:\n\n[link da proposta]\n\nAté breve." },
      link: "https://kontrol.exemplo/aprovar/abc",
    });
    expect(createTransport).toHaveBeenLastCalledWith(
      expect.objectContaining({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: "propostas@empresa.com", pass: "abcdefghijklmnop" } }),
    );
    const envio = sendMail.mock.calls[0][0];
    expect(envio).toMatchObject({ from: { name: "Empresa Emissora", address: "propostas@empresa.com" }, to: "cliente@cliente.com", subject: "Proposta 106/2026" });
    expect(envio.text).toContain("https://kontrol.exemplo/aprovar/abc");
    expect(envio.text).not.toContain("[link da proposta]");
    expect(envio.html).toContain('href="https://kontrol.exemplo/aprovar/abc"');
  });
  it("no modo de teste nada sai para o cliente", async () => {
    vi.stubEnv("PLAYWRIGHT_MOCK_SUPABASE", "1");
    await conferirContaDaProposta(conta);
    await enviarEmailDaProposta(conta, { para: "cliente@cliente.com", empresa: "E", mensagem: { assunto: "a", corpo: "b" }, link: "https://x" });
    expect(createTransport).not.toHaveBeenCalled();
  });
  it("texto digitado não vira código no e-mail", () => {
    expect(htmlDaMensagem("a <b>&\nc", "https://x")).toContain("a &lt;b&gt;&amp;<br>c");
  });
});

describe("motivo da falha", () => {
  it("diz o que fazer, sem o texto técnico", () => {
    expect(motivoDaFalha({ code: "EAUTH" })).toContain("senha de app na Vercel");
    expect(motivoDaFalha({ responseCode: 550 })).toContain("Confira o e-mail");
    expect(motivoDaFalha(new Error("socket hang up"))).toBe("O e-mail não saiu. Tente de novo em alguns minutos.");
  });
});
