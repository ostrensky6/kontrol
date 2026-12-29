import { describe, expect, it } from "vitest";

import { compararOrcamentos, leituraDoMotor, leituraGuardada, type LeituraOrcamento } from "./comparar-orcamentos";
import { precisaLer } from "./linhas-do-documento";
import type { Orcamento } from "./orcamentos";

const ITENS = [
  { id: 71, nome: "Ponteira 200 µL", quantidade: 3, conteudo: 100, unidade: "Un", tipoEmbalagem: "pacote", rotulo: "3 pacotes de 100 Un" },
  { id: 72, nome: "Luva nitrílica P", quantidade: 2, conteudo: null, unidade: "caixa", rotulo: "2 caixa" },
];
const orcamento = (id: number, fornecedor_nome: string, valor_total: number, resto: Partial<Orcamento> = {}): Orcamento => ({
  id, fornecedor_id: null, fornecedor_nome, fornecedor_cnpj: null, valor_total, prazo_entrega_dias: null, condicoes: null, validade: null,
  escolhida: false, motivo_escolha: null, anexo_id: id * 10, registrado_por: "Ana", registrado_em: "2026-12-29", ...resto,
}) as Orcamento;
const linha = (item: number | null, quantidade: number, unidade: string, valor_total: number, diferenca: string | null = null) =>
  ({ descricao: item ? `Linha do item ${item}` : "Avental", quantidade, unidade, valor_total, item_do_pedido: item, diferenca });
const lido = (itens: object[], resto: object = {}): LeituraOrcamento => leituraDoMotor({ moeda: "BRL", valor_total: null, frete: "nao_informado", itens, ...resto }, ITENS);
const texto = (valor: unknown) => JSON.stringify(valor).replace(/\s/g, " ");

describe("leitura do documento", () => {
  it("troca o número do item pelo id e sobrevive à ida e volta do banco", () => {
    const leitura = lido([linha(2, 2, "cx", 90), linha(9, 1, "un", 5)], { frete: "a_parte", valor_frete: 45, valor_total: 95 });
    expect(leitura.linhas.map((l) => l.itemId)).toEqual([72, null]);
    expect(leituraGuardada(JSON.parse(JSON.stringify(leitura)))).toEqual(leitura);
  });

  it("o que não é leitura não quebra a tela", () => {
    for (const valor of [null, "x", [], {}, { linhas: "x", itens: [] }]) expect(leituraGuardada(valor)).toBeNull();
    expect(leituraGuardada({ linhas: [{ quantidade: "muitas", valor: -3 }], itens: [71, "a"] })).toMatchObject({ moeda: "BRL", itens: [71], linhas: [{ quantidade: null, valor: null }] });
  });

  it("item que entrou no pedido depois pede nova leitura; item que saiu, não", () => {
    const leitura = lido([]);
    expect(precisaLer(null, ITENS)).toBe(true);
    expect(precisaLer(leitura, ITENS)).toBe(false);
    expect(precisaLer(leitura, ITENS.slice(1))).toBe(false);
    expect(precisaLer(leitura, [...ITENS, { id: 73 }])).toBe(true);
  });
});

describe("compararOrcamentos", () => {
  const orcamentos = [orcamento(1, "Alfa", 300), orcamento(2, "Beta", 390, { prazo_entrega_dias: 1, escolhida: true }), orcamento(3, "Gama", 400)];
  const leituras = new Map([
    // o mais barato não traz a luva
    [10, lido([linha(1, 3, "pct", 300)])],
    // 300 unidades são os mesmos 3 pacotes
    [20, lido([linha(1, 300, "un", 270, "marca diferente"), linha(2, 2, "cx", 120), linha(null, 1, "un", 10)], { frete: "a_parte", valor_frete: 45, valor_total: 390 })],
    // vende 2 pacotes: o preço por pacote é que se compara
    [30, lido([linha(1, 2, "pct", 160), linha(2, 2, "cx", 240)], { frete: "incluso" })],
  ]);
  const comparacao = compararOrcamentos(ITENS, orcamentos, leituras);

  it("menor preço é o da mesma medida, não o do menor valor da linha", () => {
    const [ponteira, luva] = comparacao.linhas;
    expect(ponteira.celulas.map((c) => c.situacao === "lido" && c.menor)).toEqual([false, false, true]);
    expect(texto(ponteira.celulas[2])).toContain("R$ 80,00 por pacote");
    expect(luva.celulas.map((c) => c.situacao === "lido" && c.menor)).toEqual([false, true, false]);
  });

  it("mostra o que falta, a quantidade e a diferença de cada um", () => {
    const [ponteira, luva] = comparacao.linhas;
    expect(luva.celulas[0]).toEqual({ situacao: "faltando" });
    expect(ponteira.celulas[1]).toMatchObject({ quantidadeDiferente: null, diferencas: ["Marca diferente"] });
    expect(ponteira.celulas[2]).toMatchObject({ quantidadeDiferente: "2 pct" });
    expect(comparacao.colunas.map((c) => c.atendidos)).toEqual([1, 2, 2]);
    expect(comparacao.colunas[1]).toMatchObject({ foraDoPedido: ["Avental"], prazo: "1 dia", escolhido: true });
    expect(texto(comparacao.colunas.map((c) => c.frete))).toBe(texto(["Não informado", "À parte: R$ 45,00", "Incluso"]));
  });

  it("avisa que o mais barato não está completo e que o frete muda a ordem", () => {
    expect(texto(comparacao.destaques)).toBe(
      texto(["Alfa tem o menor total, mas não achei 1 item do pedido no documento.", "Entre os que trazem o pedido inteiro, o menor é Gama: R$ 400,00."]),
    );
  });

  it("não soma o frete de novo quando o valor registrado já o inclui", () => {
    const completo = (frete: object) => lido([linha(1, 3, "pct", 200), linha(2, 2, "cx", 100)], frete);
    const lidos = new Map([[20, completo({ frete: "a_parte", valor_frete: 45, valor_total: 345 })], [30, completo({ frete: "incluso", valor_total: 400 })]]);
    expect(compararOrcamentos(ITENS, [orcamento(2, "Beta", 390), orcamento(3, "Gama", 400)], lidos).destaques).toEqual([]);
    expect(texto(compararOrcamentos(ITENS, [orcamento(2, "Beta", 345), orcamento(3, "Gama", 380)], lidos).destaques)).toBe(texto(["Com o frete, o menor passa a ser Gama: R$ 380,00."]));
  });

  it("documento por ler, outra moeda e um preço só não disputam o menor preço", () => {
    const lidos = new Map([[10, lido([linha(1, 3, "pct", 30)], { moeda: "USD" })], [30, leituras.get(30)!]]);
    const { linhas, colunas, destaques } = compararOrcamentos(ITENS, orcamentos, lidos);
    expect(linhas[0].celulas[0]).toMatchObject({ valor: "30 USD", porUnidade: "10 USD por pacote", menor: false });
    expect(linhas[0].celulas[1]).toEqual({ situacao: "sem_leitura" });
    expect(linhas[0].celulas[2]).toMatchObject({ menor: false });
    expect(colunas[1]).toMatchObject({ atendidos: null, frete: null });
    expect(destaques).toHaveLength(2);
  });

  it("quantidade que não dá para comparar fica sem preço por unidade", () => {
    const lidos = new Map([[10, lido([linha(1, 200, "UN", 200)])], [30, leituras.get(30)!]]);
    expect(compararOrcamentos(ITENS, orcamentos, lidos).linhas[0].celulas[0]).toMatchObject({ porUnidade: null, quantidadeDiferente: "200 UN", menor: false });
  });
});
