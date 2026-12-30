"use client";

import { Mail } from "lucide-react";
import { useActionState, useId, useState } from "react";

import { MensagemAcao } from "@/components/common/MensagemAcao";
import { SubmitButton } from "@/components/common/SubmitButton";
import type { DadosMensagemCliente } from "@/components/orcamento/LinkPublicoPainel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { enviarPropostaPorEmail } from "@/lib/actions/enviar-proposta";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/erros";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";
import { MARCA_DO_LINK, mensagemDaProposta } from "@/lib/orcamento/mensagem-cliente";

/** Manda a proposta ao cliente pelo Kontrol, depois que a pessoa confere destinatário e texto. */
export function EnviarPropostaEmail({
  versaoId,
  mensagem,
  remetente,
  avisos,
}: {
  versaoId: number;
  mensagem: DadosMensagemCliente;
  /** conta que envia; null = ainda não configurada na Vercel */
  remetente: string | null;
  /** o que falta no documento, para resolver antes de enviar */
  avisos: string[];
}) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar] = useActionState(async (anterior: EstadoAcao, formData: FormData) => {
    const resultado = await enviarPropostaPorEmail(anterior, formData);
    if (resultado.ok) setAberto(false);
    return resultado;
  }, ESTADO_INICIAL);
  const id = useId();
  const pronta = mensagemDaProposta({ ...mensagem, endereco: MARCA_DO_LINK });
  const rotulo = "text-xs font-medium text-muted-foreground";

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setAberto(true)}>
        <Mail aria-hidden className="size-4" />
        Enviar por e-mail
      </Button>
      <MensagemAcao estado={estado.ok ? estado : null} className="order-last w-full" />
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-w-xl text-left">
          <DialogHeader>
            <DialogTitle>Enviar a proposta {mensagem.numero}</DialogTitle>
            <DialogDescription>
              {remetente
                ? `Sai de ${remetente}. O cliente recebe o link para ler, aprovar ou pedir um ajuste.`
                : "O envio pelo Kontrol ainda não está ligado: falta a senha do e-mail na Vercel. Enquanto isso, crie o link de aprovação e mande pelo seu e-mail."}
            </DialogDescription>
          </DialogHeader>
          {remetente && (
            <form action={enviar} {...formularioSemPerda(estado)} className="grid gap-2">
              <input type="hidden" name="versao_id" value={versaoId} />
              {avisos.length > 0 && (
                <ul className="space-y-1 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning-strong">
                  {avisos.map((aviso) => (
                    <li key={aviso}>{aviso}</li>
                  ))}
                </ul>
              )}
              <label htmlFor={`${id}-para`} className={rotulo}>E-mail do cliente</label>
              <Input id={`${id}-para`} name="para" type="email" required defaultValue={mensagem.email ?? ""} className="h-8" />
              <label htmlFor={`${id}-assunto`} className={rotulo}>Assunto</label>
              <Input id={`${id}-assunto`} name="assunto" required maxLength={200} defaultValue={pronta.assunto} className="h-8" />
              <label htmlFor={`${id}-corpo`} className={rotulo}>Mensagem</label>
              <textarea
                id={`${id}-corpo`}
                name="corpo"
                required
                maxLength={5000}
                rows={11}
                defaultValue={pronta.corpo}
                className="rounded-md border border-input bg-card px-3 py-2 text-sm"
              />
              <p className="text-xs text-muted-foreground">No envio, {MARCA_DO_LINK} vira o endereço da proposta.</p>
              <MensagemAcao estado={estado.ok ? null : estado} />
              <DialogFooter>
                <button type="button" onClick={() => setAberto(false)} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
                  Voltar
                </button>
                <SubmitButton size="sm" pendingLabel="Enviando…">Enviar ao cliente</SubmitButton>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
