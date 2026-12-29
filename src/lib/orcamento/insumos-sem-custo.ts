function listaDoSnapshot(snapshot: unknown, campo: string): string[] {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return [];
  const lista = (snapshot as Record<string, unknown>)[campo];
  return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
}

/** Insumos gravados sem preço no custo congelado de um item de orçamento. */
export function insumosSemCustoDoSnapshot(snapshot: unknown): string[] {
  return listaDoSnapshot(snapshot, "insumos_sem_custo");
}

export type PendenciaInsumo = {
  codigo: string;
  /** insumo da receita que não está ligado ao cadastro: resolve-se na receita da análise */
  semVinculo: string[];
  /** insumo ligado, mas sem preço ou sem conversão de unidade: resolve-se no cadastro do insumo */
  semPreco: string[];
};

/** O que falta nos insumos de cada análise do orçamento; vazio quando está tudo certo. */
export function pendenciasDeInsumo(itens: { codigo_analise: string; valor_snapshot?: unknown }[]): PendenciaInsumo[] {
  return itens
    .map((item) => {
      const semVinculo = listaDoSnapshot(item.valor_snapshot, "insumos_sem_vinculo");
      const semPreco = insumosSemCustoDoSnapshot(item.valor_snapshot).filter((nome) => !semVinculo.includes(nome));
      return { codigo: item.codigo_analise, semVinculo, semPreco };
    })
    .filter((p) => p.semVinculo.length > 0 || p.semPreco.length > 0);
}

/** Até três nomes; receita grande não vira um parágrafo de reagentes. */
export function nomesResumidos(lista: string[]) {
  return lista.length > 3 ? `${lista.slice(0, 3).join(", ")} e mais ${lista.length - 3}` : lista.join(", ");
}
const insumos = (n: number) => `${n} ${n === 1 ? "insumo" : "insumos"}`;

export function textoPendenciaInsumo(p: PendenciaInsumo): string {
  const partes = [
    p.semVinculo.length > 0 ? `falta ligar ao cadastro ${insumos(p.semVinculo.length)} da receita (${nomesResumidos(p.semVinculo)})` : null,
    p.semPreco.length > 0 ? `falta o preço de ${insumos(p.semPreco.length)} (${nomesResumidos(p.semPreco)})` : null,
  ].filter(Boolean);
  return `${p.codigo}: ${partes.join("; ")}`;
}

export function mensagemInsumosPendentes(pendencias: PendenciaInsumo[]): string {
  return `${pendencias.map(textoPendenciaInsumo).join(". ")}.`;
}
