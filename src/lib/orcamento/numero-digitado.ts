/**
 * Número digitado em formulário, em português ("1.234,56") ou como o campo
 * numérico do navegador manda ("1234.56"). `undefined` quer dizer que o texto
 * não é número: quem chama recusa, em vez de gravar zero sem avisar.
 */
export function numeroDigitado(valor: FormDataEntryValue | null | undefined): number | null | undefined {
  const bruto = String(valor ?? "").replace(/R\$|%|\s/g, "");
  if (!bruto) return null;
  const normalizado = bruto.includes(",") ? bruto.replace(/\./g, "").replace(",", ".") : bruto;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalizado)) return undefined;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : undefined;
}

/** Validade de uma proposta: dias inteiros, de 1 a 365. */
export const VALIDADE_MAXIMA_DIAS = 365;

export function validadeDigitada(valor: FormDataEntryValue | null | undefined, padrao = 30): number | { erro: string } {
  const numero = numeroDigitado(valor);
  if (numero === null) return padrao;
  if (numero === undefined || !Number.isInteger(numero) || numero < 1 || numero > VALIDADE_MAXIMA_DIAS) {
    return { erro: `A validade deve ser um número inteiro de dias, de 1 a ${VALIDADE_MAXIMA_DIAS}.` };
  }
  return numero;
}
