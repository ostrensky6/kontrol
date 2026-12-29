/** Respostas fixas da IA para os testes de tela (PLAYWRIGHT_MOCK_SUPABASE=1). Nada sai do computador. */
const RESPOSTAS: Record<string, unknown> = {
  insumo: {
    nome: "Ponteira com filtro 200 µL estéril",
    marca: "Marca E2E",
    codigo: "PF-200-E2E",
    categoria: "Plástico",
    tipo_embalagem: "pacote",
    quantidade_embalagem: 960,
    unidade: "un",
    duvida: "O rótulo não informa se é livre de DNase e RNase.",
  },
  textos_termo: {
    descricao: "Ponteira com filtro para micropipeta de 200 µL.",
    justificativa: "Evita a contaminação cruzada entre amostras.",
    especificacoes: "Com filtro.\nEstéril.",
    criterios: ["1) Embalagem íntegra.", "2) Conferência da quantidade."],
    a_confirmar: ["se é livre de DNase e RNase"],
  },
  itens_pedido: {
    itens: [
      { trecho: "2 kits de extração", insumo_id: 900, nome: "Kit de extração", tipo: "material", quantidade: 2, unidade: "kits", marca: null, codigo: null, duvida: null },
      { trecho: "luva nitrílica P", insumo_id: null, nome: "Luva nitrílica P", tipo: "material", quantidade: null, unidade: "caixa", marca: null, codigo: null, duvida: "Não diz se é com ou sem pó." },
    ],
  },
  rotulo: {
    lote: "LT-2027-E2E",
    validade: "2099-06",
    fabricacao: "2026-05",
    produto: "Mix PCR",
    codigo: null,
    conteudo: null,
    unidade: null,
    mesmo_produto: "sim",
    duvida: null,
  },
  nota_fiscal: {
    documento: "nota_fiscal",
    emitente: { nome: "Loja Beta E2E Ltda", cnpj: null },
    numero: "321",
    chave: null,
    data_emissao: "2026-12-20",
    valor_total: 170,
    itens: [{ descricao: "Kit de extração", quantidade: 1, unidade: "kit", valor_total: 170, item_do_pedido: 1, diferenca: null }],
  },
  insumos_duplicados: {
    pares: [
      { a: 2, b: 1, motivo: "nome escrito de outro jeito" },
      { a: 1, b: 9999, motivo: "insumo que não existe" },
    ],
  },
  rascunho_proposta: {
    apresentacao: "Serão analisadas as amostras para identificar os grupos de bactérias presentes, a partir do DNA extraído de cada uma.",
    etapas: ["Recebimento e conferência das amostras.", "Extração do DNA.", "Sequenciamento e identificação dos grupos."],
    entrega: "Ao final, é entregue o relatório técnico com os resultados.",
  },
  prioridade_reposicao: {
    resumo: "Comece pelo primeiro item da lista, que tem o prazo mais curto. O que está perto de vencer deve sair antes dos outros lotes.",
  },
  resumo_projeto: {
    resumo: "O projeto está no começo do prazo. O que já foi pedido ainda cabe no custo previsto, e não há pedido parado.",
  },
  orcamento_fornecedor: {
    fornecedor: { nome: "Loja Delta E2E Ltda", cnpj: "12.345.678/0001-90" },
    moeda: "BRL",
    valor_total: 1234.56,
    frete: "a_parte",
    valor_frete: 45,
    desconto: null,
    prazo_entrega: 10,
    unidade_prazo: "dias_uteis",
    data_emissao: "2099-12-01",
    validade_data: null,
    validade_dias: 30,
    condicoes: "Pagamento em 28 dias; frete FOB.",
    itens: [{ descricao: "Item orçado", quantidade: 1, unidade: "cx", valor_total: 1234.56, item_do_pedido: 1, diferenca: null }],
  },
};

/** Orçamentos dos três fornecedores dos testes: completo, com frete à parte e sem o item do pedido. */
const itemOrcado = (campos: object) => ({ descricao: "Kit de extração", quantidade: 2, unidade: "kit", valor_total: null, item_do_pedido: 1, diferenca: null, ...campos });
const POR_FORNECEDOR: [string, object][] = [
  ["Loja Alfa", { valor_total: 120, frete: "nao_informado", valor_frete: null, itens: [itemOrcado({ descricao: "Pipeta", valor_total: 120, item_do_pedido: null })] }],
  ["Loja Beta", { valor_total: 150, frete: "a_parte", valor_frete: 45, itens: [itemOrcado({ valor_total: 150, diferenca: "marca diferente" })] }],
  ["Loja Gama", { valor_total: 180, frete: "incluso", valor_frete: null, itens: [itemOrcado({ valor_total: 180 })] }],
];

/** Perguntas dos testes da busca do topo. O resto volta como assunto desconhecido. */
const POR_PERGUNTA: [RegExp, object][] = [
  [/vence/i, { assunto: "validade", ate: "2099-12-31" }],
  [/acabando/i, { assunto: "repor" }],
  [/quanto temos de/i, { assunto: "saldo", termo: "kits extração" }],
  [/pedido/i, { assunto: "pedidos", situacao: "todos" }],
  [/^pergunta: como/im, { assunto: "ajuda", secao_ajuda: "estoque.1" }],
];

/** Arquivo com "ilegivel" no nome volta sem nenhum dado. */
export function respostaSimulada(esquema?: string, arquivo?: string, mensagem = ""): string {
  if (esquema === "pergunta") {
    const pergunta = mensagem.slice(mensagem.lastIndexOf("Pergunta: "));
    return JSON.stringify(POR_PERGUNTA.find(([padrao]) => padrao.test(pergunta))?.[1] ?? { assunto: "outro" });
  }
  if (!esquema) return "ok";
  if (arquivo?.includes("ilegivel")) return "{}";
  const resposta = RESPOSTAS[esquema] ?? {};
  const doFornecedor = esquema === "orcamento_fornecedor" && POR_FORNECEDOR.find(([nome]) => arquivo?.includes(nome));
  return JSON.stringify(doFornecedor ? { ...resposta, ...doFornecedor[1] } : resposta);
}
