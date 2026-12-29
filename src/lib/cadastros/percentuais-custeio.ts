/**
 * Ajuste rápido das porcentagens que entram no custo da hora: dedicação dos
 * técnicos e parte compensada do overhead. Regras puras, usadas na tela e na ação.
 */
export const PERCENTUAIS_CUSTEIO = {
  tecnicos: { tabela: "tecnicos", coluna: "percentual_dedicado", rotulo: "% dedicado" },
  overhead: { tabela: "overhead", coluna: "percentual_compensada", rotulo: "% compensada" },
} as const;

export type CadastroComPercentual = keyof typeof PERCENTUAIS_CUSTEIO;

export function temPercentualCusteio(slug: string): slug is CadastroComPercentual {
  return Object.hasOwn(PERCENTUAIS_CUSTEIO, slug);
}

export type MudancaPercentual = { id: number; antes: number; depois: number };

const numero = (valor: FormDataEntryValue | null) => {
  const texto = String(valor ?? "").trim().replace(",", ".");
  return texto === "" ? NaN : Number(texto);
};

/** Lê `pct_<id>` e `antes_<id>`; devolve só o que mudou e os campos com erro. */
export function lerPercentuais(formData: FormData): { mudancas: MudancaPercentual[]; erros: Record<string, string> } {
  const mudancas: MudancaPercentual[] = [];
  const erros: Record<string, string> = {};
  for (const [campo, valor] of formData.entries()) {
    const id = Number(/^pct_(\d+)$/.exec(campo)?.[1]);
    if (!id) continue;
    const depois = numero(valor);
    const antes = numero(formData.get(`antes_${id}`));
    if (!Number.isFinite(depois) || depois < 0 || depois > 100) erros[campo] = "Informe de 0 a 100.";
    else if (Number.isFinite(antes) && antes !== depois) mudancas.push({ id, antes, depois });
  }
  return { mudancas, erros };
}

/** base = custo da hora cheia (custo do mês ÷ horas do mês) */
export type LinhaPercentual = { id: number; base: number; percentual: number };

/** Custo por hora que entra nas análises, com as porcentagens digitadas (as demais ficam como estão). */
export function custoHoraCompensado(linhas: LinhaPercentual[], digitadas: Record<number, number> = {}): number {
  return linhas.reduce((soma, linha) => soma + (linha.base * (digitadas[linha.id] ?? linha.percentual)) / 100, 0);
}

/**
 * Porcentagem maior que zero e de até 1% quase sempre é fração escrita no lugar
 * da porcentagem (0,5 querendo dizer metade); o custo sai cem vezes menor.
 */
export function percentuaisSuspeitos(linhas: { percentual: number }[]): number {
  return linhas.filter((linha) => linha.percentual > 0 && linha.percentual <= 1).length;
}
