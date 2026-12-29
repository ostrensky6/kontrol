import type { Pendencia } from "@/components/dashboard/aguardando";

/** O que espera a pessoa. `incompleto`: alguma leitura não respondeu, então pode haver mais. */
export type PendenciasLidas = { pendencias: Pendencia[]; incompleto: boolean };

/** Um aviso não lido, como o sino mostra. */
export type AvisoDoSino = { id: number; titulo: string; corpo: string | null; href: string | null; criadoEm: string };

/** O que o sino mostra em todas as telas: Aguardando você e os avisos não lidos. */
export type AvisosDoSino = {
  pendencias: Pendencia[];
  avisos: AvisoDoSino[];
  /** avisos não lidos, até o teto de leitura */
  naoLidos: number;
  /** alguma leitura de Aguardando você não respondeu */
  pendenciasIncompletas: boolean;
  /** a leitura das notificações não respondeu */
  avisosIncompletos: boolean;
};

/** Sem pessoa logada: nada para mostrar. */
export const AVISOS_VAZIOS: AvisosDoSino = {
  pendencias: [],
  avisos: [],
  naoLidos: 0,
  pendenciasIncompletas: false,
  avisosIncompletos: false,
};

/** Nada respondeu: o sino diz que não conseguiu conferir, em vez de "nada esperando você". */
export const AVISOS_SEM_LEITURA: AvisosDoSino = { ...AVISOS_VAZIOS, pendenciasIncompletas: true, avisosIncompletos: true };

/**
 * O que o sino mostra depois de reler. A parte que não respondeu mantém o
 * último valor bom e fica marcada como incompleta.
 *
 * Leitura completa volta como veio, o mesmo objeto: na primeira tela isso não
 * muda o estado. Um objeto novo ali refaria no navegador a página que ainda
 * está chegando do servidor, e o conteúdo ficaria repetido por um instante.
 */
export function juntarAvisos(antes: AvisosDoSino, lidos: AvisosDoSino): AvisosDoSino {
  if (lidos === antes || !(lidos.pendenciasIncompletas || lidos.avisosIncompletos)) return lidos;
  const manterPendencias = lidos.pendenciasIncompletas && antes.pendencias.length > lidos.pendencias.length;
  const notificacoes = lidos.avisosIncompletos ? antes : lidos;
  return {
    pendencias: manterPendencias ? antes.pendencias : lidos.pendencias,
    avisos: notificacoes.avisos,
    naoLidos: notificacoes.naoLidos,
    pendenciasIncompletas: lidos.pendenciasIncompletas,
    avisosIncompletos: lidos.avisosIncompletos,
  };
}
