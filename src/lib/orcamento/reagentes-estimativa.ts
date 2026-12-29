import type { InsumoLinha } from "@/lib/costing/engine";

export type ReagenteEstimativa = {
  especificacao: string;
  unidade: string;
  quantidade_por_amostra: number;
  /** na unidade de consumo; null quando não há preço */
  custo_unitario: number | null;
  /** insumo da receita que não está ligado ao cadastro */
  sem_vinculo: boolean;
  modo_cobranca: "por_amostra" | "por_execucao";
};

/** Insumos que entram no custo da análise (alternativas já escolhidas), para a estimativa da tela. */
export function reagentesParaEstimativa(linhas: InsumoLinha[]): ReagenteEstimativa[] {
  return linhas
    .filter((linha) => Number(linha.quantidade_por_amostra ?? 0) > 0)
    .map((linha) => ({
      especificacao: linha.especificacao_insumo ?? "Insumo sem especificação",
      unidade: linha.unidade_consumo ?? "un",
      quantidade_por_amostra: Number(linha.quantidade_por_amostra),
      custo_unitario: linha.custo_unitario_consumo ?? linha.custo_unitario ?? null,
      sem_vinculo: linha.insumo_id == null,
      modo_cobranca: linha.modo_cobranca === "por_execucao" ? "por_execucao" : "por_amostra",
    }));
}
