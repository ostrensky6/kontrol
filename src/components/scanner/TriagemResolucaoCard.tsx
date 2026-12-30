"use client";

import { useActionState, useState } from "react";
import { Archive, CheckCircle2, Loader2, PlusCircle } from "lucide-react";
import {
  arquivarTriagemCodigoDesconhecido,
  criarInsumoMinimoDaTriagem,
  resolverTriagemComEntidadeExistente,
} from "@/lib/actions/cadastros-triagem";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import type { FormState } from "@/lib/actions/cadastros";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";

type Opcao = {
  id: number;
  label: string;
};

export type TriagemPendenteView = {
  id: number;
  codigo: string;
  formato: string | null;
  tipo_sugerido: string | null;
  criado_em: string;
};

function ErrorMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="rounded-md border border-danger-strong/30 bg-danger-soft px-3 py-2 text-sm text-danger-strong">
      {message}
    </p>
  );
}

const initialState: FormState = { ok: false, message: "" };

type TipoExistente = "insumo" | "lote" | "local";
const ROTULO_TIPO: Record<TipoExistente, string> = { insumo: "insumo", lote: "lote", local: "local" };
const ROTULO_SUGESTAO: Record<string, string> = {
  insumo_produto: "insumo",
  equipamento_unidade: "equipamento",
  pedido_compra: "compra",
  pedido_interno: "pedido",
};
const tipoInicial = (sugerido: string | null): TipoExistente => (sugerido === "lote" || sugerido === "local" ? sugerido : "insumo");

export function TriagemResolucaoCard({
  triagem,
  insumos,
  lotes,
  locais,
}: {
  triagem: TriagemPendenteView;
  insumos: Opcao[];
  lotes: Opcao[];
  locais: Opcao[];
}) {
  const [tipo, setTipo] = useState<TipoExistente>(tipoInicial(triagem.tipo_sugerido));
  const [existenteState, existenteAction, existentePending] = useActionState(
    resolverTriagemComEntidadeExistente,
    initialState,
  );
  const [insumoState, insumoAction, insumoPending] = useActionState(
    criarInsumoMinimoDaTriagem,
    initialState,
  );
  const [arquivarState, arquivarAction, arquivarPending] = useActionState(
    arquivarTriagemCodigoDesconhecido,
    initialState,
  );

  return (
    <article data-testid="triagem-codigo" className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-semibold text-foreground">
            {triagem.codigo}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Formato: {triagem.formato === "kontrol_interno" ? "código do Kontrol" : triagem.formato === "url_kontrol" ? "link do Kontrol" : "não reconhecido"} · Sugestão:{" "}
            {triagem.tipo_sugerido ? ROTULO_SUGESTAO[triagem.tipo_sugerido] ?? triagem.tipo_sugerido.replaceAll("_", " ") : "não identificado"}
          </p>
        </div>
        <span className="rounded-md bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning-strong">
          Pendente
        </span>
      </div>

      <form
        action={existenteAction}
        {...formularioSemPerda(existenteState)}
        className="mt-4 grid items-end gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
      >
        <input type="hidden" name="triagem_id" value={triagem.id} />
        <label className="grid min-w-0 gap-1 text-sm">
          <span className="font-medium text-foreground">Este código é de um</span>
          <select
            name="entidade_tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoExistente)}
            className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
          >
            <option value="insumo">Insumo</option>
            <option value="lote">Lote</option>
            <option value="local">Local</option>
          </select>
        </label>
        <div className="grid min-w-0 gap-1 text-sm">
          <label htmlFor={`entidade-${triagem.id}`} className="font-medium text-foreground">Qual {ROTULO_TIPO[tipo]}</label>
          {/* a lista acompanha o tipo: o número de um lote nunca vira o de um insumo */}
          <Combobox
            key={tipo}
            id={`entidade-${triagem.id}`}
            name="entidade_id"
            options={{ insumo: insumos, lote: lotes, local: locais }[tipo].map((opcao) => ({ value: String(opcao.id), label: opcao.label }))}
            placeholder="Escolha pelo nome"
            searchPlaceholder={`Buscar ${ROTULO_TIPO[tipo]}…`}
          />
        </div>
        <Button type="submit" disabled={existentePending}>
          {existentePending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          Vincular
        </Button>
        {existenteState.message && (
          <div className="sm:col-span-3">
            <ErrorMessage message={existenteState.errors?.entidade_id ?? existenteState.message} />
          </div>
        )}
      </form>

      <details className="mt-3 rounded-md border border-border" open={Boolean(insumoState.message) || undefined}>
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Ainda não está cadastrado: criar insumo</summary>
        <form
          action={insumoAction}
          {...formularioSemPerda(insumoState)}
          className="grid gap-3 border-t border-border p-3"
        >
          <input type="hidden" name="triagem_id" value={triagem.id} />
          <label className="grid min-w-0 gap-1 text-sm">
            <span className="font-medium text-foreground">Especificação</span>
            <input
              name="especificacao"
              className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
              required
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="font-medium text-foreground">Unidade no estoque</span>
              <input
                name="unidade"
                className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
                required
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="font-medium text-foreground">Unidade de consumo</span>
              <input
                name="unidade_consumo"
                className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
                required
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="font-medium text-foreground" title="Quantas unidades de consumo há em uma unidade do estoque. Ex.: 1 mL = 1.000 uL → 1000">Fator de conversão</span>
              <input
                name="fator_conversao"
                type="number"
                min="0.000001"
                step="any"
                className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
                required
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="font-medium text-foreground">Quantidade na embalagem</span>
              <input
                name="quantidade_embalagem"
                type="number"
                min="0.000001"
                step="any"
                className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
                required
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm">
              <span className="font-medium text-foreground">Preço da embalagem (R$)</span>
              <input
                name="custo_total_embalagem"
                type="number"
                min="0"
                step="any"
                className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2 text-sm"
              />
            </label>
          </div>
          <Button type="submit" disabled={insumoPending} className="justify-self-start">
            {insumoPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PlusCircle className="h-4 w-4" />
            )}
            Criar e vincular
          </Button>
          <ErrorMessage message={insumoState.message} />
        </form>
      </details>

      <form action={arquivarAction} {...formularioSemPerda(arquivarState)} className="mt-4 flex flex-wrap items-center gap-3">
        <input type="hidden" name="triagem_id" value={triagem.id} />
        <Button type="submit" variant="outline" disabled={arquivarPending}>
          {arquivarPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Archive className="h-4 w-4" />
          )}
          Arquivar código
        </Button>
        <ErrorMessage message={arquivarState.message} />
      </form>
    </article>
  );
}
