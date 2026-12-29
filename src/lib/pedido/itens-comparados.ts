import { rotuloQuantidadeItem } from "@/lib/estoque/quantidade-compra";
import type { ItemComparado } from "@/lib/pedido/comparar-orcamentos";

type ItemDoPedido = {
  id: number;
  especificacao: string | null;
  quantidade: number | string | null;
  quantidade_em?: string | null;
  conteudo_embalagem?: number | string | null;
  unidade: string | null;
  insumos?: { especificacao?: string | null; unidade?: string | null; tipo_embalagem?: string | null } | null;
};

/** Itens do pedido como a leitura e a comparação usam: nome, quantidade e embalagem, sem preço nem observação. */
export function itensParaComparar(itens: readonly ItemDoPedido[]): ItemComparado[] {
  return itens.map((item) => ({
    id: item.id,
    nome: (item.insumos?.especificacao ?? item.especificacao ?? "").trim(),
    quantidade: Number(item.quantidade ?? 0),
    conteudo: item.quantidade_em === "embalagem" ? Number(item.conteudo_embalagem) || null : null,
    unidade: item.insumos?.unidade ?? item.unidade,
    tipoEmbalagem: item.insumos?.tipo_embalagem ?? null,
    rotulo: rotuloQuantidadeItem(item, item.insumos ?? item.unidade),
  }));
}
