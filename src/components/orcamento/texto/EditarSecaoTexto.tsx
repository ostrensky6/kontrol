"use client";

import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";

import { SubmitButton } from "@/components/common/SubmitButton";
import { BotaoIa } from "@/components/ia/BotaoIa";
import { Button } from "@/components/ui/button";
import { rascunharDescricaoDaProposta } from "@/lib/actions/rascunho-proposta";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/erros";
import type { DocTexto } from "@/lib/orcamento/texto-rico";
import type { Assinante, TextosProposta } from "@/lib/orcamento/textos-proposta";
import { EditorTextoRico } from "./EditorTextoRico";

export type DestinoTextos = {
  action: (estado: EstadoAcao, formData: FormData) => Promise<EstadoAcao>;
  /** campos ocultos: versao_id ou demanda_id */
  campos: Record<string, string | number>;
  textos: TextosProposta;
  /** texto sob o editor: onde o texto fica salvo e o que o cliente vê */
  aviso: string;
  /** orçamento em elaboração de onde a IA pode rascunhar a descrição */
  rascunhoDaDemanda?: number | null;
  /** quem pode assinar pela empresa (Orçamentos › Documento da proposta); null = lista não lida */
  signatarios?: Assinante[] | null;
};

/** Bloco de texto do documento com "Editar": troca só a parte `alvo` e salva o conjunto. */
export function EditarSecaoTexto({
  alvo,
  titulo,
  destino,
  children,
}: {
  alvo: { tipo: "descricao" } | { tipo: "secao"; chave: string };
  titulo: string;
  destino: DestinoTextos;
  children: ReactNode;
}) {
  const atual =
    alvo.tipo === "descricao"
      ? destino.textos.descricao
      : destino.textos.secoes.find((s) => s.chave === alvo.chave)?.texto ?? null;
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState<DocTexto | null>(atual);
  const [estado, enviar] = useActionState(destino.action, ESTADO_INICIAL);
  const rascunhoDaDemanda = alvo.tipo === "descricao" ? destino.rascunhoDaDemanda : null;

  useEffect(() => {
    // salvo: o servidor revalida a página e o bloco volta ao modo leitura
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (estado.ok) setEditando(false);
  }, [estado]);

  const novosTextos: TextosProposta =
    alvo.tipo === "descricao"
      ? { ...destino.textos, descricao: rascunho }
      : {
          ...destino.textos,
          secoes: destino.textos.secoes.map((s) => (s.chave === alvo.chave ? { ...s, texto: rascunho } : s)),
        };

  if (!editando) {
    return (
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setRascunho(atual);
            setEditando(true);
          }}
          className="no-print mt-1 h-7 shrink-0 gap-1 px-2 text-xs"
          aria-label={`Editar ${titulo.toLocaleLowerCase("pt-BR")}`}
        >
          <Pencil className="h-3 w-3" /> Editar
        </Button>
      </div>
    );
  }

  return (
    <form action={enviar} className="no-print mt-2 space-y-2">
      {Object.entries(destino.campos).map(([nome, valor]) => (
        <input key={nome} type="hidden" name={nome} value={valor} />
      ))}
      <input type="hidden" name="textos" value={JSON.stringify(novosTextos)} />
      {rascunhoDaDemanda ? (
        <EditorComRascunho demandaId={rascunhoDaDemanda} valor={rascunho} onChange={setRascunho} rotulo={titulo} />
      ) : (
        <EditorTextoRico valor={rascunho} onChange={setRascunho} rotulo={titulo} autoFocus />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{destino.aviso}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando(false)}>
            Cancelar
          </Button>
          <SubmitButton size="sm">Salvar</SubmitButton>
        </div>
      </div>
      {estado.message && !estado.ok && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger-strong">
          {estado.message}
        </p>
      )}
    </form>
  );
}

/** Editor com o rascunho da IA. O texto que estava no editor volta com um clique. */
function EditorComRascunho({
  demandaId,
  valor,
  onChange,
  rotulo,
}: {
  demandaId: number;
  valor: DocTexto | null;
  onChange: (doc: DocTexto | null) => void;
  rotulo: string;
}) {
  const [consultando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof rascunharDescricaoDaProposta>> | null>(null);
  const [anterior, setAnterior] = useState<DocTexto | null>(null);
  // o editor só lê o texto ao abrir: trocar o texto por fora abre um novo
  const [vez, setVez] = useState(0);

  function trocar(doc: DocTexto | null) {
    onChange(doc);
    setVez((atual) => atual + 1);
  }

  function rascunhar() {
    iniciar(async () => {
      const resposta = await rascunharDescricaoDaProposta(demandaId).catch(() => null);
      setResultado(resposta ?? { ok: false, message: "A consulta não terminou. Tente de novo." });
      if (!resposta?.ok) return;
      setAnterior(valor);
      trocar(resposta.texto);
    });
  }

  return (
    <>
      <BotaoIa
        consultando={consultando}
        aoClicar={rascunhar}
        lendo="Escrevendo…"
        nota="Só os nomes das análises e o número de amostras vão para o provedor de inteligência artificial. Cliente, projeto e valores não."
      >
        Rascunhar a descrição
      </BotaoIa>
      <div aria-live="polite" className="text-xs empty:hidden" data-testid="ia-rascunho-proposta">
        {resultado?.ok === false && <p className="font-medium text-danger-strong">{resultado.message}</p>}
        {resultado?.ok && (
          <p className="text-muted-foreground">
            Rascunho no editor, ainda não salvo. Leia e ajuste.{" "}
            {resultado.conferir.length > 0 && (
              <span className="font-medium text-warning-strong">Confira estes números, que não estão no orçamento: {resultado.conferir.join(", ")}. </span>
            )}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => {
                trocar(anterior);
                setResultado(null);
              }}
            >
              Voltar ao texto anterior
            </button>
          </p>
        )}
      </div>
      <div inert={consultando} className={consultando ? "opacity-60" : undefined}>
        <EditorTextoRico key={vez} valor={valor} onChange={onChange} rotulo={rotulo} autoFocus />
      </div>
    </>
  );
}
