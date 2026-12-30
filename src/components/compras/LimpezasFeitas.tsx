import Link from "next/link";

import { DownloadButton } from "@/components/common/DownloadButton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { quantosSaem, rotuloDoPeriodo } from "@/lib/compras/historico";
import { formatDateTime } from "@/lib/formatters";

export type Limpeza = {
  id: number;
  criado_em: string;
  usuario: string | null;
  motivo: string | null;
  periodo_de: string | null;
  periodo_ate: string | null;
  resumo: {
    pedidos: number;
    compras: number;
    em_andamento: number;
    lotes: { id: number; codigo: string | null; insumo: string | null }[];
  };
};

/** Quem apagou, quando e o quê, com a cópia em planilha e os lotes que ficaram no estoque. */
export function LimpezasFeitas({ limpezas }: { limpezas: Limpeza[] }) {
  if (limpezas.length === 0) return null;
  return (
    <section aria-labelledby="limpezas-feitas" className="mt-6">
      <h2 id="limpezas-feitas" className="text-sm font-semibold">
        Limpezas feitas
      </h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
        <Table cartaoNoCelular className="text-xs">
          <TableHeader className="bg-muted/60">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-8 px-2.5">Quando</TableHead>
              <TableHead className="h-8 px-2.5">Quem</TableHead>
              <TableHead className="h-8 px-2.5">O que saiu</TableHead>
              <TableHead className="h-8 px-2.5">Período</TableHead>
              <TableHead className="h-8 px-2.5">Ficou no estoque</TableHead>
              <TableHead className="h-8 px-2.5 text-right">Cópia</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {limpezas.map((limpeza) => {
              const lotes = limpeza.resumo.lotes ?? [];
              return (
                <TableRow key={limpeza.id}>
                  <TableCell className="whitespace-nowrap px-2.5 py-1.5 tabular-nums">{formatDateTime(limpeza.criado_em)}</TableCell>
                  <TableCell data-label="Quem" className="px-2.5 py-1.5 [overflow-wrap:anywhere]">{limpeza.usuario ?? "—"}</TableCell>
                  <TableCell data-label="O que saiu" className="px-2.5 py-1.5">
                    {quantosSaem(limpeza.resumo)}
                    {limpeza.motivo && <span className="block text-muted-foreground">{limpeza.motivo}</span>}
                  </TableCell>
                  <TableCell data-label="Período" className="whitespace-nowrap px-2.5 py-1.5">{rotuloDoPeriodo(limpeza.periodo_de, limpeza.periodo_ate)}</TableCell>
                  <TableCell data-label="Ficou no estoque" data-vazio={lotes.length === 0 ? "" : undefined} className="px-2.5 py-1.5">
                    {lotes.length === 0 ? (
                      "—"
                    ) : (
                      <details>
                        <summary className="toque-texto cursor-pointer font-medium text-primary">
                          {lotes.length === 1 ? "1 lote" : `${lotes.length} lotes`}
                        </summary>
                        <ul className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
                          {lotes.map((lote) => (
                            <li key={lote.id}>
                              <Link href={`/estoque/lotes/${lote.id}`} className="text-primary hover:underline">
                                {lote.insumo ?? "Insumo"} · {lote.codigo ?? `lote ${lote.id}`}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </TableCell>
                  <TableCell data-label="Cópia" className="px-2.5 py-1.5 text-right">
                    <span title="Baixar a cópia em planilha">
                      <DownloadButton
                        href={`/compras/apagar-historico/copia/${limpeza.id}`}
                        fileName={`historico-de-compras-${limpeza.id}.xlsx`}
                        variant="ghost"
                        size="sm"
                        className="px-2"
                      >
                        <span className="sr-only">Baixar a cópia da limpeza {limpeza.id}</span>
                      </DownloadButton>
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
