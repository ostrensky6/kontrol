import { describe, expect, it } from "vitest";

import { leituraDoMotor } from "./comparar-orcamentos";
import { conferirNotas, dadosDoXml, mensagemNota, notaDoMotor, notaGuardada } from "./nota-fiscal";

const ITENS = [
  { id: 71, nome: "Ponteira 200 µL", quantidade: 3, conteudo: 100, unidade: "Un", tipoEmbalagem: "pacote", rotulo: "3 pacotes de 100 Un" },
  { id: 72, nome: "Luva nitrílica P", quantidade: 2, conteudo: null, unidade: "caixa", rotulo: "2 caixa" },
];
const linha = (item: number | null, quantidade: number, unidade: string, valor_total: number, resto: object = {}) => ({ descricao: item ? `Linha ${item}` : "Avental", quantidade, unidade, valor_total, item_do_pedido: item, diferenca: null, ...resto });
const NOTA = {
  documento: "nota_fiscal", emitente: { nome: "Beta Científica LTDA", cnpj: "12.345.678/0002-71" }, numero: "000.123", chave: null, data_emissao: "2026-12-20",
  valor_total: 390, itens: [linha(1, 3, "pct", 270), linha(2, 2, "cx", 120)],
};
const nota = (resto: object = {}) => notaDoMotor({ ...NOTA, ...resto }, ITENS);
const ORCADO = leituraDoMotor({ moeda: "BRL", valor_total: 390, frete: "a_parte", valor_frete: 45, itens: [linha(1, 3, "pct", 270), linha(2, 2, "cx", 120)] }, ITENS);
const BETA = { fornecedor: "Beta Cientifica", cnpj: "12.345.678/0001-90", valor_total: 390, leitura: ORCADO };
const conferir = (notas: ReturnType<typeof nota>[], escolhido: typeof BETA | null | object = BETA) => {
  const pontos = conferirNotas(notas.map((leitura, i) => ({ titulo: `NF ${i + 1}.pdf`, leitura })), { itens: ITENS, escolhido: escolhido as typeof BETA | null });
  const frases = (confere: boolean) => pontos.filter((p) => p.confere === confere).map((p) => p.texto.replace(/\s/g, " "));
  return { ok: frases(true), olhar: frases(false) };
};

describe("conferirNotas", () => {
  it("nota que confere: fornecedor (mesma empresa, outra filial), valor e itens", () => {
    expect(conferir([nota()])).toEqual({
      ok: ["Fornecedor: Beta Cientifica.", "Valor: R$ 390,00, igual ao orçamento escolhido.", "Os 2 itens do pedido estão na nota, na quantidade pedida."],
      olhar: [],
    });
  });

  it("frete à parte no orçamento explica a diferença", () => {
    expect(conferir([nota({ valor_total: 435 })])).toMatchObject({ ok: expect.arrayContaining(["Valor: R$ 435,00, igual ao orçamento escolhido com o frete."]), olhar: [] });
  });

  it("valor diferente diz quanto e em que item", () => {
    const { olhar } = conferir([nota({ valor_total: 420, itens: [linha(1, 3, "pct", 300), linha(2, 2, "cx", 120)] })]);
    expect(olhar).toEqual([
      "Valor: R$ 420,00. O orçamento escolhido é de R$ 390,00 (R$ 30,00 a mais na nota).",
      "Ponteira 200 µL: R$ 100,00 por pacote na nota e R$ 90,00 no orçamento escolhido.",
    ]);
    expect(conferir([nota({ valor_total: 380 })]).olhar[0]).toContain("(R$ 10,00 a menos na nota)");
  });

  it("outra empresa, quantidade diferente, item que falta e linha fora do pedido", () => {
    const { olhar, ok } = conferir([nota({ emitente: { nome: "Gama ME", cnpj: "99.999.999/0001-00" }, itens: [linha(1, 2, "pct", 270, { diferenca: "marca diferente" }), linha(null, 1, "un", 120)] })]);
    expect(olhar).toEqual([
      "Fornecedor: a nota é de Gama ME e o orçamento escolhido é de Beta Cientifica.",
      "Ponteira 200 µL: a nota traz 2 pct e o pedido é de 3 pacotes de 100 Un.",
      "Ponteira 200 µL: Marca diferente",
      "Não achei na nota: Luva nitrílica P.",
      "Na nota e fora do pedido: Avental.",
    ]);
    expect(ok).toEqual(["Valor: R$ 390,00, igual ao orçamento escolhido."]);
  });

  it("sem CNPJ, compara o nome; parte do nome vale, nome vazio não", () => {
    const semCnpj = (nome: string | null) => conferir([nota({ emitente: { nome, cnpj: null } })]).olhar;
    expect(semCnpj("Beta Científica Comércio de Produtos S.A.")).toEqual([]);
    expect(semCnpj("Betania")).toHaveLength(1);
    expect(semCnpj(null)[0]).toContain("emitente que não consegui ler");
  });

  it("entrega em duas notas soma; PDF e XML da mesma nota contam uma vez", () => {
    const primeira = nota({ numero: "1", valor_total: 270, itens: [linha(1, 3, "pct", 270)] });
    const segunda = nota({ numero: "2", valor_total: 120, itens: [linha(2, 2, "cx", 120)] });
    expect(conferir([primeira, segunda, segunda])).toEqual({
      ok: ["Fornecedor: Beta Cientifica.", "Valor das 2 notas: R$ 390,00, igual ao orçamento escolhido.", "Os 2 itens do pedido estão na nota, na quantidade pedida."],
      olhar: [],
    });
    const chave = "4".repeat(44);
    expect(conferir([nota({ chave }), nota({ chave, numero: null })]).ok[1]).toBe("Valor: R$ 390,00, igual ao orçamento escolhido.");
    // número igual de outra empresa é outra nota
    expect(conferir([nota(), nota({ emitente: { nome: "Gama", cnpj: "99.999.999/0001-00" } })]).olhar[1]).toContain("Valor das 2 notas: R$ 780,00");
  });

  it("documento que não é nota não entra na conta; sem orçamento escolhido, diz o que falta conferir", () => {
    expect(conferir([nota({ documento: "outro" })])).toEqual({ ok: [], olhar: ["“NF 1.pdf” não parece uma nota fiscal."] });
    expect(conferir([nota()], null)).toEqual({ ok: ["Os 2 itens do pedido estão na nota, na quantidade pedida."], olhar: ["O pedido não tem orçamento escolhido: confira o fornecedor e o valor à mão."] });
    expect(conferir([nota({ valor_total: null })]).olhar).toContain("Não consegui ler o valor total da nota.");
  });
});

const XML = `<?xml version="1.0"?><nfeProc><NFe><infNFe Id="NFe${"1".repeat(44)}" versao="4.00"><ide><nNF>987</nNF><dhEmi>2026-12-20T10:00:00-03:00</dhEmi></ide>
<emit><CNPJ>12345678000190</CNPJ><xNome>Beta &amp; Cia LTDA</xNome></emit><dest><CNPJ>11111111000111</CNPJ><xNome>FUNPAR</xNome></dest>
<det nItem="1"><prod><xProd>PONTEIRA 200UL C/FILTRO</xProd><uCom>PCT</uCom><qCom>3.0000</qCom><vProd>280.00</vProd><vDesc>10.00</vDesc></prod></det>
<det nItem="2"><prod><xProd>LUVA NITRILICA P</xProd><uCom>CX</uCom><qCom>2.0000</qCom><vProd>120.00</vProd></prod></det>
<total><ICMSTot><vProd>400.00</vProd><vDesc>10.00</vDesc><vNF>390.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`;

describe("XML da NF-e", () => {
  const xml = dadosDoXml(XML);

  it("lê os campos exatos, do emitente e não do destinatário", () => {
    expect(xml).toMatchObject({ emitente: { nome: "Beta & Cia LTDA", cnpj: "12345678000190" }, numero: "987", data_emissao: "2026-12-20", valor_total: 390 });
    expect(xml?.itens.map((i) => [i.quantidade, i.unidade, i.valor_total])).toEqual([[3, "PCT", 270], [2, "CX", 120]]);
    for (const outro of ["", "<nfse><valor>1</valor></nfse>", "<infNFeSupl></infNFeSupl>"]) expect(dadosDoXml(outro)).toBeNull();
  });

  it("a IA só liga as linhas: número trocado ou ordem trocada por ela não muda a nota", () => {
    const resposta = { valor_total: 1, emitente: { nome: "Outra" }, itens: [linha(2, 9, "un", 9, { descricao: "Luva nitrílica P" }), linha(1, 9, "un", 9, { descricao: "ponteira 200ul c/filtro" })] };
    const leitura = notaDoMotor(resposta, ITENS, xml);
    expect(leitura).toMatchObject({ emitente: "Beta & Cia LTDA", total: 390, chave: "1".repeat(44) });
    expect(leitura.linhas.map((l) => [l.itemId, l.quantidade, l.valor])).toEqual([[71, 3, 270], [72, 2, 120]]);
    expect(notaDoMotor({}, ITENS, xml).linhas.map((l) => l.itemId)).toEqual([null, null]);
  });

  it("para o motor vão as linhas da nota e os itens do pedido", () => {
    expect(mensagemNota(ITENS, xml)).toContain("- PONTEIRA 200UL C/FILTRO | 3 PCT | 270");
    expect(mensagemNota(ITENS, xml)).not.toContain("FUNPAR");
    expect(mensagemNota(ITENS, null)).toBe("Leia a nota fiscal em anexo.\n\nItens do pedido:\n1. Ponteira 200 µL | 3 pacotes de 100 Un\n2. Luva nitrílica P | 2 caixa");
  });
});

it("a leitura sobrevive à ida e volta do banco; o que não é leitura não quebra a tela", () => {
  expect(notaGuardada(JSON.parse(JSON.stringify(nota())))).toEqual(nota());
  for (const valor of [null, "x", [], {}, { linhas: "x", itens: [] }]) expect(notaGuardada(valor)).toBeNull();
});
