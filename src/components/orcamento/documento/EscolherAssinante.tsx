"use client";

import Link from "next/link";
import { useActionState, useId, useRef } from "react";

import { HelpTip } from "@/components/common/HelpTip";
import { ESTADO_INICIAL } from "@/lib/erros";
import type { Assinante } from "@/lib/orcamento/textos-proposta";
import type { DestinoTextos } from "../texto/EditarSecaoTexto";

const descrever = (a: Assinante) => [a.nome, a.cargo].filter(Boolean).join(", ");

/** Só na edição, fora do papel: quem assina esta proposta pela empresa. */
export function EscolherAssinante({
  atual,
  signatarios,
  destino,
}: {
  atual: Assinante | null;
  signatarios: Assinante[];
  destino: DestinoTextos;
}) {
  const [estado, enviar, salvando] = useActionState(destino.action, ESTADO_INICIAL);
  const campoTextos = useRef<HTMLInputElement>(null);
  const id = useId();
  // quem saiu da lista continua assinando a proposta em que já foi escolhido
  const opcoes = atual && !signatarios.some((s) => s.nome === atual.nome) ? [atual, ...signatarios] : signatarios;

  return (
    <form action={enviar} className="no-print mb-3 flex flex-wrap items-center gap-2 text-xs">
      {Object.entries(destino.campos).map(([nome, valor]) => (
        <input key={nome} type="hidden" name={nome} value={valor} />
      ))}
      <input ref={campoTextos} type="hidden" name="textos" defaultValue="" />
      <label htmlFor={id} className="text-muted-foreground">Quem assina pela empresa:</label>
      <select
        id={id}
        key={atual?.nome ?? ""}
        defaultValue={atual?.nome ?? ""}
        disabled={salvando}
        onChange={(evento) => {
          const escolhido = opcoes.find((o) => o.nome === evento.target.value);
          if (!campoTextos.current) return;
          campoTextos.current.value = JSON.stringify({ ...destino.textos, assinante: escolhido });
          evento.target.form?.requestSubmit();
        }}
        className="h-8 max-w-full rounded-md border border-input bg-card px-2 text-xs text-foreground"
      >
        <option value="">Escolher…</option>
        {opcoes.map((o) => (
          <option key={o.nome} value={o.nome}>{descrever(o)}</option>
        ))}
      </select>
      <HelpTip title="Quem assina">
        <p>O nome e o cargo saem na assinatura desta proposta. A escolha vale só para ela.</p>
        <p>
          Para incluir alguém ou completar um cargo, abra{" "}
          <Link href="/orcamento/documento-proposta" className="font-medium underline">Documento da proposta</Link>.
        </p>
      </HelpTip>
      {salvando && <span role="status" className="text-muted-foreground">Salvando…</span>}
      {estado.message && !estado.ok && <span role="alert" className="text-danger-strong">{estado.message}</span>}
    </form>
  );
}
