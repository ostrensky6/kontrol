import { normalizarBusca } from "@/lib/busca";
import { formatNumber } from "@/lib/formatters";

/**
 * Quantidade escrita pelo fornecedor (orçamento ou nota) na medida do pedido.
 * O pedido pode ser de "3 pacotes de 100 Un" e o documento trazer 3 PCT, 3 UN ou
 * 300 UN. Quando não dá para saber o que o número conta, a resposta é null: a
 * pessoa confere, o app não supõe.
 */
export type ItemComQuantidade = {
  quantidade: number;
  /** Conteúdo de cada embalagem, quando o pedido é em embalagens. */
  conteudo: number | null;
  /** Unidade do insumo ("Un", "mL") ou a do item escrito à mão ("caixa"). */
  unidade?: string | null;
};
export type LinhaOrcada = { quantidade: number | null; unidade: string | null };

const APELIDOS: Record<string, string> = {
  und: "un", unid: "un", unidade: "un", peca: "un",
  cx: "caixa", cxa: "caixa",
  pct: "pacote", pcte: "pacote", pac: "pacote",
  kt: "kit",
  fr: "frasco", frc: "frasco", fco: "frasco",
  galoe: "galao", gl: "galao",
  sc: "saco", rl: "rolo", tb: "tubo", amp: "ampola", fd: "fardo", emb: "embalagem", embalagen: "embalagem",
  lt: "l", litro: "l", grama: "g", gr: "g", quilo: "kg",
};
const EMBALAGENS = new Set(["caixa", "pacote", "kit", "frasco", "galao", "saco", "rolo", "tubo", "ampola", "fardo", "embalagem", "cartela", "lata", "bobina", "rack"]);

/** "CX", "Caixas" e "cx." viram "caixa". Vazio quando não há unidade. */
export function unidadeNormalizada(unidade: string | null | undefined): string {
  // µ não é letra comum: sem a troca, "µL" viraria "L"
  const limpa = normalizarBusca(unidade ?? "").replace(/[µμ]/g, "u").replace(/[^a-z0-9%]+/g, "");
  const singular = limpa.length > 2 ? limpa.replace(/s$/, "") : limpa;
  return APELIDOS[limpa] ?? APELIDOS[singular] ?? singular;
}

const igual = (a: number, b: number) => Math.abs(a - b) < 0.001;

function naMedidaDoPedido(quantidade: number, unidade: string, item: ItemComQuantidade): number | null {
  if (igual(quantidade, item.quantidade)) return quantidade;
  const doItem = unidadeNormalizada(item.unidade);
  if (!item.conteudo) {
    // pedido na unidade do insumo: "2 cx" não diz quantas unidades são
    const comparavel = !unidade || !doItem || unidade === doItem || (!EMBALAGENS.has(unidade) && !EMBALAGENS.has(doItem));
    return comparavel ? quantidade : null;
  }
  if (igual(quantidade, item.quantidade * item.conteudo)) return item.quantidade;
  if (EMBALAGENS.has(unidade)) return quantidade;
  // "Un" tanto pode ser a embalagem quanto a peça: só vale quando fecha com o pedido
  if (unidade && unidade !== "un" && unidade === doItem) return quantidade / item.conteudo;
  return null;
}

/** Soma as linhas do documento que atendem o mesmo item, na medida do pedido. */
export function quantidadeOrcada(linhas: readonly LinhaOrcada[], item: ItemComQuantidade): number | null {
  if (!linhas.length || linhas.some((linha) => linha.quantidade === null)) return null;
  const somas = new Map<string, number>();
  for (const { quantidade, unidade } of linhas) {
    const chave = unidadeNormalizada(unidade);
    somas.set(chave, (somas.get(chave) ?? 0) + (quantidade ?? 0));
  }
  const unidades = [...somas.keys()].filter(Boolean);
  if (unidades.length <= 1) {
    return naMedidaDoPedido([...somas.values()].reduce((soma, valor) => soma + valor, 0), unidades[0] ?? "", item);
  }
  // unidades diferentes só se somam quando uma é a embalagem e a outra é o conteúdo dela (2 pct + 100 un)
  const [embalagem] = unidades.filter((unidade) => EMBALAGENS.has(unidade));
  const conteudo = unidades.find((unidade) => !EMBALAGENS.has(unidade));
  if (somas.size > 2 || !item.conteudo || !embalagem || !conteudo) return null;
  const total = (somas.get(embalagem) ?? 0) + (somas.get(conteudo) ?? 0) / item.conteudo;
  return conteudo === unidadeNormalizada(item.unidade) || igual(total, item.quantidade) ? total : null;
}

export function mesmaQuantidade(quantidade: number | null, item: ItemComQuantidade): boolean {
  return quantidade !== null && igual(quantidade, item.quantidade);
}

/** "2 pct", "2 cx + 50 un": como o fornecedor escreveu. Linhas da mesma unidade aparecem somadas. */
export function quantidadeEscrita(linhas: readonly LinhaOrcada[]): string {
  const somas = new Map<string, { quantidade: number; unidade: string }>();
  for (const { quantidade, unidade } of linhas) {
    if (quantidade === null) continue;
    const chave = unidadeNormalizada(unidade);
    const soma = somas.get(chave) ?? { quantidade: 0, unidade: unidade ?? "" };
    somas.set(chave, { ...soma, quantidade: soma.quantidade + quantidade });
  }
  return [...somas.values()].map((soma) => `${formatNumber(soma.quantidade)} ${soma.unidade}`.trim()).join(" + ");
}
