"use client";

import { useRef, type ReactNode } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { toast } from "sonner";

import type { EstadoAcao } from "@/lib/erros";

/** Action de formulário que devolve a recusa (`{ ok: false, message }`) em vez de lançar. */
export type AcaoFormulario = (formData: FormData) => void | EstadoAcao | Promise<void | EstadoAcao>;

/** Erro que escapou da action: em produção o Next troca o texto por um aviso em inglês. */
export const FALHA_SEM_MOTIVO = "Não foi possível concluir. Recarregue a página e tente de novo; se continuar, avise o suporte.";

/**
 * Formulário que chama uma Server Action e mostra o resultado em aviso (toast),
 * sem trocar a tela inteira pela página de erro quando a ação recusa o pedido.
 * No sucesso os campos voltam ao valor inicial, que já chega atualizado pelo
 * servidor; na recusa, o que foi digitado continua no formulário.
 */
export function FormAcao({
  action,
  children,
  id,
  className,
  sucesso,
  aoConcluir,
  irPara,
  "aria-label": ariaLabel,
}: {
  action: AcaoFormulario;
  children?: ReactNode;
  /** para campos fora do formulário, ligados pelo atributo `form` */
  id?: string;
  className?: string;
  sucesso?: string;
  aoConcluir?: () => void;
  /** depois do sucesso, abre este endereço (ex.: a próxima etapa da proposta) */
  irPara?: string;
  "aria-label"?: string;
}) {
  const router = useRouter();
  const recusado = useRef(false);

  async function enviar(formData: FormData) {
    let mensagem = sucesso;
    recusado.current = true;
    try {
      const resultado = await action(formData);
      if (resultado && !resultado.ok) {
        toast.error(resultado.message ?? "Não foi possível salvar. Tente novamente.");
        return;
      }
      // A ação pode devolver um texto de sucesso mais preciso (ex.: resumo do catálogo).
      if (resultado?.ok && resultado.message) mensagem = resultado.message;
    } catch (erro) {
      unstable_rethrow(erro);
      toast.error(FALHA_SEM_MOTIVO);
      return;
    }
    recusado.current = false;
    if (mensagem) toast.success(mensagem);
    aoConcluir?.();
    if (irPara) router.push(irPara);
  }

  return (
    <form
      id={id}
      action={enviar}
      onReset={(evento) => {
        // o React limpa o formulário ao fim de todo envio, inclusive do recusado
        if (recusado.current) evento.preventDefault();
        recusado.current = false;
      }}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </form>
  );
}
