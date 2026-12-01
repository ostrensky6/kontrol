import { HelpTip } from "@/components/common/HelpTip";
import type { EtapaAprovacao } from "@/lib/pedido/aprovadores";

const MARCA: Record<EtapaAprovacao["situacao"], { simbolo: string; cls: string }> = {
  feita: { simbolo: "✓", cls: "bg-success-soft text-success-strong" },
  aguardando: { simbolo: "…", cls: "bg-warning-soft text-warning-strong" },
  futura: { simbolo: "○", cls: "bg-muted text-muted-foreground" },
  travada: { simbolo: "!", cls: "bg-danger-soft text-danger-strong" },
};

/**
 * Quem aprova o pedido, na ordem do fluxo (0169). Cada etapa diz a situação
 * por escrito; a cor só reforça.
 *
 * Rodada 12 (28/11/2026): as etapas ficam lado a lado e a explicação de cada
 * uma vai para o "?"; só o que trava o pedido continua escrito na tela.
 */
export function QuemAprova({ etapas }: { etapas: EtapaAprovacao[] }) {
  const explicacoes = etapas.filter((etapa) => etapa.detalhe && etapa.situacao !== "travada");
  // 0190: na ordem nova são quatro (as três aprovações e a conferência do financeiro)
  const colunas =
    etapas.length >= 4
      ? "sm:grid-cols-2 lg:grid-cols-4"
      : etapas.length === 3
        ? "sm:grid-cols-3"
        : etapas.length === 2
          ? "sm:grid-cols-2"
          : "";
  return (
    <section aria-labelledby="quem-aprova-titulo" className="mt-3 rounded-md border border-border bg-muted/20 p-3" data-testid="quem-aprova">
      <div className="flex items-center gap-1">
        <h3 id="quem-aprova-titulo" className="text-xs font-semibold text-muted-foreground">
          Quem aprova
        </h3>
        {explicacoes.length > 0 && (
          <HelpTip title="Quem aprova" className="-my-2 h-7 w-7">
            <ul className="space-y-1.5">
              {explicacoes.map((etapa) => (
                <li key={etapa.chave}>
                  <b>{etapa.titulo}</b>: {etapa.detalhe}
                </li>
              ))}
            </ul>
          </HelpTip>
        )}
      </div>
      <ol className={`mt-2 grid gap-2 ${colunas}`}>
        {etapas.map((etapa) => {
          const marca = MARCA[etapa.situacao];
          return (
            <li key={etapa.chave} className="flex min-w-0 items-start gap-2 text-sm">
              <span aria-hidden="true" className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${marca.cls}`}>
                {marca.simbolo}
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{etapa.titulo}</p>
                <p className="font-medium leading-5">{etapa.quem}</p>
                <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${marca.cls}`}>{etapa.rotuloSituacao}</span>
                {etapa.situacao === "travada" && etapa.detalhe && (
                  <p className="mt-0.5 text-xs font-medium text-danger-strong">{etapa.detalhe}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
