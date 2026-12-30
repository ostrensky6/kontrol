import nodemailer from "nodemailer";

import { corpoComLink, type MensagemProposta } from "@/lib/orcamento/mensagem-cliente";

/**
 * Conta que manda a proposta ao cliente (Antonio, 30/12/2026). Fica separada da
 * conta dos avisos de compras (SMTP_*): trocar uma não mexe na outra. Para usar o
 * e-mail da empresa no lugar do Gmail, basta trocar estas variáveis na Vercel.
 */
export type ContaProposta = { endereco: string; senha: string; host: string; porta: number };

const modoTeste = (env: NodeJS.ProcessEnv) => env.PLAYWRIGHT_MOCK_SUPABASE === "1";

export function contaDaProposta(env: NodeJS.ProcessEnv = process.env): ContaProposta | null {
  if (modoTeste(env)) return { endereco: "propostas@example.invalid", senha: "", host: "", porta: 0 };
  const endereco = env.PROPOSTA_SMTP_USER?.trim();
  // o Google mostra a senha de app em blocos separados por espaço
  const senha = env.PROPOSTA_SMTP_PASS?.replace(/\s+/g, "");
  if (!endereco || !senha) return null;
  return {
    endereco,
    senha,
    host: env.PROPOSTA_SMTP_HOST?.trim() || "smtp.gmail.com",
    porta: Number(env.PROPOSTA_SMTP_PORT) || 465,
  };
}

const escapar = (valor: string) =>
  valor.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Mesmo texto que a pessoa conferiu, com o link clicável. */
export function htmlDaMensagem(corpo: string, link: string): string {
  const paragrafos = corpo.split(/\n{2,}/).map((paragrafo) => {
    const conteudo = escapar(paragrafo)
      .replaceAll("\n", "<br>")
      .replaceAll(escapar(link), `<a href="${escapar(link)}" style="color:#047857;font-weight:700">Abrir a proposta</a>`);
    return `<p style="margin:0 0 16px">${conteudo}</p>`;
  });
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#18181b">${paragrafos.join("")}</div>`;
}

function transporte(conta: ContaProposta) {
  return nodemailer.createTransport({
    host: conta.host,
    port: conta.porta,
    secure: conta.porta === 465,
    auth: { user: conta.endereco, pass: conta.senha },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/** Entra na conta sem enviar nada, para não criar link de um e-mail que não vai sair. */
export async function conferirContaDaProposta(conta: ContaProposta): Promise<void> {
  if (modoTeste(process.env)) return;
  await transporte(conta).verify();
}

export async function enviarEmailDaProposta(
  conta: ContaProposta,
  envio: { para: string; empresa: string; mensagem: MensagemProposta; link: string },
): Promise<void> {
  if (modoTeste(process.env)) return;
  const texto = corpoComLink(envio.mensagem.corpo, envio.link);
  await transporte(conta).sendMail({
    from: { name: envio.empresa, address: conta.endereco },
    to: envio.para,
    subject: envio.mensagem.assunto,
    text: texto,
    html: htmlDaMensagem(texto, envio.link),
  });
}

/** Motivo da falha em palavras de quem usa; o detalhe técnico vai para Erros do app. */
export function motivoDaFalha(erro: unknown): string {
  const { code, responseCode } = (erro ?? {}) as { code?: string; responseCode?: number };
  if (code === "EAUTH") {
    return "O provedor recusou a senha da conta que envia as propostas. O administrador precisa conferir a senha de app na Vercel.";
  }
  if (code === "EENVELOPE" || (responseCode && responseCode >= 550 && responseCode <= 553)) {
    return "O endereço do cliente foi recusado. Confira o e-mail e tente de novo.";
  }
  return "O e-mail não saiu. Tente de novo em alguns minutos.";
}
