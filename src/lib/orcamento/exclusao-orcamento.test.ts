import { describe, expect, it } from "vitest";

import { apagarNaLinha, lerSituacaoExclusao } from "./exclusao-orcamento";

const resposta = { pode: true, pode_enviados: false, autorizados: "Pessoa A ou Pessoa B", enviados: [7] };

describe("apagar orçamento pela lista", () => {
  it("quem pode cancelar apaga o que não foi ao cliente e vê quem pode apagar o resto", () => {
    const situacao = lerSituacaoExclusao(resposta);
    expect(apagarNaLinha(situacao, 3)).toEqual({ foiAoCliente: false, bloqueio: null });
    expect(apagarNaLinha(situacao, 7)).toEqual({
      foiAoCliente: true,
      bloqueio: "A proposta deste orçamento já foi ao cliente. Só Pessoa A ou Pessoa B pode apagar.",
    });
  });

  it("pessoa autorizada apaga também o que já foi ao cliente", () => {
    expect(apagarNaLinha(lerSituacaoExclusao({ ...resposta, pode_enviados: true }), 7)).toEqual({ foiAoCliente: true, bloqueio: null });
  });

  it("sem permissão ou sem resposta do banco, a lista não oferece apagar", () => {
    expect(apagarNaLinha(lerSituacaoExclusao({ ...resposta, pode: false }), 3)).toBeNull();
    expect(lerSituacaoExclusao(null)).toBeNull();
    expect(lerSituacaoExclusao({ pode: true })).toBeNull();
    expect(apagarNaLinha(null, 3)).toBeNull();
  });
});
