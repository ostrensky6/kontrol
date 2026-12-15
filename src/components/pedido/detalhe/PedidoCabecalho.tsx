import { rotuloNatureza, rotuloObjetivo, rotuloUso } from "@/lib/pedido/natureza";
import {
  dataEmBrasilia,
  ehUrgente,
  explicarCicloHoje,
  prazoDoCiclo,
  resumoCicloHoje,
  rotuloCiclo,
  rotuloData,
  rotuloPrazo,
} from "@/lib/pedido/ciclo";
import { PedidoInternoCabecalhoAcoes } from "@/components/pedido/PedidoInternoCabecalhoAcoes";
import { PedidoUrgenciaDefinir } from "@/components/pedido/PedidoUrgenciaDefinir";
import { pedidoDoFluxoNovo, pedidoInternoNumero, type pedidoInternoSituacao } from "@/lib/pedido/status";
import { formatDate, formatDateTime } from "@/lib/formatters";
import { URGENCIA_LABEL, type PedidoDetalhe } from "@/lib/pedido/detalhe";
import type { AreaPedido } from "@/lib/pedido/areas";
import { FORMA_ETIQUETA } from "@/components/common/Etiqueta";
import { HelpTip } from "@/components/common/HelpTip";
import { resumoProjetoVerba } from "@/lib/pedido/projeto-verba";
import { CalendarClock } from "lucide-react";

type Props = {
  pedido: PedidoDetalhe;
  statusMeta: ReturnType<typeof pedidoInternoSituacao>;
  projeto: string;
  coordenadorProjeto: string;
  modalidadeLabel: Record<string, string>;
  avisoControlado: string | null;
  datasCiclo: { solicitadoEm: string | null; aprovadoEm: string | null; };
  cicloTravadoAte: string | null;
  pedidoId: number;
  areas: AreaPedido[];
  projetos: { id: number; nome: string; coordenador: string | null }[] | null;
  podeGerir: boolean;
  /** tem "Definir urgência do pedido" e o pedido ainda não foi encerrado (0183) */
  podeDefinirUrgencia: boolean;
};

/** Topo do pedido: número, situação, título, quem pediu, ciclo e ações do cabeçalho. */
export function PedidoCabecalho({
  pedido,
  statusMeta,
  projeto,
  coordenadorProjeto,
  modalidadeLabel,
  avisoControlado,
  datasCiclo,
  cicloTravadoAte,
  pedidoId,
  areas,
  projetos,
  podeGerir,
  podeDefinirUrgencia,
}: Props) {
  const urgente = ehUrgente(pedido.urgencia);
  const verba = resumoProjetoVerba(pedido, (id) => (projetos ?? []).find((p) => p.id === id)?.nome ?? null);
  const verbaQuando = verba ? [verba.por, verba.em ? formatDate(verba.em) : null].filter(Boolean).join(", ") : "";
  const antesDoCiclo = ["rascunho", "em_validacao", "ajuste_solicitante", "ajuste_compras", "validado", "aguardando_area", "aguardando_financeiro", "aguardando_projeto", "aguardando_cotacao", "aguardando_conferencia"].includes(pedido.status);
  const hoje = dataEmBrasilia(new Date());
  // rodada 12: no topo fica a etiqueta curta; a frase inteira vai para o "?" (e para o leitor de tela)
  const ciclo = pedido.ciclo_pagamento
    ? {
        curto: `Ciclo de ${rotuloCiclo(pedido.ciclo_pagamento)}${urgente ? " (urgente)" : ""}${cicloTravadoAte ? ` · segue em ${rotuloData(cicloTravadoAte)}` : ""}`,
        completo: `${datasCiclo.solicitadoEm ? `Solicitado em ${rotuloData(dataEmBrasilia(new Date(datasCiclo.solicitadoEm)))} · ` : ""}${datasCiclo.aprovadoEm ? `${pedidoDoFluxoNovo(pedido) ? "Compra liberada" : "Aprovado pela coordenação"} em ${rotuloData(dataEmBrasilia(new Date(datasCiclo.aprovadoEm)))} (esta data define o ciclo) · ` : ""}Ciclo de compras: ${rotuloCiclo(pedido.ciclo_pagamento)}${urgente ? " (urgente)" : ""} · prazo ${rotuloPrazo(prazoDoCiclo(pedido.ciclo_pagamento))}.${cicloTravadoAte ? ` Segue para compras a partir de ${rotuloData(cicloTravadoAte)}.` : ""}`,
      }
    : antesDoCiclo
      ? { curto: resumoCicloHoje(hoje, urgente), completo: explicarCicloHoje(hoje, urgente) }
      : null;
  return (
    <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-3 rounded-lg border border-border bg-card p-4 shadow-sm sm:flex-nowrap">
      {/* no celular os dados ocupam a largura toda e as ações descem para a linha
          de baixo; antes dividiam a tela ao meio e o título quebrava em três linhas */}
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium tabular-nums text-muted-foreground">{pedidoInternoNumero(pedido.id)}</p>
          <span className={`${FORMA_ETIQUETA} ${statusMeta.className}`}>
            {statusMeta.label}
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">{pedido.titulo}</h1>
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Dados do pedido" data-testid="pedido-fatos">
          <Fato rotulo={projeto && projeto !== "—" ? (verba?.pedidoPara ? "Projeto da verba" : "Projeto") : null}>
            {projeto && projeto !== "—" ? projeto : "Sem projeto"}
          </Fato>
          {/* 0194: o financeiro escolheu outro projeto para pagar; o pedido passou a ser dele */}
          {verba?.pedidoPara && (
            <li
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 py-0.5 pl-2 text-xs text-foreground"
              data-testid="projeto-solicitado"
            >
              <span className="text-muted-foreground">Aberto para</span>
              {verba.pedidoPara}
              <HelpTip title="Projeto da verba">
                <p>
                  Quem pediu indicou o projeto <b>{verba.pedidoPara}</b>. Na aprovação, o financeiro definiu que a verba sai de{" "}
                  <b>{verba.verba}</b>
                  {verbaQuando ? ` (${verbaQuando})` : ""}.
                </p>
                <p>O pedido passou a ser desse projeto: é o coordenador dele que aprova, e o termo e o custo seguem o mesmo projeto.</p>
              </HelpTip>
            </li>
          )}
          <Fato rotulo="Solicitante">{pedido.solicitante ?? "—"}</Fato>
          {pedido.data_necessidade && <Fato rotulo="Necessidade">{formatDate(pedido.data_necessidade)}</Fato>}
          <Fato rotulo="Urgência" destaque={ehUrgente(pedido.urgencia)}>
            {URGENCIA_LABEL[pedido.urgencia ?? "normal"] ?? pedido.urgencia}
          </Fato>
          {pedido.natureza && <Fato rotulo={null}>{rotuloNatureza(pedido.natureza)}</Fato>}
          {pedido.objetivo && <Fato rotulo="Objetivo">{rotuloObjetivo(pedido.objetivo)}</Fato>}
          <Fato rotulo="Uso">{rotuloUso(pedido.tipo_demanda)}</Fato>
          <Fato rotulo="Coordenador">
            {coordenadorProjeto}
            {pedido.aprovador_coordenador_diferente ? " (aprovado por substituto)" : ""}
          </Fato>
          {pedido.modalidade_compra && (
            <Fato rotulo="Modalidade">{modalidadeLabel[pedido.modalidade_compra] ?? pedido.modalidade_compra}</Fato>
          )}
          {ciclo && (
            <li
              className="inline-flex items-center gap-1 rounded-md border border-info-strong/20 bg-info-soft py-0.5 pl-2 text-xs text-info-strong"
              data-testid="ciclo-pagamento"
            >
              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium" aria-hidden="true">{ciclo.curto}</span>
              <span className="sr-only">{ciclo.completo}</span>
              <HelpTip title="Ciclo de compras" className="-my-1 h-6 w-6">
                <p>{ciclo.completo}</p>
                <p>O que a coordenação aprova até o dia 10 entra no ciclo do mês; depois, no ciclo seguinte. Urgência fura o ciclo.</p>
              </HelpTip>
            </li>
          )}
        </ul>
        {pedido.justificativa && (
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{pedido.justificativa}</p>
        )}
        {ehUrgente(pedido.urgencia) && pedido.urgencia_justificativa && (
          <p className="mt-1 max-w-3xl text-sm text-warning-strong">
            <span aria-hidden="true">! </span>Urgente: {pedido.urgencia_justificativa}
          </p>
        )}
        {avisoControlado && (
          <p className="mt-1 max-w-3xl text-sm text-warning-strong" data-testid="controlado-funpar">
            <span aria-hidden="true">! </span>{avisoControlado}
          </p>
        )}
      </div>
      <div className="flex min-w-0 basis-full flex-row flex-wrap items-center gap-2 sm:shrink-0 sm:basis-auto sm:flex-col sm:items-end">
        <span className="basis-full text-xs text-muted-foreground sm:basis-auto">Atualizado {formatDateTime(pedido.atualizado_em)}</span>
        {podeDefinirUrgencia && (
          <PedidoUrgenciaDefinir
            pedidoId={pedidoId}
            numero={pedidoInternoNumero(pedido.id)}
            urgencia={pedido.urgencia}
            urgenciaJustificativa={pedido.urgencia_justificativa ?? null}
          />
        )}
        <PedidoInternoCabecalhoAcoes
          pedidoId={pedidoId}
          numero={pedidoInternoNumero(pedido.id)}
          titulo={pedido.titulo}
          projetoId={pedido.projeto_id}
          dataNecessidade={pedido.data_necessidade}
          urgencia={pedido.urgencia}
          tipoDemanda={pedido.tipo_demanda}
          natureza={pedido.natureza}
          objetivo={pedido.objetivo}
          areaId={pedido.area_id ?? null}
          areas={areas}
          justificativa={pedido.justificativa}
          projetos={projetos ?? []}
          status={pedido.status}
          // apagar vale em qualquer etapa (0186); o banco recusa material já recebido
          podeExcluir={podeGerir}
        />
      </div>
    </div>
  );
}

/** Um dado do pedido numa caixinha: "Rótulo: valor". */
function Fato({
  rotulo,
  destaque = false,
  children,
}: {
  rotulo: string | null;
  destaque?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={
        destaque
          ? "inline-flex items-center rounded-md border border-warning-strong/30 bg-warning-soft px-2 py-1 text-xs text-warning-strong"
          : "inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-1 text-xs text-foreground"
      }
    >
      {rotulo && <span className="mr-1 text-muted-foreground">{rotulo}:{" "}</span>}
      <span className="font-medium">{children}</span>
    </li>
  );
}
