import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { inteiroLido, listaLida, numeroLido, textoLido } from "@/lib/ia/esquema";
import type { ItemPedidoParaLeitura } from "@/lib/pedido/leitura-orcamento";
import { quantidadeOrcada } from "@/lib/pedido/quantidade-orcada";

/**
 * Linhas de um documento do fornecedor (orçamento ou nota) ligadas aos itens do
 * pedido. A IA copia as linhas e aponta o item; as contas são daqui.
 */
export type ItemComparado = ItemPedidoParaLeitura & { id: number; tipoEmbalagem?: string | null };

export type LinhaLida = {
  descricao: string | null;
  quantidade: number | null;
  unidade: string | null;
  valor: number | null;
  itemId: number | null;
  diferenca: string | null;
};

export const positivo = (valor: unknown) => {
  const lido = numeroLido(valor);
  return lido !== null && lido > 0 ? lido : null;
};

const linhaLida = (linha: Record<string, unknown>, valor: unknown, itemId: number | null): LinhaLida => ({
  descricao: textoLido(linha.descricao, 160),
  quantidade: positivo(linha.quantidade),
  unidade: textoLido(linha.unidade, 20),
  valor: positivo(valor),
  itemId,
  diferenca: textoLido(linha.diferenca, 160),
});

/** Da resposta do motor. O número do item vira o id: a ordem da lista pode mudar. */
export function linhasDoMotor(linhas: unknown, itens: readonly { id: number }[]): LinhaLida[] {
  return listaLida(linhas).map((linha) => linhaLida(linha, linha.valor_total, itens[(inteiroLido(linha.item_do_pedido) ?? 0) - 1]?.id ?? null));
}

/** Do banco. */
export function linhasGuardadas(linhas: unknown): LinhaLida[] {
  return listaLida(linhas).map((linha) => linhaLida(linha, linha.valor, inteiroLido(linha.itemId)));
}

/** Falta ler: sem leitura guardada, ou entrou item no pedido depois dela. */
export function precisaLer(leitura: { itens: number[] } | null | undefined, itens: readonly { id: number }[]): boolean {
  return !leitura || itens.some((item) => !leitura.itens.includes(item.id));
}

/** O que o documento traz para um item do pedido, com o preço na medida do pedido. */
export function apurarItem(linhas: readonly LinhaLida[], item: ItemComparado) {
  const achadas = linhas.filter((linha) => linha.itemId === item.id);
  const valor = achadas.length && achadas.every((linha) => linha.valor !== null) ? achadas.reduce((soma, linha) => soma + (linha.valor ?? 0), 0) : null;
  const quantidade = quantidadeOrcada(achadas, item);
  return { achadas, valor, quantidade, unitario: valor !== null && quantidade ? valor / quantidade : null };
}

/** "pacote", "caixa", "mL": o que uma unidade do pedido é. */
export function medidaDoItem(item: ItemComparado): string {
  return item.conteudo ? nomeEmbalagem(item.tipoEmbalagem, 1) : (item.unidade ?? "").trim() || "unidade";
}

/** Diferenças apontadas pela leitura, com a primeira letra maiúscula. */
export function diferencasDasLinhas(linhas: readonly LinhaLida[]): string[] {
  return linhas.flatMap(({ diferenca }) => (diferenca ? [diferenca.charAt(0).toUpperCase() + diferenca.slice(1)] : []));
}
