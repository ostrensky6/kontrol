"use client";

import { useState, useTransition } from "react";

import { BotaoIa } from "@/components/ia/BotaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { resumirProjetoComIa } from "@/lib/actions/ia-projeto";

/** Parágrafo com os números do painel, escrito na hora. Não fica guardado. */
export function ResumirProjeto({ projetoId }: { projetoId: number }) {
  const [consultando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof resumirProjetoComIa>> | null>(null);

  function resumir() {
    iniciar(async () => {
      const resposta = await resumirProjetoComIa(projetoId).catch(() => null);
      setResultado(resposta ?? { ok: false, message: "A consulta não terminou. Tente de novo." });
    });
  }

  return (
    <div className="mt-4 grid max-w-3xl gap-2">
      <BotaoIa
        consultando={consultando}
        aoClicar={resumir}
        lendo="Resumindo…"
        nota="Os totais do painel vão para o provedor de inteligência artificial, sem nomes."
      >
        Resumir o projeto
      </BotaoIa>
      <div aria-live="polite" className="text-sm empty:hidden" data-testid="ia-resumir-projeto">
        {resultado?.ok === false && <p className="font-medium text-danger-strong">{resultado.message}</p>}
        {resultado?.ok && (
          <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2">
            <p>{resultado.resumo}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <IconeIa className="size-3.5 shrink-0" />
              Escrito por inteligência artificial. Confira com os números abaixo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
