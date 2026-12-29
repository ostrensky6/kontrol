"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import type { FormState } from "@/lib/actions/cadastros";
import { ligarInsumosDasReceitas } from "@/lib/actions/ligacao-insumos";
import { conferirUnidade, type GrupoSemLigacao } from "@/lib/analises/ligacao-insumos";
import { formatCurrency } from "@/lib/formatters";
import { enviarSemReset } from "@/lib/formulario-sem-perda";
import { quantos } from "@/lib/plural";

export type ItemParaLigar = GrupoSemLigacao & { sugestao: { id: number; igual: boolean } | null };
type ItemDoCadastro = { id: number; nome: string; unidade: string | null; unidade_consumo: string | null; custo: number | null };

/** Uma linha por insumo das receitas; ao ligar, a escolha vale para todas as análises que o usam. */
export function LigarInsumos({
  itens,
  cadastro,
  podeLigar,
  podeCadastrar,
}: {
  itens: ItemParaLigar[];
  cadastro: ItemDoCadastro[];
  podeLigar: boolean;
  podeCadastrar: boolean;
}) {
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const [marcas, setMarcas] = useState<Record<string, boolean>>({});
  const [estado, acao, salvando] = useActionState<FormState, FormData>(ligarInsumosDasReceitas, { ok: false });
  const porId = new Map(cadastro.map((c) => [String(c.id), c]));
  const opcoes = cadastro.map((c) => ({ value: String(c.id), label: c.nome, hint: c.custo == null ? "sem preço" : undefined }));

  const linhas = itens.map((item) => {
    const chave = String(item.linhas[0]);
    const escolhido = porId.get(escolhas[chave] ?? String(item.sugestao?.id ?? "")) ?? null;
    const unidade = escolhido ? conferirUnidade(item.unidades, escolhido) : null;
    // já vem marcado só o que não deixa dúvida: mesmo nome, mesma unidade e com preço
    const seguro = escolhas[chave] === undefined && Boolean(item.sugestao?.igual) && unidade === "igual" && escolhido?.custo != null;
    return { item, chave, escolhido, unidade, marcado: marcas[chave] ?? seguro };
  });
  const marcados = linhas.filter((l) => l.marcado).length;

  return (
    <form onSubmit={enviarSemReset(acao)} aria-label="Ligar receitas ao cadastro" className="mt-3">
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {linhas.map(({ item, chave, escolhido, unidade, marcado }) => (
          <li key={chave} className="grid gap-x-4 gap-y-1.5 px-3 py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_14rem] md:items-center">
            <label className="flex min-w-0 items-start gap-2 text-sm">
              {podeLigar && (
                <Checkbox
                  name="grupo"
                  value={chave}
                  checked={marcado}
                  onChange={(e) => setMarcas((m) => ({ ...m, [chave]: e.target.checked }))}
                  className="mt-0.5 shrink-0"
                />
              )}
              <span className="min-w-0">
                <span className="font-medium">{item.nome}</span>
                <span className="block text-xs text-muted-foreground" title={item.analises.join(", ")}>
                  {quantos(item.analises.length, "análise")}
                  {item.unidades.length > 0 && ` · em ${item.unidades.join(", ")}`}
                  {!item.emUso && " · quantidade zero, não pesa no custo"}
                </span>
              </span>
            </label>
            <input type="hidden" name={`linhas_${chave}`} value={item.linhas.join(",")} />
            <input type="hidden" name={`nome_${chave}`} value={item.nome} />
            {podeLigar ? (
              <div className="min-w-0">
                <label htmlFor={`item-${chave}`} className="sr-only">Item do cadastro para {item.nome}</label>
                <Combobox
                  id={`item-${chave}`}
                  name={`insumo_${chave}`}
                  options={opcoes}
                  defaultValue={item.sugestao ? String(item.sugestao.id) : ""}
                  placeholder="Escolha o item do cadastro"
                  searchPlaceholder="Buscar no cadastro"
                  onValueChange={(valor) => {
                    setEscolhas((e) => ({ ...e, [chave]: valor }));
                    setMarcas((m) => ({ ...m, [chave]: true }));
                  }}
                />
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">{escolhido ? `Sugestão: ${escolhido.nome}` : "Sem sugestão"}</span>
            )}
            <div className="text-xs">
              {escolhido ? (
                <>
                  <span className="tabular-nums">
                    {escolhido.custo == null ? "Sem preço no cadastro" : `${formatCurrency(escolhido.custo)} por ${escolhido.unidade_consumo || escolhido.unidade || "unidade"}`}
                  </span>
                  {unidade === "diferente" && (
                    <span className="block text-warning-strong">
                      A receita usa {item.unidades.join(" e ")}. Confira a conversão no cadastro, senão o custo sai errado.
                    </span>
                  )}
                  {unidade !== "diferente" && !marcado && <span className="block text-muted-foreground">Nome parecido: confira</span>}
                </>
              ) : (
                <span className="text-muted-foreground">
                  Nada parecido no cadastro.{" "}
                  {podeCadastrar && (
                    <Link href="/cadastros/insumos?novo=1" className="font-medium text-primary hover:underline">Cadastrar</Link>
                  )}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      {podeLigar ? (
        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-sm">
          <MensagemAcao estado={estado} />
          <Button type="submit" size="sm" className="ml-auto" disabled={marcados === 0 || salvando}>
            {salvando ? "Ligando..." : `Ligar ${quantos(marcados, "marcado")}`}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Para ligar, peça a permissão “Editar análises” à coordenação.</p>
      )}
    </form>
  );
}
