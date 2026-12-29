"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { HelpTip } from "@/components/common/HelpTip";
import { BotaoIa } from "@/components/ia/BotaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { resumirOQuePedirPrimeiro } from "@/lib/actions/ia-reposicao";
import { textosDaPrioridade, type PrioridadeReposicao } from "@/lib/estoque/prioridade-reposicao";

const VISIVEIS = 5;

function Linhas({ itens, hojeIso }: { itens: readonly PrioridadeReposicao[]; hojeIso: string }) {
  return (
    <ul className="divide-y divide-border">
      {itens.map((item) => {
        const { pedir, acaba, vence, urgente } = textosDaPrioridade(item, hojeIso);
        return (
          <li key={item.insumoId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2 text-sm">
            <span className="min-w-0">
              <Link href={item.href} className="font-medium hover:underline">{item.especificacao}</Link>
              <span className="block text-xs text-muted-foreground">{[acaba, vence].filter(Boolean).join(" · ")}</span>
            </span>
            <span className={urgente ? "font-semibold text-danger-strong" : "font-medium"}>{pedir}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** O que acaba e o que vence, na ordem de pedir. As contas são do Kontrol; a IA só resume, e nada fica gravado. */
export function OQuePedirPrimeiro({ itens, hojeIso, podeResumir }: { itens: readonly PrioridadeReposicao[]; hojeIso: string; podeResumir: boolean }) {
  const [consultando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof resumirOQuePedirPrimeiro>> | null>(null);
  if (itens.length === 0) return null;
  const demais = itens.slice(VISIVEIS);

  function resumir() {
    iniciar(async () => {
      const resposta = await resumirOQuePedirPrimeiro().catch(() => null);
      setResultado(resposta ?? { ok: false, message: "A consulta não terminou. Tente de novo." });
    });
  }

  return (
    <section aria-labelledby="pedir-primeiro-titulo" className="rounded-lg border border-border bg-card p-4" data-testid="pedir-primeiro">
      <div className="flex items-center gap-1">
        <h2 id="pedir-primeiro-titulo" className="text-base font-semibold">O que pedir primeiro</h2>
        <HelpTip title="O que pedir primeiro">
          <p>A ordem é a da data de pedir: o dia em que o estoque acaba, no consumo médio, menos o prazo de entrega.</p>
          <p>
            <b>Sobra no vencimento</b>: o que ainda resta no lote quando ele vence, usando sempre o que vence antes. O que vence
            antes de uma compra chegar não conta como estoque, então a quantidade a pedir pode ser maior que a do quadro
            Repor.
          </p>
          <p>É uma sugestão: nada é pedido sozinho.</p>
        </HelpTip>
      </div>
      <Linhas itens={itens.slice(0, VISIVEIS)} hojeIso={hojeIso} />
      {demais.length > 0 && (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-medium text-primary">{`Ver mais ${demais.length}`}</summary>
          <Linhas itens={demais} hojeIso={hojeIso} />
        </details>
      )}
      {podeResumir && (
        <div className="mt-2 grid max-w-3xl gap-2">
          <BotaoIa
            consultando={consultando}
            aoClicar={resumir}
            lendo="Resumindo…"
            nota="Os nomes, as quantidades e as datas desta lista vão para o provedor de inteligência artificial."
          >
            Resumir a lista
          </BotaoIa>
          <div aria-live="polite" className="text-sm empty:hidden" data-testid="ia-pedir-primeiro">
            {resultado?.ok === false && <p className="font-medium text-danger-strong">{resultado.message}</p>}
            {resultado?.ok && (
              <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2">
                <p>{resultado.resumo}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <IconeIa className="size-3.5 shrink-0" />
                  Escrito por inteligência artificial. Confira com a lista.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
