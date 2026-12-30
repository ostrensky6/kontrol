/**
 * Número com o nome no singular ou no plural: "1 registro", "3 registros".
 * No lugar do "registro(s)" entre parênteses, que deixa a frase com cara de
 * formulário (rodada 11).
 */
export function quantos(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** "item(ns)" → "itens", "seleção(ões)" → "seleções", "amostra(s)" → "amostras". */
const PLURAL_ENTRE_PARENTESES: readonly [RegExp, string][] = [
  [/m\(ns\)$/, "ns"],
  [/ão\(ões\)$/, "ões"],
  [/ês\(es\)$/, "eses"],
  [/l\((?:is|ais)\)$/, "is"],
  [/\((s|es)\)$/, "$1"],
];

/** Número seguido de palavras com o plural entre parênteses: "1 item(ns) contado(s)". */
const CONTAGEM = /(?<![\d.,])(\d[\d.,]*)((?: \p{L}+\((?:s|es|ns|ões|is|ais)\))+)/gu;

/**
 * Mensagens que vêm prontas do banco trazem "1 item(ns) contado(s)". Com o
 * número na frente dá para escrever certo: "1 item contado", "3 itens contados".
 */
export function acertarPlurais(texto: string): string {
  return texto.replace(CONTAGEM, (_, numero: string, palavras: string) => {
    const um = /^1(?:,0+|\.0{1,2})?$/.test(numero);
    const certas = palavras
      .trim()
      .split(" ")
      .map((palavra) => {
        if (um) return palavra.replace(/\([^)]*\)$/, "");
        const regra = PLURAL_ENTRE_PARENTESES.find(([fim]) => fim.test(palavra));
        return regra ? palavra.replace(regra[0], regra[1]) : palavra;
      });
    return `${numero} ${certas.join(" ")}`;
  });
}

/** A unidade no número certo: 1 com "pacote(s) de 200 Un" é "pacote de 200 Un"; 6, "pacotes de 200 Un". */
export function unidadePara(quantidade: number, unidade: string | null | undefined): string {
  const texto = (unidade ?? "").trim();
  return texto && acertarPlurais(`${quantidade === 1 ? 1 : 2} ${texto}`).slice(2);
}

/** Opção "sem filtro" no gênero do campo: "Situação: todas", "Projeto: todos". */
export function rotuloSemFiltro(campo: string): string {
  return `${campo}: ${/^[^\s/]*(?:ção|ões|ade|a)(?=[\s/]|$)/i.test(campo) ? "todas" : "todos"}`;
}
