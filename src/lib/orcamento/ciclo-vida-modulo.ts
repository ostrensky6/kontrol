// Ciclo de vida dos módulos de orçamento (Fase 5).
//
// Decisão PURA: um documento revisado/enviado/aprovado/cancelado NÃO pode ser
// editado diretamente.
//
// Usada por validações DEFENSIVAS no servidor — não confiar só no botão da UI.

import { rotuloStatusModulo } from "./rotulos-status";

// Status de documento que travam a edição direta.
const STATUS_BLOQUEADO = new Set(["enviado", "aprovado", "cancelado"]);

export type EstadoModulo = {
  status?: string | null;
  /** Apenas laboratório possui status_operacional ('pendente'|'preenchido'|'revisado'|'cancelado'). */
  statusOperacional?: string | null;
};

export type ResultadoBloqueio = { bloqueado: boolean; motivo: string | null };

export function moduloBloqueadoParaEdicao(estado: EstadoModulo): ResultadoBloqueio {
  if (estado.status && STATUS_BLOQUEADO.has(estado.status)) {
    return {
      bloqueado: true,
      motivo: `Estes custos estão com a situação “${rotuloStatusModulo(estado.status)}” e não podem mais ser alterados aqui.`,
    };
  }
  if (estado.statusOperacional === "revisado") {
    return {
      bloqueado: true,
      motivo: "A revisão destes custos já foi concluída e eles não podem mais ser alterados aqui.",
    };
  }
  return { bloqueado: false, motivo: null };
}
