import { avaliarModuloOperacional } from "@/lib/orcamento/modulo-status";
import { NOMES_MODALIDADE } from "@/lib/orcamento/orcamento-economico";
import { type StatusPropostaFinal } from "@/lib/orcamento/proposta-final";
import type { Tables } from "@/lib/supabase/database.types";

/** Linha de demandas_propostas, como a tela do orçamento recebe do banco. */
export type DemandaDetalhe = Tables<"demandas_propostas">;

/** Versão da proposta final, nas colunas que a tela lê. */
export type VersaoFinalResumo = Pick<
  Tables<"orcamento_final_versoes">,
  "id" | "versao" | "numero" | "status" | "total_final" | "valido_ate" | "criado_em"
>;

export const ROTULO_PRIORIDADE: Record<string, string> = { baixa: "baixa", normal: "normal", alta: "alta", urgente: "urgente" };

// Opções oferecidas em novos cadastros: apenas as três modalidades canônicas.
export const MODALIDADES_SELECIONAVEIS: Array<[string, string]> = [
  ["analises", NOMES_MODALIDADE.analises],
  ["projeto", NOMES_MODALIDADE.projeto],
  ["projeto_com_analises", NOMES_MODALIDADE.projeto_com_analises],
];

export const STATUS_FINAL_CLS: Record<StatusPropostaFinal, string> = {
  bloqueada: "bg-danger-soft text-danger-strong",
  em_composicao: "bg-warning-soft text-warning-strong",
  aguardando_revisao: "bg-warning-soft text-warning-strong",
  pronta_para_emitir: "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300",
  emitida: "bg-success-soft text-success-strong",
  enviada: "bg-success-soft text-success-strong",
  aprovada: "bg-success-soft text-success-strong",
  recusada: "bg-danger-soft text-danger-strong",
  vencida: "bg-warning-soft text-warning-strong",
  substituida: "bg-muted text-muted-foreground",
  cancelada: "bg-muted text-muted-foreground",
};

export type OrcamentoAnalisesResumo = {
  id: number;
  status: string;
  data_orcamento: string | null;
  custo_snapshot?: unknown;
  orcamento_itens?: { id: number; codigo_analise: string; n_amostras: number; custo_unitario: number; preco_unitario: number; valor_snapshot?: unknown }[] | null;
};

export type OrcamentoProjetoResumo = {
  id: number;
  status: string;
  reformulacao_de_versao_id?: number | null;
  data_orcamento: string | null;
  titulo: string | null;
  projeto_sem_custo_justificativa?: string | null;
  impostos: number | null;
  margem_lucro: number | null;
  impostos_legacy: number | null;
  incubacao: number | null;
  reserva: number | null;
  investimentos: number | null;
  lucro: number | null;
  orcamento_projeto_analises?: { id: number; codigo_analise: string | null; n_amostras: number; custo_unitario: number; preco_unitario: number }[] | null;
  orcamento_projeto_custos?: {
    id: number;
    rubrica: string | null;
    descricao: string | null;
    unidade: string | null;
    categoria: string | null;
    quantidade: number;
    custo_unitario: number;
    preco_unitario: number;
    meses_selecionados: number[] | null;
  }[] | null;
};

export function statusClasse(status: ReturnType<typeof avaliarModuloOperacional>["status"]) {
  if (status === "revisado") {
    return "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300";
  }
  if (status === "preenchido") {
    return "bg-warning-soft text-warning-strong";
  }
  if (status === "pendente") {
    return "bg-danger-soft text-danger-strong";
  }
  return "bg-muted text-muted-foreground";
}
