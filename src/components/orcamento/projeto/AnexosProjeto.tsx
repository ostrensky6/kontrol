import { Paperclip, Trash2 } from "lucide-react";

import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { FormAcao } from "@/components/common/FormAcao";
import { HelpTip } from "@/components/common/HelpTip";
import { CLASSE_BOTAO_ICONE_PERIGO, IconeAcao } from "@/components/common/IconeAcao";
import { SubmitButton } from "@/components/common/SubmitButton";
import { CampoArquivosAnexo } from "@/components/pedido/CampoArquivosAnexo";
import { adicionarAnexoProjeto, removerAnexoProjeto } from "@/lib/actions/orcamento-projetos";
import { formatDate } from "@/lib/formatters";

export type AnexoProjeto = {
  id: number;
  nome_arquivo: string;
  tamanho: number | null;
  criado_em: string;
};

function tamanhoLegivel(bytes: number | null) {
  if (!bytes) return null;
  const kb = bytes / 1024;
  return kb < 1024
    ? `${Math.max(1, Math.round(kb)).toLocaleString("pt-BR")} KB`
    : `${(kb / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Cotações e documentos que sustentam os custos do projeto. Ficam só dentro do Kontrol. */
export function AnexosProjeto({
  anexos,
  orcamentoProjetoId,
  demandaId,
  podeAnexar,
}: {
  anexos: AnexoProjeto[];
  orcamentoProjetoId: number;
  demandaId: number;
  podeAnexar: boolean;
}) {
  if (anexos.length === 0 && !podeAnexar) return null;
  return (
    <section aria-labelledby="anexos-projeto" className="rounded-md border border-border p-3">
      <div className="flex items-center gap-1">
        <h4 id="anexos-projeto" className="text-sm font-semibold">Anexos</h4>
        <span className="text-xs text-muted-foreground tabular-nums">({anexos.length})</span>
        <HelpTip title="Anexos dos custos">
          <p>Cotações, propostas de terceiros e outros documentos que explicam os custos do projeto.</p>
          <p>São de uso interno: não entram na proposta enviada ao cliente.</p>
        </HelpTip>
      </div>
      {anexos.length > 0 && (
        <ul className="mt-2 max-w-2xl divide-y divide-border/70 text-sm">
          {anexos.map((anexo) => (
            <li key={anexo.id} className="flex items-center gap-2 py-1">
              <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <a
                href={`/orcamento/demandas/${demandaId}/anexo/${anexo.id}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 break-words font-medium text-primary hover:underline"
              >
                {anexo.nome_arquivo}
              </a>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                {[tamanhoLegivel(anexo.tamanho), formatDate(anexo.criado_em)].filter(Boolean).join(" · ")}
              </span>
              {podeAnexar && (
                <ConfirmActionButton
                  action={removerAnexoProjeto}
                  fields={{ orcamento_projeto_id: orcamentoProjetoId, demanda_id: demandaId, anexo_id: anexo.id }}
                  titulo="Remover anexo?"
                  mensagem={`“${anexo.nome_arquivo}” é apagado e não pode ser recuperado.`}
                  confirmLabel="Remover"
                  triggerClassName={CLASSE_BOTAO_ICONE_PERIGO}
                  trigger={<IconeAcao icone={Trash2} rotulo={`Remover ${anexo.nome_arquivo}`} />}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {podeAnexar && (
        <FormAcao action={adicionarAnexoProjeto} sucesso="Arquivo anexado." className="mt-2 flex flex-wrap items-start gap-2" aria-label="Anexar arquivo">
          <input type="hidden" name="orcamento_projeto_id" value={orcamentoProjetoId} />
          <input type="hidden" name="demanda_id" value={demandaId} />
          <CampoArquivosAnexo id="anexo-projeto-arquivo" name="arquivo" label="Arquivo" aceitaLink={false} className="w-full max-w-md" />
          <SubmitButton variant="outline" pendingLabel="Enviando…" className="sm:mt-5">
            Anexar
          </SubmitButton>
        </FormAcao>
      )}
    </section>
  );
}
