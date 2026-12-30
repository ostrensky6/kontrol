import { formatDate } from "@/lib/formatters";

export type MensagemProposta = { assunto: string; corpo: string };

/** Marca que a pessoa vê na mensagem; no envio pelo Kontrol vira o endereço do link. */
export const MARCA_DO_LINK = "[link da proposta]";

const EMAIL = /^[^\s@?&,;]+@[^\s@?&,;]+\.[^\s@?&,;]+$/;

export const ehEmail = (valor: string) => EMAIL.test(valor);

/** Troca a marca pelo link; se a pessoa apagou a marca, o link vai no fim. */
export function corpoComLink(corpo: string, link: string): string {
  return corpo.includes(MARCA_DO_LINK) ? corpo.replaceAll(MARCA_DO_LINK, link) : `${corpo}\n\n${link}`;
}

/** O campo Contato herda e-mail ou telefone do cadastro: só serve de saudação quando é um nome. */
function nomeDaPessoa(contato: string | null | undefined): string | null {
  const nome = contato?.trim();
  return nome && !/[@\d]/.test(nome) ? nome : null;
}

/** Texto pronto para mandar o link da proposta ao cliente. Quem envia é a pessoa, pelo canal dela. */
export function mensagemDaProposta(dados: {
  numero: string;
  titulo?: string | null;
  contato?: string | null;
  empresa: string;
  validoAte?: string | null;
  endereco: string;
}): MensagemProposta {
  const titulo = dados.titulo?.trim();
  const nome = nomeDaPessoa(dados.contato);
  const validade = dados.validoAte ? `A proposta vale até ${formatDate(dados.validoAte)}. ` : "";
  return {
    assunto: `Proposta ${dados.numero}${titulo ? `: ${titulo}` : ""}`,
    corpo: [
      nome ? `Olá, ${nome}.` : "Olá.",
      `Segue a nossa proposta ${dados.numero}${titulo ? `, ${titulo}` : ""}. Você pode ler o documento completo e aprovar por este link, sem precisar de cadastro:`,
      dados.endereco,
      `${validade}Se quiser ajustar alguma coisa, peça pelo mesmo link ou responda a esta mensagem.`,
      dados.empresa,
    ].join("\n\n"),
  };
}

/** Abre o programa de e-mail da pessoa com a mensagem pronta. */
export function enderecoEmail(email: string | null | undefined, mensagem: MensagemProposta): string {
  const destino = email?.trim() ?? "";
  const corpo = mensagem.corpo.replace(/\n/g, "\r\n");
  return `mailto:${EMAIL.test(destino) ? encodeURIComponent(destino) : ""}?subject=${encodeURIComponent(mensagem.assunto)}&body=${encodeURIComponent(corpo)}`;
}

export function enderecoWhatsApp(telefone: string | null | undefined, corpo: string): string {
  const digitos = (telefone ?? "").replace(/\D/g, "");
  const numero = /^55\d{10,11}$/.test(digitos) ? digitos : /^\d{10,11}$/.test(digitos) ? `55${digitos}` : "";
  return `https://wa.me/${numero}?text=${encodeURIComponent(corpo)}`;
}
