import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { PlanoManutencaoForm, RegistrarManutencaoForm } from "@/components/estoque/EquipamentoForms";
import { rotuloSituacao } from "@/lib/equipamentos/bens";
import { formatDate } from "@/lib/formatters";

export type ManutencaoEquipamento = {
  id: number;
  equipamento_unidade_id: number;
  tipo: string;
  data_programada: string;
  data_inicio: string | null;
  data_conclusao: string | null;
  proxima_data: string | null;
  status: string;
  bloqueia_operacao: boolean;
  tecnico_responsavel: string | null;
  descricao: string | null;
  resultado: string | null;
  ordem_servico: string | null;
  numero_documento: string | null;
};

export type PlanoManutencao = {
  id: number;
  equipamento_id: number | null;
  equipamento_unidade_id: number | null;
  tipo: string;
  periodicidade_dias: number;
  tolerancia_dias: number;
  obrigatorio: boolean;
  descricao: string | null;
  ativo: boolean;
};

export type StatusLogEquipamento = {
  id: number;
  equipamento_unidade_id: number;
  status_anterior: string | null;
  status_novo: string;
  motivo: string | null;
  criado_em: string;
};

function labelTipo(value: string | null | undefined) {
  if (!value) return "—";
  return value.replaceAll("_", " ");
}

function dateTime(value: string | null | undefined) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function proximaManutencao(items: ManutencaoEquipamento[]) {
  return [...items]
    .filter((item) => ["agendada", "em_execucao", "vencida"].includes(item.status))
    .sort((a, b) => dateTime(a.data_programada) - dateTime(b.data_programada))[0] ?? null;
}

/** O plano da unidade vale antes do plano do equipamento do catálogo. */
function planoAplicavel(unidadeId: number, equipamentoId: number | null, planos: PlanoManutencao[]) {
  return planos.find((plano) => plano.equipamento_unidade_id === unidadeId)
    ?? (equipamentoId == null ? undefined : planos.find((plano) => plano.equipamento_id === equipamentoId))
    ?? null;
}

const caixa = "rounded-md border border-border/70 p-3";
const resumoCls = "min-h-10 cursor-pointer rounded-sm py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Manutenção, plano e histórico de uma unidade. `null` = a leitura falhou. */
export function OperacaoUnidade({
  unidadeId,
  equipamentoId,
  manutencoes,
  planos,
  historico,
  podeEditar,
  antecedenciaPadrao,
}: {
  unidadeId: number;
  equipamentoId: number | null;
  manutencoes: ManutencaoEquipamento[] | null;
  planos: PlanoManutencao[] | null;
  historico: StatusLogEquipamento[];
  podeEditar: boolean;
  antecedenciaPadrao: number;
}) {
  const concluidas = (manutencoes ?? []).filter((item) => item.status === "concluida");
  const ultimaDatada = concluidas
    .filter((item) => item.data_conclusao != null)
    .sort((a, b) => dateTime(b.data_conclusao) - dateTime(a.data_conclusao))[0];
  const semData = concluidas.filter((item) => item.data_conclusao == null);
  const proxima = proximaManutencao(manutencoes ?? []);
  const plano = planoAplicavel(unidadeId, equipamentoId, planos ?? []);

  return (
    <section aria-labelledby="titulo-operacao" className="mt-4 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-1">
        <h2 id="titulo-operacao" className="text-base font-semibold">Operação básica</h2>
        <HelpTip title="Operação básica">
          <p>
            Resumo da conclusão datada mais recente e das conclusões sem data, da <b>próxima ação</b>, do plano ativo
            e das mudanças recentes de situação. São carregados até 200 registros de manutenção.
          </p>
          <HelpExample>Próxima ação: “calibração · 12/10/2026”.</HelpExample>
        </HelpTip>
      </div>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className={caixa}>
          <dt className="text-xs font-medium text-muted-foreground">Última conclusão</dt>
          {ultimaDatada?.data_conclusao != null && (
            <dd className="mt-1 text-sm font-medium">
              <p>{labelTipo(ultimaDatada.tipo)} · Concluída em {formatDate(ultimaDatada.data_conclusao)}</p>
              {ultimaDatada.resultado && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{ultimaDatada.resultado}</p>}
            </dd>
          )}
          {semData.map((item) => (
            <dd key={item.id} className="mt-2 text-sm font-medium">
              <p>{labelTipo(item.tipo)} · Data de conclusão não informada</p>
              {item.resultado && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.resultado}</p>}
            </dd>
          ))}
          {concluidas.length === 0 && (
            <dd className="mt-1 text-sm font-medium">
              {manutencoes == null
                ? "Não foi possível carregar as conclusões. Atualize a página para tentar novamente."
                : "Nenhuma manutenção concluída"}
            </dd>
          )}
        </div>
        <div className={caixa}>
          <dt className="text-xs font-medium text-muted-foreground">Próxima ação</dt>
          <dd className="mt-1 text-sm font-medium">
            {manutencoes == null
              ? "Agenda indisponível."
              : proxima
                ? `${labelTipo(proxima.tipo)} · ${formatDate(proxima.data_programada)}`
                : planos == null
                  ? "Sem ocorrência aberta; plano indisponível."
                  : plano
                    ? `${labelTipo(plano.tipo)} · a cada ${plano.periodicidade_dias} dias`
                    : "Sem agenda/plano ativo"}
          </dd>
          {proxima?.bloqueia_operacao && <p className="mt-1 text-xs font-medium text-danger-strong">Bloqueia operação</p>}
        </div>
        <div className={caixa}>
          <dt className="text-xs font-medium text-muted-foreground">Plano ativo</dt>
          {planos == null ? (
            <dd className="mt-1 text-sm font-medium">Planos indisponíveis.</dd>
          ) : (
            <>
              <dd className="mt-1 text-sm font-medium">
                {plano ? `${labelTipo(plano.tipo)} · tolerância ${plano.tolerancia_dias} dias` : "Nenhum plano aplicável"}
              </dd>
              {plano?.descricao && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{plano.descricao}</p>}
            </>
          )}
        </div>
        <div className={caixa}>
          <dt className="text-xs font-medium text-muted-foreground">Histórico de status</dt>
          <dd className="mt-1 space-y-1 text-xs text-muted-foreground">
            {historico.length > 0
              ? historico.slice(0, 3).map((item) => (
                  <p key={item.id}>
                    <span className="font-medium text-foreground">{rotuloSituacao(item.status_novo)}</span>
                    {" · "}
                    {formatDate(item.criado_em)}
                  </p>
                ))
              : "Sem transições registradas"}
          </dd>
        </div>
      </dl>
      <details className="mt-3 border-t border-border/70 pt-1">
        <summary className={resumoCls}>Datas registradas da unidade #{unidadeId}</summary>
        {manutencoes == null ? (
          <p className="mt-2 text-sm">Não foi possível carregar as datas registradas. Atualize a página para tentar novamente.</p>
        ) : manutencoes.length === 0 ? (
          <p className="mt-2 text-sm">Nenhuma ocorrência desta unidade.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border/70">
            {manutencoes.map((item) => (
              <li key={item.id} className="min-w-0 py-3">
                <p className="text-sm font-medium">Ocorrência #{item.id} · {labelTipo(item.tipo)}</p>
                <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
                  {([
                    ["Data programada", item.data_programada],
                    ["Início registrado", item.data_inicio],
                    ["Conclusão registrada", item.data_conclusao],
                    ["Próxima data registrada", item.proxima_data],
                  ] as const).map(([rotulo, data]) => (
                    <div key={rotulo}>
                      <dt className="text-muted-foreground">{rotulo}</dt>
                      <dd>{data ? <time dateTime={data}>{formatDate(data)}</time> : "Não informada"}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </details>
      {podeEditar && (
        <>
          <details className="border-t border-border/70 pt-1">
            <summary className={resumoCls}>Registrar manutenção ou calibração</summary>
            <div className="mt-2 max-w-2xl"><RegistrarManutencaoForm unidadeId={unidadeId} /></div>
          </details>
          <details className="border-t border-border/70 pt-1">
            <summary className={resumoCls}>Definir frequência e aviso</summary>
            <div className="mt-2 max-w-2xl"><PlanoManutencaoForm unidadeId={unidadeId} antecedenciaPadrao={antecedenciaPadrao} /></div>
          </details>
        </>
      )}
    </section>
  );
}
