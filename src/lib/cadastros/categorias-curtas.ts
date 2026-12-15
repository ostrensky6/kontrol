/**
 * Categorias curtas do insumo (campo "Natureza/Rubrica", coluna nome_item).
 *
 * Relatório de 14/12/2026 (Rafaela) e áudios de 15/12: o campo era texto
 * livre, cada pessoa escrevia de um jeito e, na compra, o insumo só aparecia
 * para quem procurasse exatamente aquela grafia. A lista passou a ser fixa
 * (confirmada por Antonio em 15/12/2026); é a mesma da planilha padronizada
 * de 24/11.
 *
 * A migration 0193 liga os insumos já cadastrados a esta lista com as mesmas
 * grafias de `APELIDOS_CATEGORIA_CURTA`. O que não casar fica como está, e o
 * formulário mostra o valor antigo como "fora da lista" até alguém trocar.
 */
export const CATEGORIAS_CURTAS = [
  "Consumíveis",
  "Reagente molecular",
  "Reagente de uso geral",
  "Plástico",
  "EPI",
  "Produto de limpeza",
  "Exclusivos",
] as const;

export type CategoriaCurta = (typeof CATEGORIAS_CURTAS)[number];

/** Grafias que a equipe já usou (sem acento, em minúsculas) → categoria da lista. */
export const APELIDOS_CATEGORIA_CURTA: [string, CategoriaCurta][] = [
  ["consumivel", "Consumíveis"],
  ["consumiveis", "Consumíveis"],
  ["material de consumo", "Consumíveis"],
  ["reagente molecular", "Reagente molecular"],
  ["reagentes moleculares", "Reagente molecular"],
  ["reagente de biologia molecular", "Reagente molecular"],
  ["reagentes de biologia molecular", "Reagente molecular"],
  ["biologia molecular", "Reagente molecular"],
  ["reagente de uso geral", "Reagente de uso geral"],
  ["reagentes de uso geral", "Reagente de uso geral"],
  ["reagente uso geral", "Reagente de uso geral"],
  ["reagente geral", "Reagente de uso geral"],
  ["reagentes gerais", "Reagente de uso geral"],
  ["uso geral", "Reagente de uso geral"],
  ["plastico", "Plástico"],
  ["plasticos", "Plástico"],
  ["epi", "EPI"],
  ["epis", "EPI"],
  ["equipamento de protecao individual", "EPI"],
  ["equipamentos de protecao individual", "EPI"],
  ["produto de limpeza", "Produto de limpeza"],
  ["produtos de limpeza", "Produto de limpeza"],
  ["material de limpeza", "Produto de limpeza"],
  ["limpeza", "Produto de limpeza"],
  ["exclusivo", "Exclusivos"],
  ["exclusivos", "Exclusivos"],
];

function chave(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const POR_CHAVE = new Map<string, CategoriaCurta>([
  ...CATEGORIAS_CURTAS.map((categoria) => [chave(categoria), categoria] as [string, CategoriaCurta]),
  ...APELIDOS_CATEGORIA_CURTA.map(([apelido, categoria]) => [chave(apelido), categoria] as [string, CategoriaCurta]),
]);

/** A categoria da lista para o texto informado (aceita as grafias conhecidas); null quando não casa. */
export function categoriaCurtaDaLista(valor: unknown): CategoriaCurta | null {
  return POR_CHAVE.get(chave(valor)) ?? null;
}

/** O texto é exatamente uma das categorias da lista. */
export function ehCategoriaCurta(valor: unknown): valor is CategoriaCurta {
  return typeof valor === "string" && (CATEGORIAS_CURTAS as readonly string[]).includes(valor);
}

/** Valor do filtro para o insumo sem categoria ou com categoria antiga, fora da lista. */
export const FORA_DA_LISTA_CATEGORIA_CURTA = "__fora_da_lista__";
export const ROTULO_FORA_DA_LISTA_CATEGORIA_CURTA = "Sem categoria da lista";

/**
 * Opções do filtro por categoria (pedido de compra): sempre as categorias da
 * lista, na ordem da lista. "Sem categoria da lista" só entra quando existe
 * insumo nessa situação, para ele não sumir do filtro.
 */
export function opcoesFiltroCategoriaCurta(valores: Iterable<unknown>): { value: string; label: string }[] {
  const opcoes: { value: string; label: string }[] = CATEGORIAS_CURTAS.map((categoria) => ({
    value: categoria,
    label: categoria,
  }));
  for (const valor of valores) {
    if (categoriaCurtaDaLista(valor) == null) {
      opcoes.push({ value: FORA_DA_LISTA_CATEGORIA_CURTA, label: ROTULO_FORA_DA_LISTA_CATEGORIA_CURTA });
      break;
    }
  }
  return opcoes;
}

/** O insumo (pela categoria gravada) entra no filtro escolhido; filtro vazio aceita todos. */
export function atendeFiltroCategoriaCurta(valor: unknown, filtro: string): boolean {
  if (!filtro) return true;
  const categoria = categoriaCurtaDaLista(valor);
  if (filtro === FORA_DA_LISTA_CATEGORIA_CURTA) return categoria == null;
  return categoria === filtro;
}
