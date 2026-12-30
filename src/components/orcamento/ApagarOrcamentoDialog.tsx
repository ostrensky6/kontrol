"use client";

import { useActionState, useId } from "react";

import { MensagemAcao } from "@/components/common/MensagemAcao";
import { SubmitButton } from "@/components/common/SubmitButton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { excluirOrcamento } from "@/lib/actions/excluir-orcamento";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/erros";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";

export type SituacaoApagar = {
  /** a proposta já foi enviada, respondida ou teve link criado */
  foiAoCliente: boolean;
  /** por que esta pessoa não pode apagar; null = pode */
  bloqueio: string | null;
};

/** Confirmação para apagar um orçamento da lista. Quem não pode vê o motivo, sem o botão. */
export function ApagarOrcamentoDialog({
  orcamento,
  aoFechar,
  aoApagar,
}: {
  orcamento: { id: number; titulo: string; apagar: SituacaoApagar };
  aoFechar: () => void;
  aoApagar: (mensagem: string) => void;
}) {
  const [estado, enviar] = useActionState(async (anterior: EstadoAcao, formData: FormData) => {
    const resultado = await excluirOrcamento(anterior, formData);
    if (resultado.ok) aoApagar(resultado.message ?? "Orçamento apagado.");
    return resultado;
  }, ESTADO_INICIAL);
  const idMotivo = useId();
  const { foiAoCliente, bloqueio } = orcamento.apagar;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-w-md text-left" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{bloqueio ? "Este orçamento não pode ser apagado por você" : "Apagar este orçamento?"}</DialogTitle>
          <DialogDescription>
            {bloqueio ??
              `“${orcamento.titulo}” sai do Kontrol com os custos e as propostas dele. Não dá para desfazer pela tela; uma cópia fica guardada.`}
          </DialogDescription>
        </DialogHeader>
        {bloqueio ? (
          <DialogFooter>
            <button type="button" onClick={aoFechar} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
              Fechar
            </button>
          </DialogFooter>
        ) : (
          <form action={enviar} {...formularioSemPerda(estado)} className="grid gap-2">
            <input type="hidden" name="demanda_id" value={orcamento.id} />
            {foiAoCliente && (
              <label className="flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
                <input type="checkbox" name="ciente_enviado" required className="mt-0.5 h-4 w-4" />
                <span>Sei que a proposta já foi ao cliente e que o link dele para de abrir.</span>
              </label>
            )}
            <label htmlFor={idMotivo} className="text-xs font-medium text-muted-foreground">Motivo (opcional)</label>
            <textarea id={idMotivo} name="motivo" rows={2} maxLength={300} className="rounded-md border border-input bg-card px-3 py-2 text-sm" />
            <MensagemAcao estado={estado} />
            <DialogFooter>
              <button type="button" onClick={aoFechar} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
                Voltar
              </button>
              <SubmitButton variant="destructive" size="sm" pendingLabel="Apagando…">Apagar orçamento</SubmitButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
