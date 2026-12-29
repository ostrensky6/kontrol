import { describe, expect, it } from "vitest";

import type { InsumoDecisao, LotePainelDb } from "@/lib/cadastros/painel-decisao";
import { interpretarResumo } from "@/lib/projetos/resumo-ia";
import { prioridadesDeReposicao, simularUso, textosDaPrioridade } from "./prioridade-reposicao";
import { fatosDaPrioridade } from "./prioridade-reposicao-ia";

const HOJE = "2026-12-29";

const insumo = (campos: Partial<InsumoDecisao>): InsumoDecisao => ({
  id: 1, especificacao: "Etanol", categoriaCurta: "", fabricante: "", codigoFabricante: "", unidade: "frasco",
  disponivel: 10, emMaos: 10, estadoSaldo: "saldo_sistema", minimo: 0, nuncaRecebido: false, situacao: "ok",
  sugestaoCompra: 0, necessidade: 0, pedidoAberto: 0, pedidoAguardandoAprovacao: 0, compraAtrasada: false,
  consumoDiario: 0, coberturaDias: null, prazoDias: 0, valorEstoque: 0, lotesVencidos: 0, lotesVencendo: 0, motivos: [],
  ...campos,
});
const lote = (campos: Partial<LotePainelDb>): LotePainelDb => ({ id: 1, insumo_id: 1, status: "aceito", quantidade_atual: 10, validade: null, ...campos });

describe("simularUso", () => {
  it("usa antes o que vence antes e diz o que sobra na validade", () => {
    // 1 por dia: 5 dias até vencer (contando hoje) usam 5 dos 8; os outros 4 duram mais 4 dias
    expect(simularUso([{ quantidade: 4, validade: null }, { quantidade: 8, validade: "2027-01-02" }], 1, HOJE)).toEqual({
      sobras: [{ quantidade: 3, validade: "2027-01-02" }],
      dias: 9,
    });
  });

  it("sem consumo, tudo o que tem validade sobra e não há data de fim", () => {
    expect(simularUso([{ quantidade: 4, validade: null }, { quantidade: 8, validade: "2027-01-02" }], 0, HOJE)).toEqual({
      sobras: [{ quantidade: 8, validade: "2027-01-02" }],
      dias: null,
    });
  });
});

describe("prioridadesDeReposicao", () => {
  it("repete a sugestão do Repor quando nada vence, e a data de pedir desconta o prazo", () => {
    const [item] = prioridadesDeReposicao([insumo({ consumoDiario: 1, coberturaDias: 10, prazoDias: 7, sugestaoCompra: 2.5, necessidade: 12.5 })], [lote({})], HOJE);
    expect(item).toMatchObject({ pedir: 2.5, venceSemUso: 0, acabaEm: "2027-01-08", pedirAte: "2027-01-01", href: "/estoque/insumos/1" });
  });

  it("o que vence antes de a compra chegar não conta como estoque: pede mais e antes", () => {
    const [item] = prioridadesDeReposicao(
      [insumo({ consumoDiario: 1, coberturaDias: 10, prazoDias: 7, sugestaoCompra: 0, necessidade: 7 })],
      [lote({ validade: "2027-01-01" })],
      HOJE,
    );
    // vence em 3 dias: usa 4 (contando hoje) e perde 6
    expect(item).toMatchObject({ venceSemUso: 6, vencePrimeiro: "2027-01-01", pedir: 3, acabaEm: "2027-01-02", pedirAte: HOJE });
    expect(textosDaPrioridade(item, HOJE)).toEqual({
      pedir: "Pedir 3 frasco agora",
      acaba: "acaba por volta de 02/01/2027",
      vence: "sobra de 6 frasco no vencimento, a partir de 01/01/2027",
      urgente: true,
    });
  });

  it("não inventa sobra com lote em outra unidade, vencido ou bloqueado, nem lê saldo que falhou", () => {
    expect(prioridadesDeReposicao([insumo({})], [lote({ quantidade_atual: 500, validade: "2027-01-10" })], HOJE)).toEqual([]);
    expect(prioridadesDeReposicao([insumo({})], [lote({ validade: "2026-12-01" }), lote({ status: "bloqueado", validade: "2027-01-10" })], HOJE)).toEqual([]);
    expect(prioridadesDeReposicao([insumo({ disponivel: null, sugestaoCompra: 3 })], [], HOJE)).toEqual([]);
    // vence longe: não é assunto de agora
    expect(prioridadesDeReposicao([insumo({})], [lote({ validade: "2027-12-01" })], HOJE)).toEqual([]);
  });

  it("ordem: sem estoque, depois a data de pedir, e por fim o que só precisa ser usado", () => {
    const lista = prioridadesDeReposicao(
      [
        insumo({ id: 1, especificacao: "Só usar" }),
        insumo({ id: 2, especificacao: "Depois", sugestaoCompra: 1, consumoDiario: 1, coberturaDias: 30, prazoDias: 5 }),
        insumo({ id: 3, especificacao: "Acabou", disponivel: 0, emMaos: 0, sugestaoCompra: 4, prazoDias: 5 }),
      ],
      [lote({ validade: "2027-01-10" })],
      HOJE,
    );
    expect(lista.map((item) => item.especificacao)).toEqual(["Acabou", "Depois", "Só usar"]);
    expect(textosDaPrioridade(lista[0], HOJE)).toMatchObject({ pedir: "Pedir 4 frasco agora", acaba: "sem estoque" });
    expect(textosDaPrioridade(lista[2], HOJE).pedir).toBe("Usar antes de vencer");
    const fatos = fatosDaPrioridade(lista, HOJE);
    expect(fatos).toContain("- Acabou; Pedir 4 frasco agora; sem estoque");
    expect(interpretarResumo({ resumo: "Peça 4 de Acabou agora." }, fatos)).not.toBeNull();
    expect(interpretarResumo({ resumo: "Peça 5 de Acabou agora." }, fatos)).toBeNull();
  });
});
