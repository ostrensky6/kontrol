/**
 * Ciclo de compras do dia 10 (0172, decisão D1 de 09/11/2026; a coluna do
 * banco se chama ciclo_pagamento, mas o ciclo organiza solicitações e compras). O banco grava
 * o ciclo no pedido (kontrol_private.ciclo_para); estas funções repetem a
 * mesma regra só para explicar na tela antes da aprovação.
 *
 * - prazo: dia 10 do mês; sábado e domingo passam para a segunda;
 * - aprovação de coordenação até o prazo: ciclo do mês; depois, o seguinte;
 * - urgência (alta ou crítica) fura o ciclo, com justificativa obrigatória;
 *   desde a 0183 quem a define é quem tem a permissão "Definir urgência do
 *   pedido" (o administrativo), não quem pede;
 * - horário de Brasília; feriados não entram na conta.
 */

import { hojeIso } from "@/lib/formatters";

export const URGENCIAS_QUE_FURAM_O_CICLO = ["alta", "critica"];
export const JUSTIFICATIVA_URGENCIA_MINIMA = 15;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

export function ehUrgente(urgencia: string | null | undefined): boolean {
  return URGENCIAS_QUE_FURAM_O_CICLO.includes(String(urgencia ?? ""));
}

/** Data (aaaa-mm-dd) em Brasília para um instante. */
export function dataEmBrasilia(momento: Date): string {
  return hojeIso(momento);
}

function partes(data: string) {
  const [ano, mes, dia] = data.slice(0, 10).split("-").map(Number);
  return { ano, mes, dia };
}

function iso(ano: number, mes: number, dia: number) {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Prazo do ciclo do mês da data (aaaa-mm-dd). */
export function prazoDoCiclo(ciclo: string): string {
  const { ano, mes } = partes(ciclo);
  const diaSemana = new Date(Date.UTC(ano, mes - 1, 10)).getUTCDay();
  const dia = 10 + (diaSemana === 6 ? 2 : diaSemana === 0 ? 1 : 0);
  return iso(ano, mes, dia);
}

/** Ciclo (primeiro dia do mês) de um pedido aprovado na data indicada (aaaa-mm-dd, Brasília). */
export function cicloPara(dataAprovacao: string, urgente: boolean): string {
  const { ano, mes } = partes(dataAprovacao);
  const doMes = iso(ano, mes, 1);
  if (urgente || dataAprovacao.slice(0, 10) <= prazoDoCiclo(doMes)) return doMes;
  return mes === 12 ? iso(ano + 1, 1, 1) : iso(ano, mes + 1, 1);
}

export function rotuloCiclo(ciclo: string | null | undefined): string | null {
  if (!ciclo) return null;
  const { ano, mes } = partes(ciclo);
  if (!ano || !mes) return null;
  return `${MESES[mes - 1]}/${ano}`;
}

export function rotuloPrazo(prazo: string): string {
  const { ano, mes, dia } = partes(prazo);
  const diaSemana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  return `${DIAS[diaSemana]} ${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}`;
}

/** Texto para quem pede: em que ciclo o pedido entra se for aprovado hoje. */
export function explicarCicloHoje(hoje: string, urgente: boolean): string {
  const ciclo = cicloPara(hoje, urgente);
  if (urgente) {
    return `Urgente: fura o ciclo do dia 10 e entra no ciclo de ${rotuloCiclo(ciclo)}, com justificativa obrigatória.`;
  }
  const { ano, mes } = partes(hoje);
  const prazo = prazoDoCiclo(iso(ano, mes, 1));
  if (ciclo.slice(0, 7) === hoje.slice(0, 7)) {
    return `Aprovado pela coordenação até ${rotuloPrazo(prazo)}, entra no ciclo de compras de ${rotuloCiclo(ciclo)}. Depois disso, passa ao ciclo seguinte.`;
  }
  return `O prazo de ${rotuloCiclo(iso(ano, mes, 1))} (${rotuloPrazo(prazo)}) já passou: o pedido entra no ciclo de ${rotuloCiclo(ciclo)}, salvo urgência definida pelo administrativo.`;
}

/**
 * O mesmo de explicarCicloHoje em poucas palavras, para a etiqueta do topo do
 * pedido (rodada 12): a frase inteira fica no "?" ao lado.
 */
export function resumoCicloHoje(hoje: string, urgente: boolean): string {
  const ciclo = cicloPara(hoje, urgente);
  if (urgente) return `Urgente · ciclo de ${rotuloCiclo(ciclo)}`;
  const { ano, mes } = partes(hoje);
  const prazo = prazoDoCiclo(iso(ano, mes, 1));
  if (ciclo.slice(0, 7) === hoje.slice(0, 7)) return `Ciclo de ${rotuloCiclo(ciclo)} se aprovado até ${rotuloPrazo(prazo)}`;
  return `Ciclo de ${rotuloCiclo(ciclo)}`;
}

/** O que falta na urgência; null quando não é urgente ou está justificada. */
export function faltaJustificativaUrgencia(urgencia: string | null | undefined, justificativa: string | null | undefined): string | null {
  if (!ehUrgente(urgencia)) return null;
  if (String(justificativa ?? "").trim().length >= JUSTIFICATIVA_URGENCIA_MINIMA) return null;
  return "Pedido urgente fura o ciclo do dia 10 e precisa de justificativa: escreva por que não pode esperar o próximo ciclo.";
}

/** "01/12/2026" a partir de aaaa-mm-dd. */
export function rotuloData(data: string): string {
  const { ano, mes, dia } = partes(data);
  return `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`;
}

/**
 * 0176 (decisão de 09/11/2026): pedido do ciclo seguinte só segue para compras
 * quando o ciclo dele abrir (dia 1 do mês do ciclo, em Brasília). Urgência
 * justificada fura a trava. Devolve o dia em que libera; null quando já pode.
 * Mesma regra de kontrol_private.ciclo_libera_em.
 */
export function cicloLiberaEm(
  ciclo: string | null | undefined,
  urgencia: string | null | undefined,
  justificativa: string | null | undefined,
  hoje: string,
): string | null {
  if (!ciclo) return null;
  if (ehUrgente(urgencia) && String(justificativa ?? "").trim().length >= JUSTIFICATIVA_URGENCIA_MINIMA) return null;
  const dia = ciclo.slice(0, 10);
  return dia > hoje.slice(0, 10) ? dia : null;
}

/** Mesmo texto do banco quando a formalização trava; null quando pode seguir. */
export function motivoCicloTravado(
  ciclo: string | null | undefined,
  urgencia: string | null | undefined,
  justificativa: string | null | undefined,
  hoje: string,
): string | null {
  const libera = cicloLiberaEm(ciclo, urgencia, justificativa, hoje);
  if (!libera) return null;
  return `Este pedido entrou no ciclo de compras de ${rotuloCiclo(libera)} porque foi aprovado depois do prazo do dia 10. Ele segue para compras a partir de ${rotuloData(libera)}. Só pedido urgente, com justificativa, ou quem tem "Conduzir a compra inteira" fura o ciclo.`;
}

/**
 * 0184: quem tem "Conduzir a compra inteira" segue antes do ciclo abrir. Texto
 * para essa pessoa (o botão fica liberado); null quando o pedido não está
 * travado pelo ciclo.
 */
export function avisoCicloParaQuemConduz(
  ciclo: string | null | undefined,
  urgencia: string | null | undefined,
  justificativa: string | null | undefined,
  hoje: string,
): string | null {
  const libera = cicloLiberaEm(ciclo, urgencia, justificativa, hoje);
  if (!libera) return null;
  return `Pelo ciclo do dia 10, este pedido seguiria para compras em ${rotuloData(libera)}. Como você conduz a compra inteira, pode seguir agora; fica registrado no pedido, em Aprovações e decisões.`;
}

/**
 * As duas datas que enquadram o pedido no ciclo: quando foi solicitado (primeiro
 * envio para aprovação) e quando saiu a aprovação que define o ciclo, isto é, a
 * última aprovação de coordenação (coordenador do projeto e, em material de
 * laboratório, coordenação do laboratório). Null = ainda não aconteceu.
 */
export function datasDoCiclo(
  aprovacoes: readonly { status_origem: string | null; status_destino: string | null; criado_em: string }[],
  aprovacaoLaboratorioEm?: string | null,
): { solicitadoEm: string | null; aprovadoEm: string | null } {
  // 0188: na ordem nova, o envio vai para "aguardando_area"; a liberação da compra define o ciclo
  // (0190: na conferência da cotação pelo financeiro; antes, na aprovação do projeto)
  const envios = aprovacoes
    .filter((a) => a.status_destino === "em_validacao" || a.status_destino === "aguardando_area")
    .map((a) => a.criado_em)
    .sort();
  const validacoes = aprovacoes
    .filter(
      (a) =>
        (a.status_origem === "em_validacao" && a.status_destino === "validado") ||
        (a.status_origem === "aguardando_projeto" && a.status_destino === "aprovado_para_compra") ||
        (a.status_origem === "aguardando_conferencia" && a.status_destino === "aprovado_para_compra"),
    )
    .map((a) => a.criado_em)
    .sort();
  const validadoEm = validacoes.at(-1) ?? null;
  const aprovadoEm =
    validadoEm && aprovacaoLaboratorioEm
      ? (new Date(aprovacaoLaboratorioEm).getTime() > new Date(validadoEm).getTime() ? aprovacaoLaboratorioEm : validadoEm)
      : validadoEm;
  return { solicitadoEm: envios[0] ?? null, aprovadoEm };
}
