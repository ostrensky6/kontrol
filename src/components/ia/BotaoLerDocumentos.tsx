"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

import { CLASSE_BOTAO_ICONE, IconeAcao } from "@/components/common/IconeAcao";
import { BotaoIa } from "@/components/ia/BotaoIa";

type Props = {
  ler: (opcoes: { deNovo: boolean }) => Promise<{ ok: boolean; message: string }>;
  /** nada lido, falta algum ou tudo lido (aí o botão vira o ícone de ler de novo) */
  situacao: "nada" | "falta" | "tudo";
  rotulo: string;
  rotuloDeNovo: string;
  lendo: string;
  nota: string;
};

/** Lê documentos que já estão no pedido. A leitura fica guardada e a tela se atualiza sozinha. */
export function BotaoLerDocumentos({ ler, situacao, rotulo, rotuloDeNovo, lendo, nota }: Props) {
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function clicar(deNovo: boolean) {
    setErro(null);
    iniciar(async () => {
      const resposta = await ler({ deNovo }).catch(() => null);
      if (!resposta?.ok) setErro(resposta?.message ?? "A leitura não terminou. Tente de novo.");
    });
  }

  return (
    <>
      {situacao === "tudo" ? (
        <button type="button" className={CLASSE_BOTAO_ICONE} disabled={ocupado} aria-busy={ocupado || undefined} onClick={() => clicar(true)}>
          {ocupado ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span className="sr-only">{lendo}</span>
            </>
          ) : (
            <IconeAcao icone={RefreshCw} rotulo={rotuloDeNovo} />
          )}
        </button>
      ) : (
        <BotaoIa consultando={ocupado} aoClicar={() => clicar(false)} lendo={lendo} nota={nota}>
          {situacao === "nada" ? rotulo : "Ler os que faltam"}
        </BotaoIa>
      )}
      <p aria-live="polite" className="basis-full text-xs font-medium text-danger-strong empty:hidden">
        {erro}
      </p>
    </>
  );
}
