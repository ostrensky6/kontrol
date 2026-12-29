import Link from "next/link";

import { HelpTip } from "@/components/common/HelpTip";
import { EncaminharAvisoForm } from "@/components/estoque/EquipamentoForms";
import { ROTULO_DECISAO, rotuloTipo, textoPrazo, type AvisoEquipamento } from "@/lib/equipamentos/avisos";
import { formatDate } from "@/lib/formatters";

/** Calibrações e manutenções vencidas ou perto de vencer, até alguém encaminhar. */
export function AvisosEquipamentos({
  avisos,
  indisponiveis,
  antecedenciaPadrao,
  podeEditar,
  nomeUnidade,
}: {
  avisos: AvisoEquipamento[];
  indisponiveis: boolean;
  antecedenciaPadrao: number;
  podeEditar: boolean;
  nomeUnidade: (id: number) => string;
}) {
  const pendentes = avisos.filter((aviso) => !aviso.encaminhado);
  const encaminhados = avisos.filter((aviso) => aviso.encaminhado);
  return (
    <section aria-labelledby="titulo-avisos-equipamentos" className="mt-6 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-1">
        <h2 id="titulo-avisos-equipamentos" className="text-base font-semibold">Avisos de manutenção e calibração</h2>
        <HelpTip title="Como os avisos funcionam">
          <p>O vencimento vem da próxima data informada na última manutenção concluída ou, sem ela, da última conclusão somada à frequência do plano.</p>
          <p>O aviso aparece {antecedenciaPadrao} dias antes, ou com a antecedência definida no plano da unidade. O prazo padrão fica em Parâmetros.</p>
          <p>Agendar o serviço ou registrar um encaminhamento tira o aviso da lista de pendentes.</p>
        </HelpTip>
      </div>
      {indisponiveis ? (
        <p role="status" className="mt-2 text-sm text-warning-strong">Não foi possível carregar os avisos. Atualize a página para tentar de novo.</p>
      ) : pendentes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {avisos.length === 0 ? "Nenhum aviso. Para receber avisos, defina a frequência de cada unidade em “Definir frequência e aviso”." : "Nenhum aviso pendente; todos já foram encaminhados."}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {pendentes.map((a) => (
            <li key={`${a.equipamento_unidade_id}-${a.tipo}`} className="py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.situacao === "proximo" ? "bg-warning-soft text-warning-strong" : "bg-danger-soft text-danger-strong"}`}>
                  {textoPrazo(a)}
                </span>
                <span className="text-sm font-medium">{rotuloTipo(a.tipo)}</span>
                <Link href={`/estoque/equipamentos?focus=${a.equipamento_unidade_id}`} className="text-sm underline-offset-4 hover:underline">
                  {nomeUnidade(a.equipamento_unidade_id)}
                </Link>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {a.vencimento ? `Vencimento ${formatDate(a.vencimento)}` : "Sem data de referência"}
                {a.ultima_conclusao ? ` · última em ${formatDate(a.ultima_conclusao)}` : ""}
                {` · a cada ${a.periodicidade_dias} dias`}
                {a.obrigatorio ? " · obrigatório" : ""}
              </p>
              {podeEditar && (
                <details className="mt-2">
                  <summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-primary">Encaminhar</summary>
                  <div className="mt-2 rounded-md border border-border p-3">
                    <EncaminharAvisoForm unidadeId={a.equipamento_unidade_id} tipo={a.tipo} vencimento={a.vencimento} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {encaminhados.length > 0 && (
        <details className="mt-3 border-t border-border pt-2">
          <summary className="min-h-10 cursor-pointer py-2 text-sm font-medium">Já encaminhados ({encaminhados.length})</summary>
          <ul className="mt-1 divide-y divide-border text-sm">
            {encaminhados.map((a) => (
              <li key={`enc-${a.equipamento_unidade_id}-${a.tipo}`} className="py-2">
                <p><span className="font-medium">{rotuloTipo(a.tipo)}</span> · {nomeUnidade(a.equipamento_unidade_id)} · {textoPrazo(a)}</p>
                <p className="text-xs text-muted-foreground">
                  {a.agendada_para
                    ? `Agendada para ${formatDate(a.agendada_para)}`
                    : `${a.encaminhamento_decisao ? ROTULO_DECISAO[a.encaminhamento_decisao] : "Encaminhado"}${a.encaminhamento_observacao ? `: ${a.encaminhamento_observacao}` : ""}${a.encaminhado_em ? ` (${formatDate(a.encaminhado_em)})` : ""}`}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
