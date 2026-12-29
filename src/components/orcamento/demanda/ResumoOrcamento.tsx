"use client";

import { ChevronDown } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatCurrency as brl } from "@/lib/formatters";
import type { PendenciaEmissao } from "@/lib/orcamento/pendencias-emissao";

type Props = {
  custo: number;
  /** nulo quando os percentuais não fecham a conta */
  total: number | null;
  pendencias: PendenciaEmissao[];
  /** imposto ou lucro em 0% */
  avisoPercentuais: string | null;
  hrefParametros: string;
};

/** Custo, total e o que falta para emitir, numa linha, em todas as etapas. */
export function ResumoOrcamento({ custo, total, pendencias, avisoPercentuais, hrefParametros }: Props) {
  const n = pendencias.length;
  return (
    <div role="group" aria-label="Resumo do orçamento" className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-3 pt-1.5 text-xs text-muted-foreground">
      <span>
        Custo <span className="font-semibold tabular-nums text-foreground">{brl(custo)}</span>
      </span>
      <span>
        Total <span className="font-semibold tabular-nums text-foreground">{total == null ? "a calcular" : brl(total)}</span>
      </span>
      {avisoPercentuais && custo > 0 && (
        <a href={hrefParametros} className="font-medium text-warning-strong underline-offset-2 hover:underline">
          {avisoPercentuais}
        </a>
      )}
      {n === 0 ? (
        <span className="font-medium text-success-strong sm:ml-auto">Pronto para emitir</span>
      ) : (
        <Popover>
          <PopoverTrigger className="inline-flex min-h-6 items-center gap-1 rounded-md font-medium text-warning-strong hover:underline sm:ml-auto">
            {n === 1 ? "Falta 1 item para emitir" : `Faltam ${n} itens para emitir`}
            <ChevronDown aria-hidden className="h-3.5 w-3.5" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-2">
            <ul className="space-y-0.5 text-sm">
              {pendencias.map((p) => (
                <li key={p.texto}>
                  <a href={p.href} className="block rounded px-2 py-1.5 hover:bg-muted">
                    {p.texto}
                  </a>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
