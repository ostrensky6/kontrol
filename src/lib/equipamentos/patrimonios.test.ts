import { describe, expect, it } from "vitest";

import {
  linhasIniciaisPatrimonio,
  linhasPatrimonioDoFormulario,
  planoPatrimonios,
  textoPatrimonios,
  validarPatrimonios,
} from "./patrimonios";

const unidades = [
  { id: 10, codigo_patrimonio: "PAT-001", numero_serie: null },
  { id: 11, codigo_patrimonio: null, numero_serie: "SN-9" },
];

function formulario(linhas: unknown, enviado = true) {
  const dados = new FormData();
  if (enviado) dados.set("_patrimonios_enviado", "1");
  dados.set("_patrimonios", typeof linhas === "string" ? linhas : JSON.stringify(linhas));
  return dados;
}

describe("números do patrimônio no cadastro do equipamento", () => {
  it("o formulário abre com uma linha por unidade, até a quantidade", () => {
    expect(linhasIniciaisPatrimonio([], 3)).toEqual([
      { unidadeId: null, codigo: "" },
      { unidadeId: null, codigo: "" },
      { unidadeId: null, codigo: "" },
    ]);
    expect(linhasIniciaisPatrimonio(unidades, 3)).toEqual([
      { unidadeId: 10, codigo: "PAT-001" },
      { unidadeId: 11, codigo: "" },
      { unidadeId: null, codigo: "" },
    ]);
    // unidade já cadastrada nunca some da lista, mesmo com quantidade menor
    expect(linhasIniciaisPatrimonio(unidades, 1)).toHaveLength(2);
    expect(linhasIniciaisPatrimonio([], Number.NaN)).toEqual([]);
  });

  it("lê as linhas do envio; sem o campo, nada a sincronizar", () => {
    expect(linhasPatrimonioDoFormulario(formulario([], false))).toBeNull();
    expect(
      linhasPatrimonioDoFormulario(formulario([{ unidadeId: 10, codigo: "  PAT  001 " }, { unidadeId: "x", codigo: 55 }, null])),
    ).toEqual([
      { unidadeId: 10, codigo: "PAT 001" },
      { unidadeId: null, codigo: "55" },
    ]);
    // envio estragado não vira erro de tela nem apaga nada
    expect(linhasPatrimonioDoFormulario(formulario("{nao é json"))).toEqual([]);
    expect(linhasPatrimonioDoFormulario(formulario({ unidadeId: 1 }))).toEqual([]);
  });

  it("número novo cria unidade; número trocado atualiza; nada é apagado", () => {
    const plano = planoPatrimonios(unidades, [
      { unidadeId: 10, codigo: "PAT-001" }, // igual: não toca
      { unidadeId: 11, codigo: "PAT-002" }, // unidade sem número ganha um
      { unidadeId: null, codigo: "PAT-003" }, // número novo
      { unidadeId: null, codigo: "" }, // linha vazia: ignorada
    ]);
    expect(plano).toEqual({ atualizar: [{ id: 11, codigo: "PAT-002" }], inserir: ["PAT-003"] });
  });

  it("número apagado deixa a unidade sem patrimônio, sem apagar a unidade", () => {
    expect(planoPatrimonios(unidades, [{ unidadeId: 10, codigo: "" }])).toEqual({
      atualizar: [{ id: 10, codigo: null }],
      inserir: [],
    });
  });

  it("unidade de outro equipamento não é tocada", () => {
    expect(planoPatrimonios(unidades, [{ unidadeId: 999, codigo: "INVASOR" }])).toEqual({ atualizar: [], inserir: [] });
  });

  it("recusa número repetido, número longo e mais unidades do que a quantidade", () => {
    expect(validarPatrimonios([], [{ unidadeId: null, codigo: "A1" }, { unidadeId: null, codigo: "a1" }], 2)).toBe(
      "O número a1 aparece em mais de uma unidade.",
    );
    expect(validarPatrimonios([], [{ unidadeId: null, codigo: "x".repeat(81) }], 1)).toMatch(/mais de 80 caracteres/);
    expect(validarPatrimonios(unidades, [{ unidadeId: null, codigo: "PAT-003" }], 2)).toBe(
      "São 3 unidades com número para uma quantidade de 2. Aumente a quantidade ou tire um número.",
    );
    expect(validarPatrimonios(unidades, [{ unidadeId: null, codigo: "PAT-003" }], 3)).toBeNull();
  });

  it("quantidade menor que as unidades já cadastradas não trava a edição de outro campo", () => {
    expect(validarPatrimonios(unidades, [{ unidadeId: 10, codigo: "PAT-001" }, { unidadeId: 11, codigo: "" }], 1)).toBeNull();
    // trocar o número de uma unidade existente também passa
    expect(validarPatrimonios(unidades, [{ unidadeId: 10, codigo: "PAT-777" }], 1)).toBeNull();
  });

  it("a coluna da lista junta os números", () => {
    expect(textoPatrimonios(unidades)).toBe("PAT-001");
    expect(textoPatrimonios([...unidades, { id: 12, codigo_patrimonio: " PAT-002 " }])).toBe("PAT-001, PAT-002");
    expect(textoPatrimonios([])).toBe("");
  });
});
