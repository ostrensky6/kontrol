"use client";

import { ChevronDown } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatCurrency as brl } from "@/lib/formatters";
import type { PendenciaEmissao } from "@/lib/orcamento/pendencias-emissao";
import type { SituacaoVigente } from "@/lib/orcamento/versao-vigente";

type Props = {
  custo: number;
  /** nulo quando os percentuais não fecham a conta */
  total: number | null;
  pendencias: PendenciaEmissao[];
  /** imposto ou lucro em 0% */
  avisoPercentuais: string | null;
  hrefParametros: string;
  /** a proposta que vale hoje para este orçamento, quando já houve emissão */
  proposta?: {
    numero: string;
    situacao: SituacaoVigente;
    href: string;
    /** o total de agora é diferente do total da proposta */
    valoresMudaram: boolean;
  } | null;
};

const SITUACAO: Record<SituacaoVigente, string> = {
  emitida: "emitida",
  enviada: "enviada ao cliente",
  aprovada: "aprovada",
  recusada: "recusada",
  vencida: "vencida",
};

/** Custo, total, a proposta que vale e o que falta para emitir, numa linha, em todas as etapas. */
export function ResumoOrcamento({ custo, total, pendencias, avisoPercentuais, hrefParametros, proposta = null }: Props) {
  const n = pendencias.length;
  // vencida ou recusada pede nova versão: o orçamento volta a dizer se está pronto
  const propostaValendo = proposta != null && !["vencida", "recusada"].includes(proposta.situacao);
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
      {proposta && (
        <span className="inline-flex flex-wrap items-center gap-x-2 sm:ml-auto">
          <a
            href={proposta.href}
            className={`inline-flex min-h-6 items-center font-medium underline-offset-2 hover:underline ${propostaValendo ? "text-success-strong" : "text-warning-strong"}`}
          >
            Proposta {proposta.numero} {SITUACAO[proposta.situacao]}
          </a>
          {propostaValendo && proposta.valoresMudaram && (
            <span className="font-medium text-warning-strong">Os valores mudaram desde a emissão: emita uma nova versão.</span>
          )}
        </span>
      )}
      {n === 0 ? (
        !propostaValendo && (
          <span className={`font-medium text-success-strong ${proposta ? "" : "sm:ml-auto"}`}>Pronto para emitir</span>
        )
      ) : (
        <Popover>
          <PopoverTrigger className={`inline-flex min-h-6 items-center gap-1 rounded-md font-medium text-warning-strong hover:underline ${proposta ? "" : "sm:ml-auto"}`}>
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
