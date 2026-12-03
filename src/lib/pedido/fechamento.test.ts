import { describe, expect, it } from "vitest";

import { normalizarAprovadores } from "./aprovadores";
import { fechamentoDoPedido, vezNoFechamento } from "./fechamento";

const aprovadores = normalizarAprovadores({
  fluxo: 2,
  coordenador: { motivo: "coordenador_projeto", rotulo: "Coordenador do projeto", nome: "Sandra", email: null, ids: ["coord"] },
  financeiro: { nome: "Nathieli Cozer", ids: ["fin"] },
  fechamento: { nome: "Nathieli Cozer", ids: ["fin"] },
})!;

/** 0191 (ajuste 7 de 02/12/2026): o fechamento do pedido é sempre do financeiro. */
describe("fechamento da compra: só o financeiro", () => {
  const base = { status: "aprovado_para_compra", aprovadores, podeGerir: true };

  it("o financeiro fecha; o coordenador, com “Aprovar pedidos”, lê de quem é a etapa", () => {
    expect(fechamentoDoPedido({ ...base, usuarioId: "fin", substituto: false })).toMatchObject({ naEtapa: true, podeFechar: true, motivoSemFechamento: null });
    const coordenador = fechamentoDoPedido({ ...base, usuarioId: "coord", substituto: false });
    expect(coordenador.podeFechar).toBe(false);
    expect(coordenador.motivoSemFechamento).toContain("é do financeiro (Nathieli Cozer)");
  });

  it("na ausência, o Administrador ou quem conduz a compra inteira; sem “Aprovar pedidos”, ninguém fecha", () => {
    expect(fechamentoDoPedido({ ...base, usuarioId: "adm", substituto: true }).podeFechar).toBe(true);
    const semPermissao = fechamentoDoPedido({ ...base, usuarioId: "fin", substituto: false, podeGerir: false });
    expect(semPermissao).toMatchObject({ podeFechar: false, motivoSemFechamento: null });
  });

  it("sem ninguém na função Administrativo, o texto diz a função", () => {
    const semFinanceiro = normalizarAprovadores({ fluxo: 1, coordenador: null })!;
    expect(fechamentoDoPedido({ ...base, aprovadores: semFinanceiro, usuarioId: "coord", substituto: false }).motivoSemFechamento).toContain(
      "(função Administrativo)",
    );
  });

  it("a vez: o financeiro age na compra liberada; os outros aguardam o financeiro; a chegada segue com quem recebe", () => {
    const vez = (status: string, podeFechar: boolean, podeAgirNaChegada = false) =>
      vezNoFechamento({ status, naEtapa: true, podeFechar, podeGerir: true, podeAgirNaChegada });
    expect(vez("aprovado_para_compra", true)).toMatchObject({ tom: "sua", rotulo: "Você pode agir" });
    expect(vez("aprovado_para_compra", true).texto).toContain("Registrar compra feita");
    expect(vez("aprovado_para_compra", false)).toMatchObject({ tom: "espera", rotulo: "Aguardando o financeiro" });
    expect(vez("aguardando_pagamento_nf", false).rotulo).toBe("Aguardando o financeiro");
    expect(vez("compra_fechada", false).rotulo).toBe("Em andamento");
    expect(vez("compra_fechada", false, true)).toMatchObject({ tom: "sua", texto: null });
  });

  it("antes do fechamento, vale “Aprovar pedidos”, como sempre", () => {
    expect(vezNoFechamento({ status: "formalizado", naEtapa: false, podeFechar: false, podeGerir: true, podeAgirNaChegada: false }).tom).toBe("sua");
  });
});
