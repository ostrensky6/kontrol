"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

import { CLASSE_BOTAO_ICONE, IconeAcao } from "@/components/common/IconeAcao";
import { BotaoIa } from "@/components/ia/BotaoIa";
import { compararOrcamentosComIa } from "@/lib/actions/leitura-orcamento";

const NOTA = "Os documentos e a lista de itens vão para o provedor de inteligência artificial.";

export function BotaoCompararOrcamentos({ pedidoId, situacao }: { pedidoId: number; situacao: "nada" | "falta" | "tudo" }) {
  const [lendo, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function comparar(deNovo: boolean) {
    setErro(null);
    iniciar(async () => {
      const resposta = await compararOrcamentosComIa(pedidoId, { deNovo }).catch(() => null);
      if (!resposta?.ok) setErro(resposta?.message ?? "A leitura não terminou. Tente de novo.");
    });
  }

  return (
    <>
      {situacao === "tudo" ? (
        <button type="button" className={CLASSE_BOTAO_ICONE} disabled={lendo} aria-busy={lendo || undefined} onClick={() => comparar(true)}>
          {lendo ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span className="sr-only">Lendo os orçamentos</span>
            </>
          ) : (
            <IconeAcao icone={RefreshCw} rotulo="Ler os orçamentos de novo" />
          )}
        </button>
      ) : (
        <BotaoIa consultando={lendo} aoClicar={() => comparar(false)} lendo="Lendo os orçamentos…" nota={NOTA}>
          {situacao === "nada" ? "Comparar" : "Ler os que faltam"}
        </BotaoIa>
      )}
      <p aria-live="polite" className="basis-full text-xs font-medium text-danger-strong empty:hidden">
        {erro}
      </p>
    </>
  );
}
