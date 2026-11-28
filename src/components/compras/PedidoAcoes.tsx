"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  aprovarPedido,
  marcarEnviado,
  cancelarPedido,
  encerrarPedidoComPendencia,
} from "@/lib/actions/compras";
import type { FormState } from "@/lib/actions/cadastros";
import { ConfirmSubmitButton } from "@/components/common/ConfirmSubmitButton";
import { EscolhaCartoes } from "@/components/common/EscolhaCartoes";
import { HelpTip } from "@/components/common/HelpTip";
import { CircleCheck, RotateCcw, type LucideIcon, X } from "lucide-react";
import { SubmitButton } from "@/components/common/SubmitButton";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;
type Confirmacao = { titulo: string; mensagem: string; confirmLabel: string };

function Botao({
  pedidoId,
  action,
  label,
  cls,
  confirmacao,
  motivo,
}: {
  pedidoId: number;
  action: Action;
  label: string;
  cls: string;
  confirmacao?: Confirmacao;
  /** motivo obrigatório (campo dentro do mesmo formulário da confirmação) */
  motivo?: { rotulo: string; placeholder: string };
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<FormState, FormData>(action, { ok: false });
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);
  return (
    <div className="flex flex-col gap-1">
      <form action={formAction} {...formularioSemPerda(state)} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="pedido_id" value={pedidoId} />
        {motivo && (
          <div>
            <label htmlFor={`motivo-${label}-${pedidoId}`} className="block text-xs text-muted-foreground">
              {motivo.rotulo}
            </label>
            <textarea
              id={`motivo-${label}-${pedidoId}`}
              name="motivo"
              required
              minLength={3}
              rows={1}
              placeholder={motivo.placeholder}
              className="w-64 rounded-md border border-input bg-card px-3 py-1.5 text-sm"
            />
          </div>
        )}
        {confirmacao ? (
          <ConfirmSubmitButton className={cls} destrutivo {...confirmacao}>
            {label}
          </ConfirmSubmitButton>
        ) : (
          <SubmitButton pendingLabel="Processando…" className={cls}>
            {label}
          </SubmitButton>
        )}
      </form>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-xs ${state.ok ? "text-brand-700 dark:text-brand-300" : "text-danger-strong"}`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}

const ICONE_DESTINO: Record<string, LucideIcon> = {
  nova_compra: RotateCcw,
  desistencia: X,
  atendido_outra_forma: CircleCheck,
};

const DESTINOS = [
  {
    valor: "nova_compra",
    rotulo: "Comprar de novo",
    descricao: "Cria agora uma compra com o que faltou, ligada a esta, aguardando aprovação.",
  },
  {
    valor: "desistencia",
    rotulo: "Desistir",
    descricao: "Não vamos mais comprar. Se o estoque precisar, a reposição volta a sugerir.",
  },
  {
    valor: "atendido_outra_forma",
    rotulo: "Já foi atendido de outra forma",
    descricao: "Empréstimo, doação, outra compra já feita etc. Explique no motivo.",
  },
] as const;

/**
 * "Encerrar com pendência": dá destino ao que faltou de uma compra recebida em
 * parte. Fica na tela da compra sem pedido e, na compra que nasceu de pedido,
 * no painel "Compra" do pedido (compra única na tela, 17/11/2026).
 */
export function EncerrarComPendencia({ pedidoId }: { pedidoId: number }) {
  const router = useRouter();
  const [state, formAction] = useActionState<FormState, FormData>(encerrarPedidoComPendencia, {
    ok: false,
  });
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);
  return (
    <div className="flex w-full max-w-3xl flex-col gap-1">
      <form action={formAction} {...formularioSemPerda(state)} className="flex flex-col gap-2">
        <input type="hidden" name="pedido_id" value={pedidoId} />
        {/* rodada 13: os três destinos em cartões com ícone; o que cada um faz fica no ? */}
        <EscolhaCartoes
          name="destino"
          legenda="O que fazer com o que faltou?"
          variante="cartao"
          colunas={3}
          obrigatorio
          opcoes={DESTINOS.map((d) => ({ valor: d.valor, rotulo: d.rotulo, icone: ICONE_DESTINO[d.valor] }))}
          ajuda={
            <HelpTip title="O que fazer com o que faltou?">
              <ul className="space-y-1.5">
                {DESTINOS.map((d) => (
                  <li key={d.valor}>
                    <b>{d.rotulo}</b>: {d.descricao}
                  </li>
                ))}
              </ul>
            </HelpTip>
          }
        />
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor={`motivo-encerrar-${pedidoId}`} className="block text-xs text-muted-foreground">
              Motivo
            </label>
            <input
              id={`motivo-encerrar-${pedidoId}`}
              name="motivo"
              required
              minLength={3}
              placeholder="Ex.: fornecedor sem estoque"
              className="h-9 w-64 rounded-md border border-input bg-card px-3 text-sm"
            />
          </div>
          <ConfirmSubmitButton
            className="rounded-md border border-input px-4 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"
            titulo={`Encerrar a compra #${pedidoId} com pendência?`}
            mensagem="O que já chegou continua no estoque. O que faltou deixa de ser esperado nesta compra e segue o destino escolhido; a quantidade não atendida fica registrada em cada item."
            confirmLabel="Encerrar com pendência"
          >
            Encerrar com pendência
          </ConfirmSubmitButton>
        </div>
      </form>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-xs ${state.ok ? "text-brand-700 dark:text-brand-300" : "text-danger-strong"}`}
        >
          {state.message}
        </p>
      )}
    </div>
  );
}

function BotaoCancelarCompra({ pedidoId }: { pedidoId: number }) {
  return (
    <Botao pedidoId={pedidoId} action={cancelarPedido} label="Cancelar compra"
      cls="rounded-md border border-input px-4 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"
      motivo={{ rotulo: "Motivo do cancelamento", placeholder: "Ex.: fornecedor não atende" }}
      confirmacao={{
        titulo: `Cancelar a compra #${pedidoId}?`,
        mensagem: "A compra sai do ciclo de compras e não pode ser reaberta. O histórico e o motivo ficam registrados.",
        confirmLabel: "Cancelar compra",
      }} />
  );
}

const CLASSE_BOTAO_ENVIO =
  // rodada 13: o envio usa o azul da ação principal; o roxo era a única cor fora da paleta
  "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

/**
 * Registra o envio da compra ao fornecedor a partir do painel "Compra" do
 * pedido: é o mesmo "Marcar enviado" (mesma permissão e mesma gravação), com o
 * rótulo do momento ("Instituição enviou ao fornecedor").
 */
export function MarcarCompraEnviada({ pedidoId, label }: { pedidoId: number; label: string }) {
  return <Botao pedidoId={pedidoId} action={marcarEnviado} label={label} cls={CLASSE_BOTAO_ENVIO} />;
}

const CLASSE_BOTAO_APROVAR =
  "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";

/**
 * Aprova, a partir do painel "Compra" do pedido, a compra que ficou solicitada
 * depois da aprovação final (ela atende outro pedido, ou o outro pedido foi
 * cancelado). É o mesmo "Aprovar" da tela da compra: o banco recusa e diz qual
 * pedido falta quando algum de origem ainda não foi aprovado.
 */
export function AprovarCompra({ pedidoId }: { pedidoId: number }) {
  return <Botao pedidoId={pedidoId} action={aprovarPedido} label="Aprovar compra" cls={CLASSE_BOTAO_APROVAR} />;
}

export function PedidoAcoes({
  pedidoId,
  status,
  podeAprovar,
  podeCancelar,
  temRecebimento = false,
  pedidoInternoPendente = null,
  conduzidaNoPedido = false,
}: {
  pedidoId: number;
  status: string;
  /** permissão "Aprovar compras": aprovar, enviar e encerrar com pendência */
  podeAprovar: boolean;
  /** permissão "Cancelar compras e pedidos" */
  podeCancelar: boolean;
  /** Já chegou algo: cancelar é recusado; o caminho é encerrar com pendência. */
  temRecebimento?: boolean;
  /** Pedido interno de origem que ainda não chegou a "Aprovado para compra" (0130, D1). */
  pedidoInternoPendente?: { id: number; rotulo: string } | null;
  /**
   * Compra que nasceu de pedido (compra única na tela, 17/11/2026): aprovação,
   * envio e pendência são feitos no pedido. Aqui fica só o cancelamento, que o
   * pedido não oferece depois de aprovado.
   */
  conduzidaNoPedido?: boolean;
}) {
  if (status === "recebido" || status === "cancelado") return null;
  if (conduzidaNoPedido) {
    if (temRecebimento || !podeCancelar) return null;
    return (
      <div className="flex flex-wrap items-start gap-3">
        <BotaoCancelarCompra pedidoId={pedidoId} />
      </div>
    );
  }
  if (!podeAprovar && !podeCancelar)
    return (
      <p className="text-xs text-muted-foreground/80">
        Aprovar ou cancelar esta compra exige a permissão “Aprovar compras” ou “Cancelar compras e pedidos”.
      </p>
    );

  const seguraPeloPedido = pedidoInternoPendente != null && (status === "solicitado" || status === "aprovado");

  return (
    <div className="flex flex-wrap items-start gap-3">
      {seguraPeloPedido && podeAprovar && (
        <p role="note" className="max-w-md rounded-md border border-warning-strong/30 bg-warning-soft px-3 py-2 text-xs">
          Esta compra vem do{" "}
          <Link href={`/pedido/${pedidoInternoPendente.id}`} className="font-medium text-primary hover:underline">
            pedido #{pedidoInternoPendente.id}
          </Link>
          , que está em “{pedidoInternoPendente.rotulo}”.{" "}
          {status === "solicitado"
            ? "A aprovação é feita no pedido: quando ele chegar a “Aprovado para compra”, esta compra é aprovada junto (caminho único)."
            : "Ela só pode ser enviada depois que o pedido chegar a “Aprovado para compra”."}
        </p>
      )}
      {status === "solicitado" && podeAprovar && !seguraPeloPedido && (
        <Botao pedidoId={pedidoId} action={aprovarPedido} label="Aprovar" cls={CLASSE_BOTAO_APROVAR} />
      )}
      {status === "aprovado" && podeAprovar && !seguraPeloPedido && (
        <Botao pedidoId={pedidoId} action={marcarEnviado} label="Marcar enviado" cls={CLASSE_BOTAO_ENVIO} />
      )}
      {temRecebimento ? (
        // rodada 13: o que fazer com o que faltou ocupa a linha de baixo, separado de "Marcar enviado"
        podeAprovar && (
          <div className="basis-full">
            <EncerrarComPendencia pedidoId={pedidoId} />
          </div>
        )
      ) : podeCancelar && <BotaoCancelarCompra pedidoId={pedidoId} />}
    </div>
  );
}
