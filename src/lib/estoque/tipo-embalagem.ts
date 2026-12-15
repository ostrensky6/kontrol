/**
 * Tipo de embalagem do insumo (0192, relatório de 14/12/2026): pacote, caixa,
 * kit, frasco... Antes o app escrevia "frasco" para tudo que é contado em
 * embalagens fechadas, mesmo um pacote de microtubos.
 *
 * O cadastro guarda a chave (`insumos.tipo_embalagem`). Sem tipo informado, o
 * texto é o neutro "embalagem", que nunca está errado. A função do banco
 * `public.rotulo_tipo_embalagem` devolve os mesmos textos no saldo
 * ("pacote(s) de 200 Un").
 */
export const TIPOS_EMBALAGEM = [
  { valor: "frasco", singular: "frasco", plural: "frascos", rotulo: "Frasco" },
  { valor: "pacote", singular: "pacote", plural: "pacotes", rotulo: "Pacote" },
  { valor: "caixa", singular: "caixa", plural: "caixas", rotulo: "Caixa" },
  { valor: "kit", singular: "kit", plural: "kits", rotulo: "Kit" },
  { valor: "unidade", singular: "unidade", plural: "unidades", rotulo: "Unidade" },
  { valor: "galao", singular: "galão", plural: "galões", rotulo: "Galão" },
  { valor: "saco", singular: "saco", plural: "sacos", rotulo: "Saco" },
  { valor: "rolo", singular: "rolo", plural: "rolos", rotulo: "Rolo" },
  { valor: "tubo", singular: "tubo", plural: "tubos", rotulo: "Tubo" },
  { valor: "ampola", singular: "ampola", plural: "ampolas", rotulo: "Ampola" },
  { valor: "fardo", singular: "fardo", plural: "fardos", rotulo: "Fardo" },
  { valor: "cartela", singular: "cartela", plural: "cartelas", rotulo: "Cartela" },
  { valor: "lata", singular: "lata", plural: "latas", rotulo: "Lata" },
] as const;

export type TipoEmbalagem = (typeof TIPOS_EMBALAGEM)[number]["valor"];

const POR_VALOR = new Map<string, (typeof TIPOS_EMBALAGEM)[number]>(TIPOS_EMBALAGEM.map((tipo) => [tipo.valor, tipo]));

/** Opções do seletor do cadastro e da planilha. */
export const OPCOES_TIPO_EMBALAGEM = TIPOS_EMBALAGEM.map((tipo) => ({ value: tipo.valor, label: tipo.rotulo }));

export function tipoEmbalagemValido(valor: unknown): valor is TipoEmbalagem {
  return typeof valor === "string" && POR_VALOR.has(valor);
}

/** "pacote" · "pacotes"; sem tipo: "embalagem" · "embalagens". */
export function nomeEmbalagem(tipo: string | null | undefined, quantidade: number | null | undefined = 1): string {
  const plural = Number(quantidade) !== 1;
  const item = tipo ? POR_VALOR.get(tipo) : undefined;
  if (!item) return plural ? "embalagens" : "embalagem";
  return plural ? item.plural : item.singular;
}

/** "pacote(s)" · "galão(ões)"; sem tipo: "embalagem(ns)". Para rótulos em que a quantidade varia. */
export function nomeEmbalagemVariavel(tipo: string | null | undefined): string {
  const item = tipo ? POR_VALOR.get(tipo) : undefined;
  if (!item) return "embalagem(ns)";
  if (item.valor === "galao") return "galão(ões)";
  return `${item.singular}(s)`;
}

/** "pacote(s) de 200 Un" (a mesma unidade do saldo no banco); sem conteúdo, só "pacote(s)". */
export function unidadeEmEmbalagens(
  tipo: string | null | undefined,
  conteudo: number | string | null | undefined,
  unidade: string | null | undefined,
): string {
  const base = nomeEmbalagemVariavel(tipo);
  if (conteudo == null || conteudo === "" || !(Number(conteudo) > 0)) return base;
  return `${base} de ${String(conteudo)} ${unidade ?? ""}`.trimEnd();
}

/** Nome do tipo com inicial maiúscula ("Pacote"); sem tipo: "Embalagem". */
export function rotuloTipoEmbalagem(tipo: string | null | undefined): string {
  return (tipo ? POR_VALOR.get(tipo)?.rotulo : undefined) ?? "Embalagem";
}

/** "Pacotes" · "Caixa" · "Embalagens" (sem tipo): o nome com inicial maiúscula, para rótulo de campo. */
export function nomeEmbalagemMaiusculo(tipo: string | null | undefined, quantidade: number | null | undefined = 2): string {
  const nome = nomeEmbalagem(tipo, quantidade);
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}
