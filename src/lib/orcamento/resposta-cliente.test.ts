import { describe, expect, it } from "vitest";
import { ehTipoResposta, mensagemDoMotivo, resumoDaResposta } from "./resposta-cliente";

describe("resposta do cliente pelo link", () => {
  it("só conhece ajuste e recusa", () => {
    expect(ehTipoResposta("ajuste")).toBe(true);
    expect(ehTipoResposta("recusa")).toBe(true);
    expect(ehTipoResposta("aprovar")).toBe(false);
    expect(ehTipoResposta(null)).toBe(false);
  });
  it("explica o motivo da recusa e tem saída para motivo desconhecido", () => {
    expect(mensagemDoMotivo("sem_mensagem")).toBe("Escreva o que precisa mudar na proposta.");
    expect(mensagemDoMotivo("indisponivel")).toMatch(/link não está mais disponível/);
    expect(mensagemDoMotivo(undefined)).toMatch(/Fale com o responsável/);
  });
  it("resume para a equipe quem respondeu, o quê e quando", () => {
    const resposta = { nome: "Maria", mensagem: null, em: "2026-12-29T21:40:00Z" };
    expect(resumoDaResposta({ ...resposta, tipo: "ajuste" })).toMatch(/^Maria pediu ajuste pelo link em 29\/12\/2026/);
    expect(resumoDaResposta({ ...resposta, tipo: "recusa" })).toMatch(/^Maria recusou a proposta pelo link em 29\/12\/2026/);
  });
});
