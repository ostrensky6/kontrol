import { ArrowRight, LoaderCircle } from "lucide-react";

import { IconeIa } from "@/components/ia/IconeIa";
import type { Resposta } from "@/lib/perguntas/respostas";

export type EstadoDaPergunta = { fase: "lendo" } | { fase: "pronta"; resposta: Resposta } | { fase: "erro"; message: string };

const LINHA = "block w-full rounded-md px-3 py-1.5 text-left text-sm";

/** A resposta do Kontrol, no lugar da lista da busca. Cada linha abre a tela de onde o número saiu. */
export function RespostaKontrol({ estado, abrir }: { estado: EstadoDaPergunta; abrir: (href: string) => void }) {
  return (
    <div className="max-h-[60vh] overflow-y-auto p-2" aria-live="polite" data-testid="resposta-kontrol">
      {estado.fase === "lendo" && (
        <p className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Procurando a resposta…
        </p>
      )}
      {estado.fase === "erro" && <p className="px-3 py-4 text-sm font-medium text-danger-strong">{estado.message}</p>}
      {estado.fase === "pronta" && (
        <>
          <div className="px-3 pb-2 pt-1">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <IconeIa className="size-4 shrink-0" />
              {estado.resposta.titulo}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{estado.resposta.resumo}</p>
          </div>
          <ul>
            {estado.resposta.linhas.map(({ chave, texto, detalhe, href }) => {
              const conteudo = (
                <>
                  <span className={href ? "block font-medium text-primary" : "block"}>{texto}</span>
                  {detalhe && <span className="block text-xs text-muted-foreground">{detalhe}</span>}
                </>
              );
              return (
                <li key={chave}>
                  {href ? (
                    <button type="button" className={`${LINHA} transition-colors hover:bg-accent hover:text-accent-foreground`} onClick={() => abrir(href)}>
                      {conteudo}
                    </button>
                  ) : (
                    <div className={LINHA}>{conteudo}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {estado.resposta.mais && (
            <button type="button" className="mt-1 flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-primary hover:underline" onClick={() => abrir(estado.resposta.mais!.href)}>
              {estado.resposta.mais.rotulo}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </div>
  );
}
