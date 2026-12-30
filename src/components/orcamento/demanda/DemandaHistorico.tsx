import Link from "next/link";
import {
  rotuloStatusModulo,
  rotuloStatusVersaoFinal,
  statusEfetivoVersaoFinal,
} from "@/lib/orcamento/rotulos-status";
import { HelpTip } from "@/components/common/HelpTip";
import { formatCurrency as brl, formatDate, formatDateTime } from "@/lib/formatters";
import type {
  OrcamentoAnalisesResumo,
  OrcamentoProjetoResumo,
  DemandaDetalhe,
  VersaoFinalResumo,
} from "@/lib/orcamento/demanda-detalhe";
import { TabelaSimples } from "@/components/orcamento/demanda/TabelaSimples";
import type { avaliarCompletudeDemanda } from "@/lib/orcamento/demanda-completude";
import { quantos } from "@/lib/plural";

type Props = {
  /** "hidden" quando a etapa não é a que está aberta */
  classePasso: string;
  versoesFinais: VersaoFinalResumo[] | null;
  todosOrcamentosAnalises: OrcamentoAnalisesResumo[];
  todosOrcamentosProjeto: OrcamentoProjetoResumo[];
  demanda: DemandaDetalhe;
  completudeDemanda: ReturnType<typeof avaliarCompletudeDemanda>;
  /** a fase do orçamento, a mesma do selo do cabeçalho */
  fase: string;
  /** dia de hoje (AAAA-MM-DD), para a proposta com validade passada aparecer como vencida */
  hoje?: string;
};

const abrir = "font-medium text-brand-700 hover:underline dark:text-brand-300";

/** Etapa do histórico e auditoria. */
export function DemandaHistorico({
  classePasso,
  versoesFinais,
  todosOrcamentosAnalises,
  todosOrcamentosProjeto,
  demanda,
  completudeDemanda,
  fase,
  hoje,
}: Props) {
  // o contador é o número de linhas da tabela: o orçamento, os custos e as propostas
  const registros = 1 + (versoesFinais?.length ?? 0) + todosOrcamentosAnalises.length + todosOrcamentosProjeto.length;
  return (
    <section id="historico" className={`mt-3 scroll-mt-20 rounded-lg border border-border bg-card p-4 shadow-sm ${classePasso}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-1">
          <h2 className="text-sm font-semibold">Histórico e auditoria</h2>
          <HelpTip title="Histórico e auditoria">
            <p>Todos os registros ligados a este orçamento: custos, <b>inclusive os cancelados</b>, e propostas emitidas. O nome de cada um abre a tela dele.</p>
          </HelpTip>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {quantos(registros, "registro")}
        </span>
      </div>
    
      <TabelaSimples
        colunas={["Registro", "Tipo", "Situação", "Quando", "Valor/Itens"]}
        vazio="Nenhum registro operacional vinculado."
        linhas={[
          [
            `Orçamento #${demanda.id}`,
            "Orçamento",
            fase,
            formatDateTime(demanda.completude_atualizada_em),
            completudeDemanda.completa ? "completa" : `${completudeDemanda.faltante}% faltante`,
          ],
          ...todosOrcamentosAnalises.map((orcamento) => [
            <Link key="abrir" href={`/orcamento/${orcamento.id}`} className={abrir}>Laboratório #{orcamento.id}</Link>,
            "Custos laboratoriais",
            rotuloStatusModulo(orcamento.status),
            formatDate(orcamento.data_orcamento),
            quantos(orcamento.orcamento_itens?.length ?? 0, "item", "itens"),
          ]),
          ...todosOrcamentosProjeto.map((orcamento) => [
            <Link key="abrir" href={`/orcamento/demandas/${demanda.id}?etapa=projeto`} className={abrir}>{orcamento.titulo || `Projeto #${orcamento.id}`}</Link>,
            "Custos de projeto",
            rotuloStatusModulo(orcamento.status),
            formatDate(orcamento.data_orcamento),
            quantos((orcamento.orcamento_projeto_custos?.length ?? 0) + (orcamento.orcamento_projeto_analises?.length ?? 0), "item", "itens"),
          ]),
          ...(versoesFinais ?? []).map((versao) => [
            <Link key="abrir" href={`/orcamento/final/${versao.id}`} className={abrir}>{versao.numero}</Link>,
            "Proposta",
            rotuloStatusVersaoFinal(statusEfetivoVersaoFinal(versao, hoje)),
            formatDateTime(versao.criado_em),
            brl(Number(versao.total_final ?? 0)),
          ]),
        ]}
      />
    </section>
  );
}
