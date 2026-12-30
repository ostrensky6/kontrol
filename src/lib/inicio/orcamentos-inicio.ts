/**
 * Números de Orçamentos no Início, contados pelas propostas e pelas fases dos
 * orçamentos (a mesma regra da lista e do Histórico). Antes vinham de uma visão do
 * banco que contava os custos de laboratório pela situação crua, onde "enviado"
 * quer dizer revisão concluída, e apareciam como proposta enviada ao cliente.
 */
import { faseDoOrcamento, grupoDoModulo, resumirFases, type FaseOrcamento, type LinhaFase } from "@/lib/orcamento/fase-orcamento";
import { STATUS_AGUARDANDO, STATUS_COM_O_CLIENTE } from "@/lib/orcamento/historico-filtro";
import { statusEfetivoVersaoFinal } from "@/lib/orcamento/rotulos-status";

/** A lista que explica o número: o Histórico só com o que espera o cliente. */
export const HREF_PROPOSTAS_COM_O_CLIENTE = `/orcamento/historico?status=${STATUS_AGUARDANDO}`;

type VersaoInicio = { status: string; valido_ate?: string | null };

/** Propostas emitidas, enviadas ou reenviadas que ainda valem: as que esperam a resposta do cliente. */
export function contarPropostasComOCliente(versoes: readonly VersaoInicio[], hoje: string): number {
  return versoes.filter((versao) => STATUS_COM_O_CLIENTE.includes(statusEfetivoVersaoFinal(versao, hoje))).length;
}

/** Fases do funil, na ordem do caminho do orçamento; cancelado não é etapa do funil. */
const FASES_DO_FUNIL: Array<{ fase: FaseOrcamento; rotulo: string }> = [
  { fase: "em_elaboracao", rotulo: "Elaboração" },
  { fase: "revisao", rotulo: "Revisão" },
  { fase: "emitida", rotulo: "Emitidas" },
  { fase: "aprovada", rotulo: "Aprovadas" },
  { fase: "recusada", rotulo: "Recusadas" },
];

const linha = (origem: LinhaFase["origem"], status: string, grupo: LinhaFase["grupo"]): LinhaFase => ({
  origem,
  status,
  grupo,
  total: 0,
  criadoEm: "",
});

/** Um orçamento por fase, pela mesma regra da lista de Orçamentos. */
export function funilDeOrcamentos(args: {
  orcamentos: ReadonlyArray<{ id: number; status: string | null }>;
  versoes: ReadonlyArray<VersaoInicio & { demanda_id: number | null }>;
  laboratorio: ReadonlyArray<{ demanda_id: number | null; status: string; status_operacional?: string | null }>;
  projetos: ReadonlyArray<{ demanda_id: number | null; status: string }>;
  hoje: string;
}): Array<{ status: string; total: number }> {
  const linhasPorOrcamento = new Map<number, LinhaFase[]>();
  const juntar = (demandaId: number | null, nova: LinhaFase) => {
    if (demandaId == null) return;
    linhasPorOrcamento.set(demandaId, [...(linhasPorOrcamento.get(demandaId) ?? []), nova]);
  };
  for (const v of args.versoes) juntar(v.demanda_id, linha("final", statusEfetivoVersaoFinal(v, args.hoje), "emitidos"));
  for (const m of args.laboratorio) {
    juntar(m.demanda_id, linha("laboratorio", m.status, grupoDoModulo("laboratorio", m.status, m.status_operacional)));
  }
  for (const m of args.projetos) juntar(m.demanda_id, linha("projeto", m.status, grupoDoModulo("projeto", m.status)));

  const resumo = resumirFases(args.orcamentos.map((o) => faseDoOrcamento(o.status, linhasPorOrcamento.get(o.id) ?? [])));
  return FASES_DO_FUNIL.map(({ fase, rotulo }) => ({ status: rotulo, total: resumo[fase] }));
}
