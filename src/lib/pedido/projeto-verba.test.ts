import { describe, expect, it } from "vitest";

import { projetoVerbaDoFormulario, projetosParaVerba, resumoProjetoVerba } from "./projeto-verba";

const projetos = [
  { id: 1, nome: "Piraupiá", status: "ativo" },
  { id: 2, nome: "DNA Marinho", status: "proposto" },
  { id: 3, nome: "Antigo", status: "concluido" },
  { id: 4, nome: "Desistido", status: "cancelado" },
  { id: 5, nome: "Sem status" },
];
const nome = (id: number) => projetos.find((p) => p.id === id)?.nome ?? null;

describe("projeto da verba", () => {
  it("oferece os projetos em andamento e sempre o projeto atual do pedido", () => {
    expect(projetosParaVerba(projetos, null).map((p) => p.id)).toEqual([1, 2, 5]);
    // o pedido já está num projeto concluído: mantê-lo continua possível
    expect(projetosParaVerba(projetos, 3).map((p) => p.id)).toEqual([1, 2, 3, 5]);
  });

  it("só manda para o banco um número; vazio mantém o projeto do pedido", () => {
    expect(projetoVerbaDoFormulario("12")).toBe("12");
    expect(projetoVerbaDoFormulario(" 7 ")).toBe("7");
    expect(projetoVerbaDoFormulario("")).toBeNull();
    expect(projetoVerbaDoFormulario(null)).toBeNull();
    expect(projetoVerbaDoFormulario("1; drop")).toBeNull();
    expect(projetoVerbaDoFormulario("-1")).toBeNull();
  });

  it("antes do financeiro não há o que mostrar", () => {
    expect(resumoProjetoVerba({ projeto_id: 1 }, nome)).toBeNull();
    expect(resumoProjetoVerba({ projeto_id: null, projeto_verba_definido_em: "2026-12-15T12:00:00Z" }, nome)).toBeNull();
  });

  it("mostra o projeto da verba e, quando é outro, o projeto para o qual o pedido foi aberto", () => {
    expect(
      resumoProjetoVerba(
        { projeto_id: 2, projeto_solicitado_id: 1, projeto_verba_definido_em: "2026-12-15T12:00:00Z", projeto_verba_definido_por: "fin@x" },
        nome,
      ),
    ).toEqual({ verba: "DNA Marinho", pedidoPara: "Piraupiá", por: "fin@x", em: "2026-12-15T12:00:00Z" });
    expect(
      resumoProjetoVerba({ projeto_id: 1, projeto_solicitado_id: null, projeto_verba_definido_em: "2026-12-15T12:00:00Z" }, nome),
    ).toEqual({ verba: "Piraupiá", pedidoPara: null, por: null, em: "2026-12-15T12:00:00Z" });
    // projeto apagado do cadastro: mostra o número em vez de sumir
    expect(
      resumoProjetoVerba({ projeto_id: 99, projeto_solicitado_id: 98, projeto_verba_definido_em: "2026-12-15T12:00:00Z" }, nome),
    ).toMatchObject({ verba: "projeto #99", pedidoPara: "projeto #98" });
  });
});
