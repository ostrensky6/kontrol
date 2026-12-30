/**
 * Fase de cada orçamento na lista (onda C): uma só por orçamento, para o funil
 * somar exatamente o que a tabela mostra. Antes o funil contava módulos e
 * versões, e não dava para filtrar a lista por ele.
 */
import type { OrcamentoFila } from "./orcamentos-listagem";
import { statusEfetivoVersaoFinal } from "./rotulos-status";

export type FaseOrcamento = "em_elaboracao" | "revisao" | "emitida" | "aprovada" | "recusada" | "cancelada";

/** `rotulo`: o grupo no funil; `item`: o selo de um orçamento na lista. */
export const FASES: { id: FaseOrcamento; rotulo: string; item: string }[] = [
  { id: "em_elaboracao", rotulo: "Em elaboração", item: "Em elaboração" },
  { id: "revisao", rotulo: "Em revisão", item: "Em revisão" },
  { id: "emitida", rotulo: "Emitidas", item: "Emitida" },
  { id: "aprovada", rotulo: "Aprovadas", item: "Aprovada" },
  { id: "recusada", rotulo: "Recusadas", item: "Recusada" },
  { id: "cancelada", rotulo: "Canceladas", item: "Cancelada" },
];

export type LinhaFase = Pick<OrcamentoFila, "origem" | "status" | "grupo" | "total" | "criadoEm">;

const VIVA = ["emitido", "enviado", "alterado_reenviado"];
const APROVADA = ["aprovado", "convertido_projeto"];
const RECUSADA = ["recusado", "rejeitado"];

/** Etapa dos custos de laboratório, pela situação gravada e pela operacional. */
export function etapaLaboratorio(status: string, statusOperacional: string) {
  if (status === "cancelado") return "Cancelado";
  if (["aprovado", "recusado"].includes(status)) return "Decidido";
  if (["enviado"].includes(status) || statusOperacional === "revisado") return "Pronto para revisão";
  if (statusOperacional === "preenchido") return "Custos preenchidos";
  return "Custos pendentes";
}

/** Etapa dos custos de projeto, pela situação gravada e por ter ou não itens. */
export function etapaProjeto(status: string, quantidadeItens: number) {
  if (status === "cancelado") return "Cancelado";
  if (["aprovado", "recusado"].includes(status)) return "Decidido";
  if (status === "enviado") return "Pronto para revisão";
  if (quantidadeItens > 0) return "Custos preenchidos";
  return "Custos pendentes";
}

export function grupoDocumento(status: string, etapaAtual: string): LinhaFase["grupo"] {
  if (["aprovado", "recusado", "cancelado"].includes(status)) return "decididos";
  if (status === "enviado" || etapaAtual === "Pronto para revisão") return "revisao";
  return "em_elaboracao";
}

/**
 * Grupo do módulo de custo só pela situação, sem ler itens nem valores: a mesma
 * regra da lista de Orçamentos, para quem só conta fases (o funil do Início).
 */
export function grupoDoModulo(
  origem: "laboratorio" | "projeto",
  status: string,
  statusOperacional?: string | null,
): LinhaFase["grupo"] {
  // ter ou não itens só separa "preenchido" de "pendente", que caem no mesmo grupo
  const etapa = origem === "laboratorio" ? etapaLaboratorio(status, statusOperacional ?? "pendente") : etapaProjeto(status, 0);
  return grupoDocumento(status, etapa);
}

export function faseDoOrcamento(statusDemanda: string | null | undefined, linhas: LinhaFase[]): FaseOrcamento {
  if (statusDemanda === "cancelada") return "cancelada";
  const versoes = linhas.filter((l) => l.origem === "final");
  if (versoes.some((l) => APROVADA.includes(l.status))) return "aprovada";
  if (versoes.some((l) => VIVA.includes(l.status))) return "emitida";
  if (versoes.some((l) => RECUSADA.includes(l.status)) || statusDemanda === "recusada") return "recusada";
  if (statusDemanda === "aprovada") return "aprovada";
  // vencida: foi emitida; precisa de nova versão, mas continua na fase de emitidas
  if (versoes.some((l) => l.status === "vencido")) return "emitida";
  const modulos = linhas.filter((l) => l.origem !== "final" && l.status !== "cancelado");
  if (modulos.some((l) => l.grupo === "revisao")) return "revisao";
  return "em_elaboracao";
}

/** O nome da fase no selo do orçamento aberto, pela mesma regra da lista. */
export function nomeDaFase(args: {
  statusDemanda: string | null | undefined;
  versoes: Array<{ status: string; valido_ate?: string | null }>;
  /** algum módulo de custo preenchido, esperando ou já com a revisão pedida */
  emRevisao: boolean;
}): string {
  const linha = (origem: LinhaFase["origem"], status: string, grupo: LinhaFase["grupo"]): LinhaFase => ({
    origem,
    status,
    grupo,
    total: 0,
    criadoEm: "",
  });
  const fase = faseDoOrcamento(args.statusDemanda, [
    ...args.versoes.map((v) => linha("final", statusEfetivoVersaoFinal(v), "emitidos")),
    ...(args.emRevisao ? [linha("laboratorio", "enviado", "revisao")] : []),
  ]);
  return FASES.find((f) => f.id === fase)?.item ?? fase;
}

export function resumirFases(fases: FaseOrcamento[]): Record<FaseOrcamento, number> {
  const resumo = Object.fromEntries(FASES.map((f) => [f.id, 0])) as Record<FaseOrcamento, number>;
  for (const fase of fases) resumo[fase] += 1;
  return resumo;
}

/**
 * Valor da lista: o da proposta mais recente que vale (aprovada ou viva);
 * sem ela, a soma dos módulos em andamento, marcada como estimativa.
 */
export function valorDoOrcamento(linhas: LinhaFase[]): { valor: number | null; origem: "proposta" | "estimativa" | null } {
  const valendo = linhas
    .filter((l) => l.origem === "final" && (APROVADA.includes(l.status) || VIVA.includes(l.status)))
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  if (valendo.length > 0) return { valor: Number(valendo[0].total ?? 0), origem: "proposta" };
  const modulos = linhas.filter((l) => l.origem !== "final" && l.status !== "cancelado");
  if (modulos.length === 0) return { valor: null, origem: null };
  return { valor: modulos.reduce((soma, l) => soma + Number(l.total ?? 0), 0), origem: "estimativa" };
}
