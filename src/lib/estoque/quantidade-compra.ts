import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { formatNumber } from "@/lib/formatters";

/**
 * Quantidade de um item de compra ou pedido interno (migration 0123): em
 * embalagens fechadas ("embalagem"), com o conteúdo de cada uma, ou na unidade
 * física do cadastro ("unidade", itens anteriores à compra em embalagens).
 *
 * O nome da embalagem (pacote, caixa, kit, frasco...) vem do cadastro do
 * insumo (`tipo_embalagem`, 0192). Sem tipo, o texto é "embalagem".
 */
export type ItemQuantidade = {
  quantidade: number | string | null;
  quantidade_em?: string | null;
  conteudo_embalagem?: number | string | null;
};

export function emFrascos(item: Pick<ItemQuantidade, "quantidade_em">) {
  return item.quantidade_em === "embalagem";
}

/** O insumo do item: só a unidade (texto) ou o cadastro com o tipo de embalagem. */
export type InsumoDaQuantidade =
  | string
  | null
  | undefined
  | { unidade?: string | null; tipo_embalagem?: string | null };

/** "3 pacotes de 100 Un" · "1 frasco de 500 mL" · "3 embalagens de 100 mL" (sem tipo) · "300 mL" · "3". */
export function rotuloQuantidadeItem(
  item: ItemQuantidade,
  insumo: InsumoDaQuantidade,
  quantidade: number | string | null = item.quantidade,
) {
  const qtd = Number(quantidade ?? 0);
  const unidade = typeof insumo === "string" ? insumo : insumo?.unidade;
  const tipo = typeof insumo === "string" ? null : insumo?.tipo_embalagem;
  const unidadeFisica = (unidade ?? "").trim();
  if (emFrascos(item)) {
    const conteudo = Number(item.conteudo_embalagem ?? 0);
    const volume = conteudo > 0 ? ` de ${formatNumber(conteudo)}${unidadeFisica ? ` ${unidadeFisica}` : ""}` : "";
    return `${formatNumber(qtd)} ${nomeEmbalagem(tipo, qtd)}${volume}`;
  }
  return `${formatNumber(qtd)}${unidadeFisica ? ` ${unidadeFisica}` : ""}`;
}
