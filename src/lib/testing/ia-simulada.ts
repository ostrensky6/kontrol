/** Respostas fixas da IA para os testes de tela (PLAYWRIGHT_MOCK_SUPABASE=1). Nada sai do computador. */
const RESPOSTAS: Record<string, unknown> = {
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
