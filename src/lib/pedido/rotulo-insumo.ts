import { categoriaCurtaDaLista } from "@/lib/cadastros/categorias-curtas";
import { marcaComCodigo, rotuloCodigoFabricante } from "@/lib/pedido/codigo-fabricante";

type InsumoParaRotulo = {
  id: number;
  especificacao: string | null;
  nomeItem?: string | null;
  tipoInsumo?: string | null;
  fabricante?: string | null;
  codigoFabricante?: string | null;
  sinonimos?: string[];
};

function nomeDoInsumo(insumo: InsumoParaRotulo) {
  return insumo.especificacao ?? insumo.nomeItem ?? `Insumo #${insumo.id}`;
}

/**
 * Opção da lista de insumos do pedido: "item · marca · cód. X". A marca vem
 * antes do código porque quem solicita reconhece o produto por ela (pedido da
 * Sandra, 29/12/2026); o código continua para quem compra.
 */
export function rotuloInsumoNaLista(insumo: InsumoParaRotulo): string {
  return [nomeDoInsumo(insumo), marcaComCodigo(insumo.fabricante, insumo.codigoFabricante)].filter(Boolean).join(" · ");
}

/**
 * Sugestão do campo de busca. O navegador procura o que foi digitado dentro
 * deste texto, então tudo o que deve achar o insumo entra aqui: nome, marca,
 * código do fabricante, tipo, categoria e nomes equivalentes ("tip" acha
 * "ponteira").
 */
export function rotuloInsumoNaBusca(insumo: InsumoParaRotulo): string {
  const partes = [
    nomeDoInsumo(insumo),
    insumo.fabricante,
    rotuloCodigoFabricante(insumo.codigoFabricante),
    insumo.tipoInsumo,
    categoriaCurtaDaLista(insumo.nomeItem) ?? insumo.nomeItem,
  ].map((parte) => String(parte ?? "").trim());
  const base = [...new Set(partes.filter(Boolean))].join(" | ");
  return insumo.sinonimos?.length ? `${base} | também: ${insumo.sinonimos.join(", ")}` : base;
}
