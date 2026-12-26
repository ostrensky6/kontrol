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

/** Arquivo com "ilegivel" no nome volta sem nenhum dado. */
export function respostaSimulada(esquema?: string, arquivo?: string): string {
  if (!esquema) return "ok";
  return JSON.stringify(arquivo?.includes("ilegivel") ? {} : (RESPOSTAS[esquema] ?? {}));
}
