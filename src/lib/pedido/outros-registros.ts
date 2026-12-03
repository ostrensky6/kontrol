/**
 * Ajuste 5 do relatório de 02/12/2026: a "Linha do tempo" do pedido repetia o
 * quadro "Aprovações e decisões" (mesmos eventos, hora e pessoa) e saiu da
 * tela. O que ela mostrava e o quadro não mostra (o registro do pedido, a
 * mudança de urgência, a passagem pelo ciclo do dia 10, o estorno de uma
 * chegada) continua visível, no mesmo quadro, em "Outros registros".
 */

export type EventoDoPedido = {
  id: number;
  de_status: string | null;
  para_status: string;
  usuario: string | null;
  observacao: string | null;
  criado_em: string;
};

type AprovacaoDoPedido = {
  status_origem: string | null;
  status_destino: string | null;
  criado_em: string;
};

/** A decisão e o evento da mesma passagem são gravados juntos; a folga cobre o evento gravado logo depois pela tela. */
const FOLGA_MS = 2 * 60 * 1000;

/** Eventos do pedido que não repetem nenhuma aprovação ou decisão já listada (cada decisão cobre um evento só). */
export function registrosSemAprovacao<E extends EventoDoPedido>(
  eventos: readonly E[],
  aprovacoes: readonly AprovacaoDoPedido[],
): E[] {
  // todos os pares possíveis (mesma passagem, dentro da folga), do mais próximo para o mais distante
  const pares: { evento: number; aprovacao: number; distancia: number }[] = [];
  eventos.forEach((evento, e) => {
    const quando = Date.parse(evento.criado_em);
    aprovacoes.forEach((aprovacao, a) => {
      if (aprovacao.status_destino !== evento.para_status) return;
      if ((aprovacao.status_origem ?? null) !== (evento.de_status ?? null)) return;
      const distancia = Math.abs(Date.parse(aprovacao.criado_em) - quando);
      if (distancia <= FOLGA_MS) pares.push({ evento: e, aprovacao: a, distancia });
    });
  });
  pares.sort((x, y) => x.distancia - y.distancia);
  const eventosCobertos = new Set<number>();
  const aprovacoesUsadas = new Set<number>();
  for (const par of pares) {
    if (eventosCobertos.has(par.evento) || aprovacoesUsadas.has(par.aprovacao)) continue;
    eventosCobertos.add(par.evento);
    aprovacoesUsadas.add(par.aprovacao);
  }
  const outros = eventos.filter((_, indice) => !eventosCobertos.has(indice));
  // mais recente primeiro, como o quadro
  return outros.sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em));
}
