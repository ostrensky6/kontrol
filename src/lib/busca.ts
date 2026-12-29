/**
 * Busca de texto única do app: sem acento, sem diferença de maiúsculas e com as
 * palavras em qualquer ordem, para "Ácido" achar "acido" e "ponteira kasvi"
 * achar "Ponteira 200 µL com filtro Kasvi" em qualquer lista (painel de
 * insumos, tabelas genéricas, cadastros e seletores).
 */
export function normalizarBusca(valor: unknown): string {
  if (valor == null || typeof valor === "object") return "";
  return String(valor).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** As palavras digitadas, já normalizadas; busca vazia não tem palavras. */
export function palavrasDaBusca(termo: unknown): string[] {
  return normalizarBusca(termo).split(/\s+/).filter(Boolean);
}

/** `alvo` tem todas as palavras de `termo`, em qualquer ordem. Termo vazio casa com tudo. */
export function contemBusca(alvo: unknown, termo: unknown): boolean {
  return contemBuscaEm([alvo], termo);
}

/** Cada palavra de `termo` aparece em algum dos `textos` (nome, marca, código…). */
export function contemBuscaEm(textos: readonly unknown[], termo: unknown): boolean {
  const palavras = palavrasDaBusca(termo);
  if (palavras.length === 0) return true;
  const alvo = textoDeBusca(textos);
  return palavras.every((palavra) => alvo.includes(palavra));
}

function textoDeBusca(textos: readonly unknown[]): string {
  return textos.map(normalizarBusca).filter(Boolean).join(" ");
}

/**
 * Busca nas linhas de uma tabela: junta os textos da linha uma vez só e guarda,
 * para não refazer a conta em cada coluna e a cada letra digitada.
 */
export function buscaPorLinha<Linha extends object>(textos: (linha: Linha) => readonly unknown[]) {
  const guardados = new WeakMap<Linha, string>();
  return (linha: Linha, termo: unknown): boolean => {
    const palavras = palavrasDaBusca(termo);
    if (palavras.length === 0) return true;
    let alvo = guardados.get(linha);
    if (alvo === undefined) {
      alvo = textoDeBusca(textos(linha));
      guardados.set(linha, alvo);
    }
    const texto = alvo;
    return palavras.every((palavra) => texto.includes(palavra));
  };
}
