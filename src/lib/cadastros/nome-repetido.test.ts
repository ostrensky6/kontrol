import { describe, expect, it, vi } from "vitest";

import { mensagemNomeRepetido } from "./nome-repetido";

const REPETIDO = { code: "23505", message: 'duplicate key value violates unique constraint "insumos_especificacao_key"' };

function cliente(linhas: unknown[] | Error) {
  const ilike = vi.fn(() => ({
    limit: async () => {
      if (linhas instanceof Error) throw linhas;
      return { data: linhas, error: null };
    },
  }));
  return { ilike, from: vi.fn(() => ({ select: () => ({ ilike }) })) };
}

describe("nome repetido no cadastro", () => {
  it("diz qual insumo já existe, com o que ajuda a achar", async () => {
    const banco = cliente([{ id: 575, especificacao: "Microplaca", fabricante: "Kasvi", ativo: true }]);
    expect(await mensagemNomeRepetido(banco, REPETIDO, " microplaca ")).toBe(
      "Já existe um insumo com este nome: “Microplaca” (nº 575, Kasvi). Edite o que já existe ou use outro nome.",
    );
    expect(banco.from).toHaveBeenCalledWith("insumos");
  });

  it("avisa quando o que existe está inativo", async () => {
    const banco = cliente([{ id: 607, especificacao: "Microplaca", fabricante: null, ativo: false }]);
    expect(await mensagemNomeRepetido(banco, REPETIDO, "Microplaca")).toBe(
      "Já existe um insumo com este nome: “Microplaca” (nº 607, inativo). Reative o que já existe ou use outro nome.",
    );
  });

  it("procura o nome ao pé da letra, mesmo com % ou _", async () => {
    const banco = cliente([]);
    await mensagemNomeRepetido(banco, REPETIDO, "Álcool 70%_A");
    expect(banco.ilike).toHaveBeenCalledWith("especificacao", "Álcool 70\\%\\_A");
  });

  it("se a leitura falha, ainda explica com o nome digitado", async () => {
    expect(await mensagemNomeRepetido(cliente(new Error("fora do ar")), REPETIDO, "Agarose")).toBe(
      "Já existe um insumo com este nome: “Agarose”. Edite o que já existe ou use outro nome.",
    );
  });

  it("se o banco responde com erro, a mensagem sai só com o nome digitado", async () => {
    const limit = async () => ({ data: [{ id: 1 }], error: { message: "tempo esgotado" } });
    const banco = { from: () => ({ select: () => ({ ilike: () => ({ limit }) }) }) };
    expect(await mensagemNomeRepetido(banco, REPETIDO, "Agarose")).toBe(
      "Já existe um insumo com este nome: “Agarose”. Edite o que já existe ou use outro nome.",
    );
  });

  it("outra recusa segue o caminho normal", async () => {
    const banco = cliente([]);
    expect(await mensagemNomeRepetido(banco, { code: "23502", message: "null value" }, "A")).toBeNull();
    expect(await mensagemNomeRepetido(banco, { code: "23505", message: "identificadores_codigo_key" }, "A")).toBeNull();
    expect(banco.from).not.toHaveBeenCalled();
  });
});
