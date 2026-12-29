const UNIDADES = [
  "", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos",
];

function ate999(n: number): string {
  if (n === 100) return "cem";
  const resto = n % 100;
  const partes = [CENTENAS[Math.floor(n / 100)]];
  if (resto < 20) partes.push(UNIDADES[resto]);
  else partes.push(DEZENAS[Math.floor(resto / 10)], UNIDADES[resto % 10]);
  return partes.filter(Boolean).join(" e ");
}

/** "e" só antes do último grupo, quando ele é menor que cem ou centena redonda (mil e cem; mil duzentos e dez). */
function inteiroPorExtenso(n: number): string {
  const milhoes = Math.floor(n / 1_000_000);
  const milhares = Math.floor((n % 1_000_000) / 1000);
  const unidades = n % 1000;
  const grupos = [
    { valor: milhoes, texto: milhoes === 1 ? "um milhão" : `${ate999(milhoes)} milhões` },
    { valor: milhares, texto: milhares === 1 ? "mil" : `${ate999(milhares)} mil` },
    { valor: unidades, texto: ate999(unidades) },
  ].filter((g) => g.valor > 0);
  return grupos
    .map((g, i) => (i > 0 && i === grupos.length - 1 && (g.valor < 100 || g.valor % 100 === 0) ? `e ${g.texto}` : g.texto))
    .join(" ");
}

/** Valor em reais por extenso, para documentos. Negativo ou acima de 999 milhões volta null: o documento sai só com o número. */
export function valorPorExtenso(valor: number): string | null {
  const centavosTotais = Math.round(Number(valor) * 100);
  if (!Number.isFinite(centavosTotais) || centavosTotais < 0 || centavosTotais >= 100_000_000_000) return null;
  const reais = Math.floor(centavosTotais / 100);
  const centavos = centavosTotais % 100;
  const partes: string[] = [];
  if (reais > 0) {
    const de = reais >= 1_000_000 && reais % 1_000_000 === 0 ? "de " : "";
    partes.push(`${inteiroPorExtenso(reais)} ${de}${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) partes.push(`${ate999(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  return partes.length ? partes.join(" e ") : "zero reais";
}
