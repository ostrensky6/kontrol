import { describe, expect, it } from "vitest";
import { corpoComLink, ehEmail, enderecoEmail, enderecoWhatsApp, MARCA_DO_LINK, mensagemDaProposta } from "./mensagem-cliente";

const base = {
  numero: "ORC-000012-v2",
  titulo: "Monitoramento de peixes por eDNA",
  contato: "Maria Souza",
  empresa: "ATGC Genética Ambiental Ltda.",
  validoAte: "2027-01-28",
  endereco: "https://kontrol.exemplo/aprovar/abc",
};

describe("mensagem que acompanha a proposta", () => {
  it("traz o que o cliente precisa: o quê, o link, a validade e quem envia", () => {
    const { assunto, corpo } = mensagemDaProposta(base);
    expect(assunto).toBe("Proposta ORC-000012-v2: Monitoramento de peixes por eDNA");
    expect(corpo).toBe([
      "Olá, Maria Souza.",
      "Segue a nossa proposta ORC-000012-v2, Monitoramento de peixes por eDNA. Você pode ler o documento completo e aprovar por este link, sem precisar de cadastro:",
      "https://kontrol.exemplo/aprovar/abc",
      "A proposta vale até 28/01/2027. Se quiser ajustar alguma coisa, peça pelo mesmo link ou responda a esta mensagem.",
      "ATGC Genética Ambiental Ltda.",
    ].join("\n\n"));
  });

  it("não deixa buraco quando falta contato, título ou validade", () => {
    const { assunto, corpo } = mensagemDaProposta({ ...base, contato: " ", titulo: null, validoAte: null });
    expect(assunto).toBe("Proposta ORC-000012-v2");
    expect(corpo).toMatch(/^Olá\.\n\nSegue a nossa proposta ORC-000012-v2\. Você/);
    expect(corpo).not.toMatch(/vale até/);
    expect(corpo).toContain("Se quiser ajustar alguma coisa");
  });

  it("não usa e-mail nem telefone como nome da pessoa", () => {
    // o campo Contato do orçamento herda o e-mail ou o telefone quando o cadastro não tem nome
    expect(mensagemDaProposta({ ...base, contato: "compras@cliente.com" }).corpo).toMatch(/^Olá\./);
    expect(mensagemDaProposta({ ...base, contato: "(41) 99999-0000" }).corpo).toMatch(/^Olá\./);
  });
});

describe("mensagem enviada pelo Kontrol", () => {
  it("troca a marca pelo endereço; sem a marca, o endereço vai no fim", () => {
    const { corpo } = mensagemDaProposta({ ...base, endereco: MARCA_DO_LINK });
    expect(corpoComLink(corpo, base.endereco)).toBe(mensagemDaProposta(base).corpo);
    expect(corpoComLink("Olá.", base.endereco)).toMatch(/^Olá\.[\s\S]*https:\/\/kontrol\.exemplo\/aprovar\/abc$/);
  });
  it("aceita um endereço de e-mail só", () => {
    expect(ehEmail("compras@cliente.com")).toBe(true);
    expect(["", "compras", "a@b.com, c@d.com", "a@b.com;c@d.com", "Ana <a@b.com>"].some(ehEmail)).toBe(false);
  });
});

describe("abrir a mensagem pronta", () => {
  it("monta o e-mail com destinatário, assunto e texto", () => {
    const url = enderecoEmail("compras@cliente.com", { assunto: "Proposta 1: água & solo", corpo: "Olá.\n\nLinha 2" });
    expect(url).toBe("mailto:compras%40cliente.com?subject=Proposta%201%3A%20%C3%A1gua%20%26%20solo&body=Ol%C3%A1.%0D%0A%0D%0ALinha%202");
  });
  it("abre sem destinatário quando o e-mail do cliente está vazio ou não é um e-mail", () => {
    expect(enderecoEmail(null, { assunto: "A", corpo: "B" })).toBe("mailto:?subject=A&body=B");
    expect(enderecoEmail("a@b.com?bcc=outro@c.com", { assunto: "A", corpo: "B" })).toBe("mailto:?subject=A&body=B");
  });
  it("leva o telefone brasileiro para o WhatsApp com o código do país", () => {
    expect(enderecoWhatsApp("(41) 99876-5432", "Olá")).toBe("https://wa.me/5541998765432?text=Ol%C3%A1");
    expect(enderecoWhatsApp("+55 41 99876-5432", "Olá")).toBe("https://wa.me/5541998765432?text=Ol%C3%A1");
  });
  it("deixa a pessoa escolher a conversa quando o telefone não serve", () => {
    expect(enderecoWhatsApp(null, "Olá")).toBe("https://wa.me/?text=Ol%C3%A1");
    expect(enderecoWhatsApp("ramal 23", "Olá")).toBe("https://wa.me/?text=Ol%C3%A1");
  });
});
