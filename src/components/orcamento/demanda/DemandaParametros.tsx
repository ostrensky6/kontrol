import { ChevronRight } from "lucide-react";
import { explicarOrigem, type consolidarOrcamentoFinal } from "@/lib/orcamento/orcamento-final";
import { HelpTip } from "@/components/common/HelpTip";
import { PainelParametrosEconomicos } from "@/components/orcamento/PainelParametrosEconomicos";
import { EditorParametrosProposta } from "@/components/orcamento/EditorParametrosProposta";
import { formatCurrency as brl } from "@/lib/formatters";
import { TabelaSimples } from "@/components/orcamento/demanda/TabelaSimples";
import type { resolverParametrosProposta } from "@/lib/orcamento/parametros-proposta";

type Props = {
  /** "hidden" quando a etapa não é a que está aberta */
  classePasso: string;
  podeConsolidar: boolean;
  orcamentoFinal: ReturnType<typeof consolidarOrcamentoFinal>;
  parametrosProposta: ReturnType<typeof resolverParametrosProposta>;
  demandaId: number;
  erroParametros: string | undefined;
  parametrosSalvos: string | undefined;
  autorizadoParametros: boolean;
};

/** Etapa dos parâmetros econômicos. */
export function DemandaParametros({
  classePasso,
  podeConsolidar,
  orcamentoFinal,
  parametrosProposta,
  demandaId,
  erroParametros,
  parametrosSalvos,
  autorizadoParametros,
}: Props) {
  return (
    <section id="parametros" className={`mt-3 scroll-mt-20 rounded-lg border border-border bg-card p-4 shadow-sm ${classePasso}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-semibold">Parâmetros econômicos</h2>
            <HelpTip title="Parâmetros econômicos">
              <p>Custos recebidos e percentuais usados na consolidação final. Também dá para alterá-los na etapa Proposta, aba Interno.</p>
            </HelpTip>
          </div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${podeConsolidar ? "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300" : "bg-warning-soft text-warning-strong"}`}>
          {podeConsolidar ? "Liberado" : "Aguardando custos"}
        </span>
      </div>
      <PainelParametrosEconomicos
        custoLaboratorio={orcamentoFinal.totalLaboratorioCusto}
        precoLaboratorio={orcamentoFinal.totalLaboratorioPreco}
        custoProjeto={orcamentoFinal.totalProjetoCusto}
        subtotalTecnico={orcamentoFinal.subtotalTecnico}
        totalParametros={orcamentoFinal.totalParametros}
        totalFinal={orcamentoFinal.totalFinal}
        parametros={orcamentoFinal.parametrosProjeto}
        alertas={orcamentoFinal.alertas}
        emBranco={parametrosProposta.emBranco}
      />
      <EditorParametrosProposta
        key={JSON.stringify([parametrosProposta.rates, parametrosProposta.emBranco])}
        demandaId={demandaId}
        custoLaboratorio={orcamentoFinal.totalLaboratorioCusto}
        custoProjeto={orcamentoFinal.totalProjetoCusto}
        valores={parametrosProposta.rates}
        emBranco={parametrosProposta.emBranco}
        origem={parametrosProposta.origem}
        erro={erroParametros}
        salvo={parametrosSalvos === "1"}
        podeEditar={autorizadoParametros}
      />
      {/* os valores já estão em "Base de cálculo" e "Resultado final": a tabela explica, então abre só a pedido */}
      <details className="group mt-3 rounded-md border border-border px-3 py-1.5 text-sm">
        <summary className="toque-texto flex cursor-pointer list-none flex-wrap items-center gap-1.5">
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
          <span className="font-medium">Como cada valor é calculado</span>
        </summary>
        <TabelaSimples
          colunas={["Campo", "Como é calculado", "Valor"]}
          vazio="Sem fórmulas calculadas."
          linhas={orcamentoFinal.origens.map((origem) => [
            origem.titulo,
            explicarOrigem(origem),
            // imposto ou lucro em branco: o total ainda não existe
            origem.campo === "totalFinal" && parametrosProposta.emBranco.length > 0 ? "a calcular" : brl(origem.valor),
          ])}
        />
      </details>
    </section>
  );
}
