import { SubmitButton } from "@/components/common/SubmitButton";
import { FormEstado } from "@/components/orcamento/FormEstado";
import { responderPropostaPublica } from "@/lib/actions/resposta-cliente";
import type { TipoResposta } from "@/lib/orcamento/resposta-cliente";

const OPCOES: { tipo: TipoResposta; abrir: string; rotuloTexto: string; exemplo: string; enviar: string; enviando: string }[] = [
  {
    tipo: "ajuste",
    abrir: "Pedir um ajuste",
    rotuloTexto: "O que precisa mudar?",
    exemplo: "Ex.: reduzir para 20 amostras e entregar até março.",
    enviar: "Enviar pedido",
    enviando: "Enviando…",
  },
  {
    tipo: "recusa",
    abrir: "Não vou seguir com a proposta",
    rotuloTexto: "Quer contar o motivo? (opcional)",
    exemplo: "Ex.: o projeto foi adiado.",
    enviar: "Enviar resposta",
    enviando: "Enviando…",
  },
];

const campo = "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm";

/** Página do link: o cliente pede ajuste ou diz que não vai seguir, sem login. */
export function ResponderProposta({ token, tipos }: { token: string; tipos: readonly TipoResposta[] }) {
  return (
    <div className="mt-4 grid gap-2 border-t border-border pt-3 sm:grid-cols-2">
      {OPCOES.filter((opcao) => tipos.includes(opcao.tipo)).map((opcao) => (
        <details key={opcao.tipo} name="resposta" className="self-start rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{opcao.abrir}</summary>
          <FormEstado action={responderPropostaPublica} className="grid gap-3 border-t border-border p-3" aria-label={opcao.abrir}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="tipo" value={opcao.tipo} />
            <label className="block text-xs font-medium text-muted-foreground">
              Seu nome
              <input name="nome" required maxLength={120} autoComplete="name" className={`${campo} text-foreground`} />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              {opcao.rotuloTexto}
              <textarea
                name="mensagem"
                required={opcao.tipo === "ajuste"}
                maxLength={2000}
                rows={4}
                placeholder={opcao.exemplo}
                className={`${campo} text-foreground`}
              />
            </label>
            <SubmitButton variant="outline" pendingLabel={opcao.enviando} className="min-h-11 justify-self-start">
              {opcao.enviar}
            </SubmitButton>
          </FormEstado>
        </details>
      ))}
    </div>
  );
}
