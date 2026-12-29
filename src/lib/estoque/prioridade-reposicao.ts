import { validadeDoLote, type InsumoDecisao, type LotePainelDb } from "@/lib/cadastros/painel-decisao";
import { formatDate, formatNumber } from "@/lib/formatters";
import { hrefFichaInsumo } from "./ficha-insumo-rota";
import { JANELA_VENCIMENTO_PADRAO_DIAS, somarDiasIso } from "./situacao-insumo";

/**
 * O que pedir primeiro: junta o que acaba e o que vence. A conta é toda do
 * Kontrol. O que deve vencer sem uso não conta como estoque, então a sugestão
 * de compra sobe e a data de pedir vem antes.
 */
export type PrioridadeReposicao = {
  insumoId: number;
  especificacao: string;
  unidade: string;
  href: string;
  /** quanto deve sobrar no lote quando ele vencer, no ritmo de uso atual */
  venceSemUso: number;
  /** primeira validade entre os lotes que devem sobrar */
  vencePrimeiro: string | null;
  /** quando o estoque que ainda serve acaba; null = sem consumo registrado */
  acabaEm: string | null;
  pedir: number;
  /** último dia para pedir e ainda receber a tempo; null = sem data para calcular */
  pedirAte: string | null;
};

const DIA = 86_400_000;
const diasAte = (iso: string, hoje: string) => Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(hoje)) / DIA);

type Lote = { quantidade: number; validade: string | null };

/**
 * Usa os lotes na ordem de vencimento, no consumo diário médio, e diz o que
 * sobra em cada um e em quantos dias tudo acaba. O dia da validade ainda conta.
 */
export function simularUso(lotes: readonly Lote[], consumoDiario: number, hoje: string): { sobras: Lote[]; dias: number | null } {
  const naOrdem = [...lotes].sort((a, b) => (a.validade ?? "9999").localeCompare(b.validade ?? "9999"));
  if (!(consumoDiario > 0)) return { sobras: naOrdem.filter((lote) => lote.validade !== null), dias: null };
  const sobras: Lote[] = [];
  let dias = 0;
  for (const { quantidade, validade } of naOrdem) {
    const restam = validade === null ? Infinity : Math.max(0, diasAte(validade, hoje) + 1 - dias);
    const usado = Math.min(quantidade, restam * consumoDiario);
    if (quantidade - usado > 1e-6) sobras.push({ quantidade: quantidade - usado, validade });
    dias += usado / consumoDiario;
  }
  return { sobras, dias };
}

const STATUS_QUE_SERVE = ["aceito", "em_uso"];

export function prioridadesDeReposicao(insumos: readonly InsumoDecisao[], lotes: readonly LotePainelDb[], hoje: string): PrioridadeReposicao[] {
  const lotesPor = new Map<number, Lote[]>();
  for (const lote of lotes) {
    const validade = validadeDoLote(lote);
    if (!STATUS_QUE_SERVE.includes(lote.status ?? "") || (validade !== null && validade < hoje)) continue;
    const id = Number(lote.insumo_id);
    lotesPor.set(id, [...(lotesPor.get(id) ?? []), { quantidade: Number(lote.quantidade_atual), validade }]);
  }
  const lista: PrioridadeReposicao[] = [];
  for (const insumo of insumos) {
    if (insumo.disponivel === null || insumo.estadoSaldo !== "saldo_sistema") continue;
    const doInsumo = lotesPor.get(insumo.id) ?? [];
    // lote contado em outra unidade (frasco x mL): a soma não bate com o saldo, e não se inventa sobra
    const somaDosLotes = doInsumo.reduce((soma, lote) => soma + lote.quantidade, 0);
    const mesmaUnidade = somaDosLotes >= insumo.disponivel * 0.999 && somaDosLotes <= (insumo.emMaos ?? somaDosLotes) * 1.001;
    const { sobras, dias } = simularUso(mesmaUnidade ? doInsumo : [], insumo.consumoDiario, hoje);
    const limite = somarDiasIso(hoje, Math.max(insumo.prazoDias, JANELA_VENCIMENTO_PADRAO_DIAS));
    const perto = sobras.filter((lote) => lote.validade !== null && lote.validade <= limite);
    const venceSemUso = perto.reduce((soma, lote) => soma + lote.quantidade, 0);
    // vence antes de uma compra feita hoje chegar: não vai estar lá para ser usado
    const antesDaChegada = perto.filter((lote) => diasAte(lote.validade!, hoje) < insumo.prazoDias).reduce((soma, lote) => soma + lote.quantidade, 0);
    const falta = insumo.necessidade === null ? 0 : insumo.necessidade - (insumo.disponivel - antesDaChegada) - (insumo.pedidoAberto ?? 0);
    const pedir = antesDaChegada > 0 && insumo.pedidoAberto !== null ? Math.max(insumo.sugestaoCompra, Math.ceil(falta)) : insumo.sugestaoCompra;
    if (!(pedir > 0) && !(venceSemUso > 0)) continue;
    const cobertura = insumo.coberturaDias === null ? null : Math.floor(mesmaUnidade && dias !== null ? Math.min(insumo.coberturaDias, dias) : insumo.coberturaDias);
    const acabaEm = insumo.disponivel === 0 ? hoje : cobertura === null ? null : somarDiasIso(hoje, cobertura);
    const pedirAte = pedir > 0 && acabaEm ? somarDiasIso(acabaEm, -insumo.prazoDias) : null;
    lista.push({
      insumoId: insumo.id,
      especificacao: insumo.especificacao,
      unidade: insumo.unidade ?? "",
      href: hrefFichaInsumo(insumo.id) ?? "/estoque",
      venceSemUso,
      vencePrimeiro: perto[0]?.validade ?? null,
      acabaEm,
      pedir,
      pedirAte: pedirAte && pedirAte < hoje ? hoje : pedirAte,
    });
  }
  // o que falta pedir vem antes; depois, o que só precisa ser usado antes de vencer
  const ordem = (item: PrioridadeReposicao) => [item.pedir > 0 ? "0" : "1", item.pedirAte ?? "9999", item.acabaEm ?? "9999", item.vencePrimeiro ?? "9999"].join();
  return lista.sort((a, b) => ordem(a).localeCompare(ordem(b)) || a.especificacao.localeCompare(b.especificacao, "pt-BR"));
}

const quanto = (quantidade: number, unidade: string) => `${formatNumber(quantidade)} ${unidade}`.trim();

/** As mesmas palavras na tela e no que vai para a IA. */
export function textosDaPrioridade(item: PrioridadeReposicao, hoje: string) {
  const agora = item.pedirAte !== null && item.pedirAte <= hoje;
  return {
    pedir: item.pedir > 0 ? `Pedir ${quanto(item.pedir, item.unidade)}${agora ? " agora" : item.pedirAte ? ` até ${formatDate(item.pedirAte)}` : ""}` : "Usar antes de vencer",
    acaba: item.acabaEm === null ? null : item.acabaEm <= hoje ? "sem estoque" : `acaba por volta de ${formatDate(item.acabaEm)}`,
    vence: item.venceSemUso > 0 ? `sobra de ${quanto(item.venceSemUso, item.unidade)} no vencimento, a partir de ${formatDate(item.vencePrimeiro)}` : null,
    urgente: agora,
  };
}
