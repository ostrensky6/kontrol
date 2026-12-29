import { contemBuscaEm } from "@/lib/busca";

/**
 * Busca da tela de Etiquetas (relatório de 14/12/2026): cada palavra digitada
 * precisa aparecer em algum dos textos da etiqueta (nome, código, lote, ID).
 * Sem acento e sem diferença de maiúsculas; busca vazia mostra tudo.
 */
export function etiquetaCasaBusca(textos: Array<string | number | null | undefined>, busca: string | null | undefined): boolean {
  return contemBuscaEm(textos, busca);
}

/** Texto da busca que veio na URL: uma linha só, sem espaços nas pontas e com tamanho limitado. */
export function textoBuscaEtiquetas(valor: string | string[] | undefined): string {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return (bruto ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}
