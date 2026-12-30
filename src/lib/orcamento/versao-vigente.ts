import { statusEfetivoVersaoFinal } from "./rotulos-status";

/** Situação da proposta que vale hoje para o orçamento. */
export type SituacaoVigente = "emitida" | "enviada" | "aprovada" | "recusada" | "vencida";

const SITUACAO_DO_STATUS: Record<string, SituacaoVigente> = {
  emitido: "emitida",
  enviado: "enviada",
  alterado_reenviado: "enviada",
  aprovado: "aprovada",
  convertido_projeto: "aprovada",
};

const SITUACAO_SO_NA_MAIS_NOVA: Record<string, SituacaoVigente> = {
  vencido: "vencida",
  recusado: "recusada",
  rejeitado: "recusada",
};

/**
 * A versão da proposta que vale hoje: a mais nova que espera o cliente ou que ele
 * aprovou. Sem nenhuma, a mais nova continua à vista se venceu ou foi recusada.
 * Cancelada ou substituída por último, nenhuma vale e o orçamento volta à emissão.
 *
 * Com o número da versão em cada linha, a ordem de chegada não importa: vale a
 * maior. Sem ele, `versoes` precisa vir da mais nova para a mais antiga. A
 * validade passada conta como vencida mesmo antes de a rotina da noite gravar
 * a situação.
 */
export function versaoVigente<T extends { status: string; valido_ate?: string | null; versao?: number | null }>(
  lista: readonly T[],
  hoje?: string,
): { versao: T; situacao: SituacaoVigente } | null {
  const efetivo = (versao: T) => statusEfetivoVersaoFinal(versao, hoje);
  const numerada = lista.every((versao) => typeof versao.versao === "number");
  const versoes = numerada ? [...lista].sort((a, b) => Number(b.versao) - Number(a.versao)) : lista;
  for (const versao of versoes) {
    const situacao = SITUACAO_DO_STATUS[efetivo(versao)];
    if (situacao) return { versao, situacao };
  }
  const maisNova = versoes[0];
  const situacao = maisNova ? SITUACAO_SO_NA_MAIS_NOVA[efetivo(maisNova)] : undefined;
  return maisNova && situacao ? { versao: maisNova, situacao } : null;
}

/**
 * A proposta aprovada que segura a emissão de outra versão. É a regra do banco
 * (0126 e 0139): com uma aprovada, só se emite de novo na reformulação aberta
 * dela, ao reabrir os custos de projeto. Sem isso, é preciso cancelar a aprovação.
 */
export function aprovadaQueSeguraEmissao<T extends { id: number; status: string; versao?: number | null }>(
  versoes: readonly T[],
  reformulacaoDeId: number | null | undefined,
): T | null {
  const aprovada = versoes
    .filter((versao) => versao.status === "aprovado" || versao.status === "convertido_projeto")
    .sort((a, b) => Number(b.versao ?? 0) - Number(a.versao ?? 0))[0];
  if (!aprovada || aprovada.id === reformulacaoDeId) return null;
  return aprovada;
}

/** Texto do botão que abre a versão: emitida e enviada são a mesma versão emitida. */
export function rotuloAbrirVersao(situacao: SituacaoVigente, numero: string) {
  const nome = situacao === "enviada" ? "emitida" : situacao;
  return `Abrir versão ${nome} (${numero})`;
}
