import { describe, expect, it } from "vitest";
import {
  insumosSemCustoDoSnapshot,
  mensagemInsumosPendentes,
  pendenciasDeInsumo,
} from "./insumos-sem-custo";

describe("insumos sem preço no orçamento", () => {
  it("lê a lista gravada e ignora formatos inválidos", () => {
    expect(insumosSemCustoDoSnapshot({ insumos_sem_custo: ["Kit X", "", 3] })).toEqual(["Kit X"]);
    expect(insumosSemCustoDoSnapshot(null)).toEqual([]);
    expect(insumosSemCustoDoSnapshot({})).toEqual([]);
  });
});

describe("o que falta nos insumos de cada análise", () => {
  it("separa o que falta ligar ao cadastro do que falta preço", () => {
    expect(pendenciasDeInsumo([
      { codigo_analise: "A1", valor_snapshot: { insumos_sem_custo: ["dNTP", "Taq"], insumos_sem_vinculo: ["dNTP"] } },
      { codigo_analise: "A2", valor_snapshot: { insumos_sem_custo: [] } },
      { codigo_analise: "A3", valor_snapshot: null },
    ])).toEqual([{ codigo: "A1", semVinculo: ["dNTP"], semPreco: ["Taq"] }]);
  });

  it("custo gravado antes da separação conta como falta de preço", () => {
    expect(pendenciasDeInsumo([{ codigo_analise: "A1", valor_snapshot: { insumos_sem_custo: ["Taq"] } }]))
      .toEqual([{ codigo: "A1", semVinculo: [], semPreco: ["Taq"] }]);
  });

  it("a mensagem diz onde resolver cada caso", () => {
    const texto = mensagemInsumosPendentes([{ codigo: "A1", semVinculo: ["dNTP"], semPreco: ["Taq"] }]);
    expect(texto).toBe("A1: falta ligar ao cadastro 1 insumo da receita (dNTP); falta o preço de 1 insumo (Taq).");
  });

  it("lista longa mostra os três primeiros e quantos faltam", () => {
    const texto = mensagemInsumosPendentes([{ codigo: "A1", semVinculo: ["a", "b", "c", "d", "e"], semPreco: [] }]);
    expect(texto).toBe("A1: falta ligar ao cadastro 5 insumos da receita (a, b, c e mais 2).");
  });
});
