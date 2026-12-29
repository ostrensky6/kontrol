import { describe, expect, it } from "vitest";
import { ESQUEMA_ORCAMENTO, conferirLeitura, interpretarOrcamento, mensagemOrcamento, nomeDeEmpresa } from "./leitura-orcamento";

const ITENS = [
  { nome: "Ponteira 200 µL", quantidade: 3, conteudo: 100, rotulo: "3 pacotes de 100 Un" },
  { nome: "Kit de extração", quantidade: 1, conteudo: null, rotulo: "1 kit" },
];
const CONTEXTO = {
  itens: ITENS,
  fornecedores: [
    { id: 7, nome: "Síntese Biotecnologia", cnpj: "12.345.678/0001-90" },
    { id: 8, nome: "Loja Alfa", cnpj: null },
  ],
  jaRegistrados: [] as string[],
  hoje: "2026-12-26",
};
const LIDO = {
  fornecedor: { nome: "SÍNTESE BIOTECNOLOGIA LTDA - ME", cnpj: "12345678000190" },
  moeda: "BRL",
  valor_total: 1000,
  frete: "incluso",
  valor_frete: null,
  desconto: null,
  prazo_entrega: 15,
  unidade_prazo: "dias_corridos",
  data_emissao: "2026-12-20",
  validade_data: null,
  validade_dias: 30,
  condicoes: "28 dias; frete CIF.",
  itens: [
    { descricao: "Ponteira", quantidade: 3, unidade: "pct", valor_total: 300, item_do_pedido: 1, diferenca: null },
    { descricao: "Kit", quantidade: 1, unidade: "un", valor_total: 700, item_do_pedido: 2, diferenca: null },
  ],
};
const ler = (extra: object = {}, contexto: object = {}) => interpretarOrcamento({ ...LIDO, ...extra }, { ...CONTEXTO, ...contexto });

describe("leitura do orçamento", () => {
  it("orçamento completo preenche tudo, sem avisos", () => {
    expect(ler()).toEqual({
      campos: {
        fornecedor_id: "7",
        fornecedor_nome: "",
        valor_total: "1000.00",
        prazo_entrega_dias: "15",
        validade: "2027-01-19",
        condicoes: "28 dias; frete CIF.",
      },
      avisos: [],
    });
  });

  it("resposta vazia ou torta não inventa nada", () => {
    const vazio = { fornecedor_id: "", fornecedor_nome: "", valor_total: "", prazo_entrega_dias: "", validade: "", condicoes: "" };
    expect(interpretarOrcamento({}, CONTEXTO).campos).toEqual(vazio);
    const torto = { fornecedor: "x", valor_total: "a combinar", prazo_entrega: -3, unidade_prazo: "dias_corridos", validade_data: "2026-02-31", itens: "nenhum" };
    expect(interpretarOrcamento(torto, CONTEXTO).campos).toEqual(vazio);
  });

  it("fornecedor: filial pelo CNPJ, nome igual sem LTDA, ou escrito quando não há cadastro", () => {
    expect(ler({ fornecedor: { nome: "Síntese Sul", cnpj: "12.345.678/0002-71" } }).campos.fornecedor_id).toBe("7");
    expect(ler({ fornecedor: { nome: "LOJA ALFA S/A", cnpj: null } }).campos.fornecedor_id).toBe("8");
    expect(ler({ fornecedor: { nome: "Loja Nova Ltda", cnpj: "99.999.999/0001-99" } }).campos).toMatchObject({
      fornecedor_id: "",
      fornecedor_nome: "Loja Nova Ltda",
    });
    expect(nomeDeEmpresa("Síntese Biotec. S.A.")).toBe("sintese biotec");
  });

  it("dois cadastros com o mesmo nome: não escolhe por conta própria", () => {
    const fornecedores = [{ id: 1, nome: "Loja Alfa", cnpj: null }, { id: 2, nome: "Loja Alfa Ltda", cnpj: null }];
    expect(ler({ fornecedor: { nome: "Loja Alfa", cnpj: null } }, { fornecedores }).campos).toMatchObject({ fornecedor_id: "", fornecedor_nome: "Loja Alfa" });
  });

  it("o cliente nunca vira fornecedor", () => {
    expect(ler({ fornecedor: { nome: "ATGC Genética Ambiental Ltda", cnpj: "1" } }).campos).toMatchObject({ fornecedor_id: "", fornecedor_nome: "" });
  });

  it("avisa quando o fornecedor já tem orçamento no pedido", () => {
    expect(ler({}, { jaRegistrados: ["Sintese Biotecnologia"] }).avisos).toEqual(["Este fornecedor já tem um orçamento neste pedido."]);
  });

  it("frete à parte aparece no aviso e não entra no total", () => {
    const { campos, avisos } = ler({ frete: "a_parte", valor_frete: 45 });
    expect(campos.valor_total).toBe("1000.00");
    expect(avisos.join()).toMatch(/Frete à parte: R\$\s45,00, fora do valor total\./);
  });

  it("soma dos itens: aceita frete e desconto, avisa quando não bate", () => {
    expect(ler({ valor_total: 1045, valor_frete: 45 }).avisos).toEqual([]);
    expect(ler({ valor_total: 950, desconto: 50 }).avisos).toEqual([]);
    expect(ler({ valor_total: 10000 }).avisos.join()).toMatch(/A soma dos itens lidos \(R\$\s1\.000,00\) não bate com o total \(R\$\s10\.000,00\)\./);
  });

  it("outra moeda não vira real", () => {
    const { campos, avisos } = ler({ moeda: "USD" });
    expect(campos.valor_total).toBe("");
    expect(avisos).toEqual(["Valores em USD. Converta e preencha o valor em reais."]);
  });

  it.each([
    [10, "dias_uteis", "14", "Prazo no documento: 10 dias úteis. Preenchi 14 dias corridos."],
    [1, "semanas", "7", "Prazo no documento: 1 semana. Preenchi 7 dias corridos."],
    [2, "meses", "60", "Prazo no documento: 2 meses. Preenchi 60 dias corridos."],
  ])("prazo de %i %s vira %s dias, com aviso", (prazo_entrega, unidade_prazo, dias, aviso) => {
    const { campos, avisos } = ler({ prazo_entrega, unidade_prazo });
    expect(campos.prazo_entrega_dias).toBe(dias);
    expect(avisos).toEqual([aviso]);
  });

  it("entrega imediata é zero; prazo sem unidade fica em branco", () => {
    expect(ler({ prazo_entrega: null, unidade_prazo: "imediato" }).campos.prazo_entrega_dias).toBe("0");
    expect(ler({ unidade_prazo: "nao_informado" }).campos.prazo_entrega_dias).toBe("");
  });

  it("validade: vencida avisa; em dias sem data de emissão fica em branco", () => {
    expect(ler({ validade_data: "2026-12-01" }).avisos).toEqual(["O orçamento venceu em 01/12/2026."]);
    const semData = ler({ data_emissao: null });
    expect(semData.campos.validade).toBe("");
    expect(semData.avisos).toEqual(["Validade de 30 dias, mas não achei a data do orçamento. Preencha “Válido até”."]);
  });

  it("itens: falta, quantidade diferente, diferença e fora do pedido", () => {
    const [ponteira] = LIDO.itens;
    const { avisos } = ler({
      valor_total: 200,
      itens: [
        { ...ponteira, quantidade: 2, valor_total: 200, diferenca: "marca diferente" },
        { descricao: "Luva", quantidade: 1, unidade: "cx", valor_total: 0, item_do_pedido: null, diferenca: null },
      ],
    });
    expect(avisos).toEqual([
      "Quantidade diferente em Ponteira 200 µL: pedido 3 pacotes de 100 Un, orçamento 2 pct.",
      "Ponteira 200 µL: marca diferente",
      "Não achei no orçamento: Kit de extração (1 kit).",
      "Fora do pedido: Luva.",
    ]);
  });

  it("3 pacotes de 100 orçados como 300 unidades, ou em duas linhas, é a mesma quantidade", () => {
    const [ponteira, kit] = LIDO.itens;
    expect(ler({ itens: [{ ...ponteira, quantidade: 300 }, kit] }).avisos).toEqual([]);
    expect(ler({ itens: [{ ...ponteira, quantidade: 1, valor_total: 100 }, { ...ponteira, quantidade: 2, valor_total: 200 }, kit] }).avisos).toEqual([]);
  });

  describe("várias linhas do orçamento para o mesmo item do pedido", () => {
    const [ponteira, kit] = LIDO.itens;
    const linhas = (item: object, valorTotal: number, partes: [number, string | null][]) =>
      partes.map(([quantidade, unidade], i) => ({ ...item, quantidade, unidade, valor_total: i ? 0 : valorTotal }));
    const comPonteira = (...partes: [number, string | null][]) => ler({ itens: [...linhas(ponteira, 300, partes), kit] }).avisos;
    const comKit = (...partes: [number, string | null][]) => ler({ itens: [ponteira, ...linhas(kit, 700, partes)] }).avisos;

    it("pacotes e unidades avulsas que completam o pedido não geram aviso", () => {
      expect(comPonteira([2, "pct"], [100, "un"])).toEqual([]);
      expect(comPonteira([100, "un"], [2, "pct"])).toEqual([]);
    });

    it("partes de um kit em unidades diferentes não viram uma soma", () => {
      expect(comKit([1, "fr"], [50, "un"], [1, "tb"])).toEqual([
        "Confira a quantidade de Kit de extração: pedido 1 kit, orçamento em 3 linhas (1 fr + 50 un + 1 tb).",
      ]);
    });

    it("embalagens diferentes não se somam, mesmo que o número coincida", () => {
      expect(comPonteira([2, "pct"], [1, "cx"])).toEqual([
        "Confira a quantidade de Ponteira 200 µL: pedido 3 pacotes de 100 Un, orçamento em 2 linhas (2 pct + 1 cx).",
      ]);
    });

    it("linha sem unidade no meio de unidades diferentes não some da conta", () => {
      expect(comPonteira([2, "pct"], [100, "un"], [5, null])).toEqual([
        "Confira a quantidade de Ponteira 200 µL: pedido 3 pacotes de 100 Un, orçamento em 3 linhas (2 pct + 100 un + 5).",
      ]);
    });

    it("mesma unidade escrita de outro jeito, ou sem unidade em uma linha, soma", () => {
      expect(comPonteira([1, "Pacotes"], [2, "pacote."])).toEqual([]);
      expect(comPonteira([1, "pct"], [2, null])).toEqual([]);
    });

    it("quando a soma não fecha, mostra as linhas; com muitas, só as primeiras", () => {
      expect(comPonteira([3, "pct"], [3, "pct"])).toEqual([
        "Confira a quantidade de Ponteira 200 µL: pedido 3 pacotes de 100 Un, orçamento em 2 linhas (3 pct + 3 pct).",
      ]);
      expect(comKit([1, "un"], [1, "un"], [1, "un"], [1, "un"], [2, null])).toEqual([
        "Confira a quantidade de Kit de extração: pedido 1 kit, orçamento em 5 linhas (1 un + 1 un + 1 un e mais 2).",
      ]);
    });
  });

  it("ao motor vão só o nome e a quantidade dos itens", () => {
    expect(mensagemOrcamento(ITENS)).toBe(
      "Leia o orçamento em anexo.\n\nItens do pedido:\n1. Ponteira 200 µL | 3 pacotes de 100 Un\n2. Kit de extração | 1 kit",
    );
  });

  it("o formato só usa o que os três motores aceitam", () => {
    const proibidos = /"(minimum|maximum|oneOf|nullable|minItems|maxItems|pattern)"/;
    expect(JSON.stringify(ESQUEMA_ORCAMENTO.schema)).not.toMatch(proibidos);
  });
});

describe("teste da leitura, sem pedido", () => {
  const conferir = (extra: object = {}) =>
    conferirLeitura({ ...LIDO, ...extra }, { fornecedores: CONTEXTO.fornecedores, hoje: CONTEXTO.hoje });
  const valores = (extra: object = {}) => Object.fromEntries(conferir(extra).campos.map(({ rotulo, valor }) => [rotulo, valor]));

  it("mostra o que foi lido, com o fornecedor do documento e o do cadastro", () => {
    expect(valores({ frete: "a_parte", valor_frete: 45 })).toEqual({
      Fornecedor: "SÍNTESE BIOTECNOLOGIA LTDA - ME",
      CNPJ: "12345678000190",
      "No cadastro": "Síntese Biotecnologia",
      "Valor total": expect.stringMatching(/^R\$\s1\.000,00$/),
      Frete: expect.stringMatching(/^À parte: R\$\s45,00$/),
      Desconto: null,
      "Data do orçamento": "20/12/2026",
      "Prazo de entrega": "15 dias corridos",
      "Válido até": "19/01/2027",
      Condições: "28 dias; frete CIF.",
    });
  });

  it("o que não foi achado fica vazio, sem inventar", () => {
    const { campos, itens, avisos } = conferirLeitura({}, { fornecedores: [], hoje: CONTEXTO.hoje });
    expect(campos.every(({ valor }) => valor === null)).toBe(true);
    expect(itens).toEqual([]);
    expect(avisos).toEqual([]);
  });

  it("lista cada item com quantidade e valor", () => {
    expect(conferir().itens).toEqual([
      { descricao: "Ponteira", quantidade: "3 pct", valor: expect.stringMatching(/^R\$\s300,00$/) },
      { descricao: "Kit", quantidade: "1 un", valor: expect.stringMatching(/^R\$\s700,00$/) },
    ]);
  });

  it("sem pedido para comparar, nenhum item é dado como fora do pedido", () => {
    expect(conferir().avisos).toEqual([]);
    expect(conferir({ valor_total: 10000 }).avisos).toHaveLength(1);
  });

  it("outra moeda aparece no valor", () => {
    expect(valores({ moeda: "USD" })["Valor total"]).toBe("1.000,00 USD");
  });
});
