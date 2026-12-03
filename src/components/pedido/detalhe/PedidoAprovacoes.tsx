import { ClipboardCheck } from "lucide-react";

import { VazioCompacto } from "@/components/app/EmptyState";
import { Etiqueta } from "@/components/common/Etiqueta";
import { Timeline } from "@/components/common/Timeline";
import { formatDateTime } from "@/lib/formatters";
import { DECISAO_LABEL, type PedidoInternoAprovacao, rotuloEtapa } from "@/lib/pedido/detalhe";
import type { EventoDoPedido } from "@/lib/pedido/outros-registros";

type Props = {
  aprovacaoRows: PedidoInternoAprovacao[];
  /**
   * Registros do pedido que não são aprovação nem decisão (o registro do
   * pedido, mudança de urgência, passagem pelo ciclo, estorno de chegada).
   * Antes ficavam só na "Linha do tempo", retirada em 02/12/2026 (ajuste 5)
   * por repetir este quadro.
   */
  outrosRegistros?: EventoDoPedido[];
};

/** Aprovações e decisões registradas no pedido. */
export function PedidoAprovacoes({
  aprovacaoRows,
  outrosRegistros = [],
}: Props) {
  return (
    <section className="mt-4 rounded-lg border border-border bg-card p-4 shadow-sm">
      <h2 className="text-sm font-semibold">Aprovações e decisões</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {aprovacaoRows.map((aprovacao) => (
          <div key={aprovacao.id} className="rounded-lg border border-border p-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{rotuloEtapa(aprovacao.etapa) ?? "—"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {aprovacao.responsavel ?? "—"} · {aprovacao.papel ?? "—"} · {formatDateTime(aprovacao.criado_em)}
                </p>
              </div>
              <Etiqueta>{DECISAO_LABEL[aprovacao.decisao] ?? aprovacao.decisao}</Etiqueta>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {rotuloEtapa(aprovacao.status_origem) ?? "início"} → {rotuloEtapa(aprovacao.status_destino) ?? "—"}
            </p>
            {aprovacao.comentario && (
              <p className="mt-2 text-xs leading-5 text-foreground">{aprovacao.comentario}</p>
            )}
          </div>
        ))}
        {aprovacaoRows.length === 0 && (
          <VazioCompacto icon={ClipboardCheck}>Nenhuma aprovação formal registrada ainda.</VazioCompacto>
        )}
      </div>
      {outrosRegistros.length > 0 && (
        <div className="mt-4 border-t border-border/70 pt-3" data-testid="outros-registros">
          <h3 className="text-xs font-semibold text-muted-foreground">Outros registros</h3>
          <div className="mt-2">
            <Timeline eventos={outrosRegistros} />
          </div>
        </div>
      )}
    </section>
  );
}
