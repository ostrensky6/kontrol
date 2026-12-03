/**
 * 0191 (ajustes 6 e 7 do relatório de 02/12/2026): do "aprovado para compra"
 * à conclusão, a etapa é do financeiro (função Administrativo e os
 * responsáveis do administrativo e do pagamento). Na ausência, o Administrador
 * ou quem tem "Conduzir a compra inteira". A regra é a do banco
 * (kontrol_private.pode_fechar_compra); aqui só se escreve o texto da tela.
 */
import { usuarioDecide, type AprovadoresPedido } from "./aprovadores";
import type { VezDoPedido } from "./vez-fluxo-novo";

export const ETAPAS_DE_FECHAMENTO = ["aprovado_para_compra", "compra_fechada", "encaminhado_instituicao", "aguardando_pagamento_nf"];

export function recusaDoFechamento(aprovadores: AprovadoresPedido | null): string {
  return `O fechamento da compra é do financeiro (${aprovadores?.fechamento?.nome ?? "função Administrativo"}). Na ausência, o Administrador ou quem tem “Conduzir a compra inteira” registra.`;
}

export function fechamentoDoPedido({
  status,
  aprovadores,
  usuarioId,
  substituto,
  podeGerir,
}: {
  status: string;
  aprovadores: AprovadoresPedido | null;
  usuarioId: string | null | undefined;
  /** Administrador ou quem conduz a compra inteira */
  substituto: boolean;
  /** "Aprovar pedidos" */
  podeGerir: boolean;
}) {
  const naEtapa = ETAPAS_DE_FECHAMENTO.includes(status);
  const podeFechar = podeGerir && usuarioDecide(aprovadores?.fechamento?.ids, usuarioId, substituto);
  return {
    naEtapa,
    podeFechar,
    /** tem "Aprovar pedidos", mas não é o financeiro: a tela diz de quem é a etapa */
    motivoSemFechamento: podeGerir && !podeFechar ? recusaDoFechamento(aprovadores) : null,
  };
}

/**
 * De quem é a vez da compra liberada em diante. `podeAgirNaChegada`: quem
 * registra a chegada ou confirma o serviço prestado, que não depende do financeiro.
 */
export function vezNoFechamento({
  status,
  naEtapa,
  podeFechar,
  podeGerir,
  podeAgirNaChegada,
}: {
  status: string;
  naEtapa: boolean;
  podeFechar: boolean;
  podeGerir: boolean;
  podeAgirNaChegada: boolean;
}): VezDoPedido {
  if ((naEtapa ? podeFechar : podeGerir) || podeAgirNaChegada) {
    return {
      tom: "sua",
      rotulo: "Você pode agir",
      texto:
        status === "aprovado_para_compra" && podeFechar
          ? "A compra está liberada. Faça a compra com o fornecedor ou com a instituição e, depois, registre aqui em “Registrar compra feita”."
          : null,
    };
  }
  // compra feita e a caminho: quem espera é a chegada, não o financeiro
  if (status === "aprovado_para_compra" || status === "aguardando_pagamento_nf") {
    return { tom: "espera", rotulo: "Aguardando o financeiro", texto: null };
  }
  return { tom: "espera", rotulo: "Em andamento", texto: null };
}
