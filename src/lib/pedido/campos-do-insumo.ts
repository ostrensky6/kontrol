import type { PedidoItemCatalogo } from "@/components/pedido/PedidoItemCamposAssistidos";
import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { marcaComCodigo } from "@/lib/pedido/codigo-fabricante";
import type { CampoItemNovoPedido } from "@/lib/pedido/itens-novo-pedido";

type CampoDoInsumo = Extract<
  CampoItemNovoPedido,
  "insumo_id" | "especificacao" | "unidade" | "modelo" | "volume" | "fornecedor_sugerido" | "orcamento_previo"
>;

/** O que o item do pedido recebe do cadastro quando o insumo é escolhido. */
export function camposDoInsumo(insumo: PedidoItemCatalogo): Record<CampoDoInsumo, string> {
  const comuns = {
    insumo_id: String(insumo.id),
    especificacao: insumo.especificacao ?? insumo.nomeItem ?? "",
    // Com código do fabricante, o item leva marca e código: quem cota e quem
    // recebe confere o produto exato, não só o nome.
    modelo: insumo.codigoFabricante ? marcaComCodigo(insumo.fabricante, insumo.codigoFabricante) : (insumo.modelos?.[0] ?? ""),
    fornecedor_sugerido: insumo.fornecedores?.[0] ?? "",
  };
  if (insumo.emFrascos) {
    // O banco grava o item em embalagens fechadas; quantidade e preço seguem a embalagem,
    // com o nome que o cadastro do insumo dá a ela (pacote, caixa, frasco...).
    return {
      ...comuns,
      unidade: nomeEmbalagem(insumo.tipoEmbalagem, 1),
      volume: `${insumo.conteudoEmbalagem} ${insumo.unidade}`,
      orcamento_previo: String(insumo.custoEmbalagem ?? ""),
    };
  }
  return {
    ...comuns,
    unidade: insumo.unidade ?? insumo.unidades?.[0] ?? "",
    volume: insumo.volumes?.[0] ?? "",
    orcamento_previo: String(insumo.custoUnitario ?? ""),
  };
}
