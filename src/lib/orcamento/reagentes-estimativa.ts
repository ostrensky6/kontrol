import { gargalo, loteDaLinha, type Etapa, type InsumoLinha } from "@/lib/costing/engine";

export type ReagenteEstimativa = {
  especificacao: string;
  unidade: string;
  quantidade_por_amostra: number;
  /** na unidade de consumo; null quando não há preço */
  custo_unitario: number | null;
  /** insumo da receita que não está ligado ao cadastro */
  sem_vinculo: boolean;
  modo_cobranca: "por_amostra" | "por_execucao";
  /** amostras por corrida da etapa em que o insumo entra; null quando a receita não tem lote */
  lote: number | null;
};

/** Consumo do insumo no pedido: por amostra, ou pelas corridas inteiras da etapa dele. */
export function consumoEstimado(reagente: Pick<ReagenteEstimativa, "quantidade_por_amostra" | "modo_cobranca" | "lote">, amostras: number) {
  if (reagente.modo_cobranca !== "por_execucao") return reagente.quantidade_por_amostra * amostras;
  return reagente.quantidade_por_amostra * (reagente.lote ? Math.ceil(amostras / reagente.lote) : 1);
}

/** Insumos que entram no custo da análise (alternativas já escolhidas), para a estimativa da tela. */
export function reagentesParaEstimativa(linhas: InsumoLinha[], etapas: Etapa[]): ReagenteEstimativa[] {
  const loteGeral = gargalo(etapas).amostrasPorExecucao;
  return linhas
    .filter((linha) => Number(linha.quantidade_por_amostra ?? 0) > 0)
    .map((linha) => ({
      especificacao: linha.especificacao_insumo ?? "Insumo sem especificação",
      unidade: linha.unidade_consumo ?? "un",
      quantidade_por_amostra: Number(linha.quantidade_por_amostra),
      custo_unitario: linha.custo_unitario_consumo ?? linha.custo_unitario ?? null,
      sem_vinculo: linha.insumo_id == null,
      modo_cobranca: linha.modo_cobranca === "por_execucao" ? "por_execucao" : "por_amostra",
      lote: loteDaLinha(linha, etapas) ?? (loteGeral > 0 ? loteGeral : null),
    }));
}
