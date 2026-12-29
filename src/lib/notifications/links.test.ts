import { describe, expect, it } from "vitest";

import { caminhoNotificacao } from "./links";

it("aviso de proposta aprovada abre a proposta, onde fica o botão do planejamento (0165)", () => {
  expect(caminhoNotificacao("proposta_final", 42)).toBe("/orcamento/final/42");
  expect(caminhoNotificacao("proposta_final", null)).toBe("/orcamento/historico");
});

describe("aviso da resposta do cliente pelo link", () => {
  it("abre a proposta que ele aprovou, recusou ou pediu para ajustar", () => {
    expect(caminhoNotificacao("orcamento_final", 9)).toBe("/orcamento/final/9");
    expect(caminhoNotificacao("orcamento_final", null)).toBe("/orcamento/historico");
  });
});
