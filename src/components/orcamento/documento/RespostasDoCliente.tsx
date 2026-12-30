import { SubmitButton } from "@/components/common/SubmitButton";
import { FormEstado } from "@/components/orcamento/FormEstado";
import type { EstadoAcao } from "@/lib/erros";
import { resumoDaResposta, type RespostaCliente } from "@/lib/orcamento/resposta-cliente";

/** Para a equipe: o que o cliente respondeu pelo link, com o próximo passo. A última vem à vista. */
export function RespostasDoCliente({
  respostas,
  viva,
  versaoId,
  classificar,
}: {
  respostas: (RespostaCliente & { id: number })[];
  viva: boolean;
  versaoId: number;
  /** Registra a situação da versão; ausente quando a pessoa não pode. */
  classificar?: (estado: EstadoAcao, formData: FormData) => Promise<EstadoAcao>;
}) {
  const [ultima, ...anteriores] = [...respostas].sort((a, b) => b.id - a.id);
  if (!ultima) return null;
  return (
    <section aria-label="Resposta do cliente" className="mt-2 rounded-md border border-warning-strong/30 bg-warning-soft px-3 py-2 text-sm text-warning-strong">
      <p className="font-medium">{resumoDaResposta(ultima)}</p>
      {ultima.mensagem && <p className="mt-0.5 whitespace-pre-wrap text-foreground">{ultima.mensagem}</p>}
      {viva && (
        <p className="mt-1 text-xs">
          {ultima.tipo === "ajuste"
            ? "Para atender, mude o orçamento e emita uma nova versão. Se não for mudar, responda ao cliente: ele ainda pode aprovar esta."
            : "Enquanto a recusa não for registrada, o cliente ainda pode aprovar pelo mesmo link."}
        </p>
      )}
      {viva && classificar && ultima.tipo === "recusa" && (
        <FormEstado action={classificar} className="mt-2 flex flex-wrap items-center gap-2" mensagemClassName="text-xs">
          <input type="hidden" name="versao_id" value={versaoId} />
          <input type="hidden" name="status" value="recusado" />
          <input type="hidden" name="motivo" value={ultima.mensagem ?? "Recusada pelo cliente no link."} />
          <SubmitButton size="sm" variant="outline" pendingLabel="Registrando…">Registrar como recusada</SubmitButton>
        </FormEstado>
      )}
      {anteriores.length > 0 && (
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer font-medium">Respostas anteriores ({anteriores.length})</summary>
          <ul className="mt-1 space-y-1">
            {anteriores.map((resposta) => (
              <li key={resposta.id}>
                {resumoDaResposta(resposta)}
                {resposta.mensagem && <span className="text-foreground">: {resposta.mensagem}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
