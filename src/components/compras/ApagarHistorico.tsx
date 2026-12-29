"use client";

import Link from "next/link";
import { useActionState, useId, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";

import { StatusBadge } from "@/components/app/StatusBadge";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { SubmitButton } from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apagarHistoricoCompras } from "@/lib/actions/historico-compras";
import {
  PALAVRA_DE_CONFIRMACAO,
  fraseDosLotes,
  paraFormulario,
  periodoDoResumo,
  problemaDoPeriodo,
  processosDoPeriodo,
  quantosSaem,
  resumirProcessos,
  type ProcessoCompra,
} from "@/lib/compras/historico";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/erros";
import { formatDate } from "@/lib/formatters";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";
import { pedidoInternoNumero } from "@/lib/pedido/status";

const LINHAS_DE_INICIO = 50;

function nomeDoProcesso(processo: ProcessoCompra) {
  const pedido = processo.pedidos[0];
  return pedido ? `o pedido ${pedidoInternoNumero(pedido.id)}` : `a compra #${processo.compras[0]?.id}`;
}

/** A situação do pedido vale para o processo; compra sem pedido mostra a dela. */
function situacaoDoProcesso(processo: ProcessoCompra) {
  return (processo.pedidos[0] ?? processo.compras[0])?.status ?? "";
}

/**
 * Escolher o que sai (tudo ou um período), conferir a lista e apagar. Quem
 * chega aqui é o administrador; nada sai antes de digitar APAGAR.
 */
export function ApagarHistorico({ processos }: { processos: ProcessoCompra[] }) {
  const id = useId();
  const [tudo, setTudo] = useState(true);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [incluirAndamento, setIncluirAndamento] = useState(false);
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(new Set());
  const [listaInteira, setListaInteira] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");

  const [estado, enviar] = useActionState(async (prev: EstadoAcao, form: FormData) => {
    const resultado = await apagarHistoricoCompras(prev, form);
    if (resultado.ok) {
      setConfirmando(false);
      setConfirmacao("");
      setDesmarcados(new Set());
      setIncluirAndamento(false);
    }
    return resultado;
  }, ESTADO_INICIAL);

  const problema = problemaDoPeriodo({ tudo, de, ate });
  const noPeriodo = useMemo(() => processosDoPeriodo(processos, { tudo, de, ate }), [processos, tudo, de, ate]);
  const emAndamento = noPeriodo.filter((p) => !p.encerrado).length;
  const naLista = incluirAndamento ? noPeriodo : noPeriodo.filter((p) => p.encerrado);
  const marcados = naLista.filter((p) => !desmarcados.has(p.chave));
  const resumo = resumirProcessos(marcados);
  const visiveis = listaInteira ? naLista : naLista.slice(0, LINHAS_DE_INICIO);

  function marcar(chaves: string[], sim: boolean) {
    setDesmarcados((antes) => {
      const depois = new Set(antes);
      for (const chave of chaves) {
        if (sim) depois.delete(chave);
        else depois.add(chave);
      }
      return depois;
    });
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <h2 id={`${id}-titulo`} className="sr-only">
        O que apagar
      </h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <legend className="sr-only">Quanto do histórico</legend>
          <label className="toque inline-flex items-center gap-1.5">
            <input type="radio" name={`${id}-quanto`} checked={tudo} onChange={() => setTudo(true)} />
            Tudo
          </label>
          <label className="toque inline-flex items-center gap-1.5">
            <input type="radio" name={`${id}-quanto`} checked={!tudo} onChange={() => setTudo(false)} />
            Um período
          </label>
        </fieldset>
        {!tudo && (
          <div className="flex flex-wrap items-center gap-2" title="Conta o dia em que o pedido foi aberto">
            <label htmlFor={`${id}-de`}>Abertos de</label>
            <Input id={`${id}-de`} type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} className="w-auto" />
            <label htmlFor={`${id}-ate`}>até</label>
            <Input id={`${id}-ate`} type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} className="w-auto" />
          </div>
        )}
        {emAndamento > 0 && (
          <label className="toque inline-flex items-center gap-1.5">
            <Checkbox checked={incluirAndamento} onChange={(e) => setIncluirAndamento(e.target.checked)} />
            Incluir o que está em andamento ({emAndamento})
          </label>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-3">
        <div className="min-w-0 text-sm" role="status" aria-live="polite">
          {problema ? (
            <p className="text-muted-foreground">{problema}</p>
          ) : marcados.length === 0 ? (
            <p className="text-muted-foreground">
              {naLista.length > 0
                ? "Nenhum marcado na lista."
                : emAndamento > 0
                  ? "Aqui só há compras em andamento. Marque a caixa acima para incluir."
                  : "Nenhuma compra para apagar."}
            </p>
          ) : (
            <p>
              {resumo.pedidos + resumo.compras === 1 ? "Vai sair" : "Vão sair"} <b>{quantosSaem(resumo)}</b> {periodoDoResumo(resumo)}. {fraseDosLotes(resumo.lotes)}
              {resumo.emAndamento > 0 && (
                <span className="font-medium text-danger-strong"> Inclui {resumo.emAndamento} em andamento.</span>
              )}
              {!incluirAndamento && emAndamento > 0 && (
                <span className="text-muted-foreground"> {emAndamento} em andamento {emAndamento === 1 ? "fica" : "ficam"} de fora.</span>
              )}
            </p>
          )}
        </div>
        <Button type="button" variant="destructive" size="sm" disabled={marcados.length === 0} onClick={() => setConfirmando(true)}>
          <Trash2 aria-hidden="true" />
          Apagar…
        </Button>
      </div>
      <MensagemAcao estado={estado.ok ? estado : null} className="mt-2" />

      {naLista.length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <Table className="text-xs">
            <TableHeader className="bg-muted/60">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-8 w-8 px-2.5">
                  <Checkbox
                    aria-label="Marcar todos da lista"
                    checked={marcados.length === naLista.length}
                    ref={(caixa) => {
                      if (caixa) caixa.indeterminate = marcados.length > 0 && marcados.length < naLista.length;
                    }}
                    onChange={(e) => marcar(naLista.map((p) => p.chave), e.target.checked)}
                  />
                </TableHead>
                <TableHead className="h-8 whitespace-nowrap px-2.5">Aberto em</TableHead>
                <TableHead className="h-8 px-2.5">Pedido e compra</TableHead>
                <TableHead className="hidden h-8 px-2.5 sm:table-cell">Situação</TableHead>
                <TableHead className="hidden h-8 px-2.5 sm:table-cell">Projeto</TableHead>
                <TableHead className="h-8 px-2.5">No estoque</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiveis.map((processo) => (
                <TableRow key={processo.chave}>
                  <TableCell className="px-2.5 py-1.5">
                    <Checkbox
                      aria-label={`Apagar ${nomeDoProcesso(processo)}`}
                      checked={!desmarcados.has(processo.chave)}
                      onChange={(e) => marcar([processo.chave], e.target.checked)}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-2.5 py-1.5 tabular-nums">{formatDate(processo.data)}</TableCell>
                  <TableCell className="px-2.5 py-1.5">
                    {processo.pedidos.map((pedido) => (
                      <Link key={pedido.id} href={`/pedido/${pedido.id}`} className="block font-medium text-primary hover:underline">
                        {pedidoInternoNumero(pedido.id)} · {pedido.titulo ?? "sem título"}
                      </Link>
                    ))}
                    {processo.compras.map((compra) => (
                      <Link key={compra.id} href={`/compras/${compra.id}`} className="block text-muted-foreground hover:underline">
                        Compra #{compra.id}
                        {compra.fornecedor && ` · ${compra.fornecedor}`}
                      </Link>
                    ))}
                    {/* no celular a situação vem aqui: a coluna dela não cabe */}
                    <StatusBadge variante="ponto" status={situacaoDoProcesso(processo)} className="sm:hidden" />
                  </TableCell>
                  <TableCell className="hidden px-2.5 py-1.5 sm:table-cell">
                    <StatusBadge status={situacaoDoProcesso(processo)} />
                  </TableCell>
                  <TableCell className="hidden px-2.5 py-1.5 sm:table-cell">{processo.projeto ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap px-2.5 py-1.5">
                    {processo.lotes === 0 ? "—" : processo.lotes === 1 ? "1 lote fica" : `${processo.lotes} lotes ficam`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {visiveis.length < naLista.length && (
        <Button type="button" variant="link" size="sm" className="mt-1 px-0" onClick={() => setListaInteira(true)}>
          Mostrar os {naLista.length}
        </Button>
      )}

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar {quantosSaem(resumo)}?</DialogTitle>
            <DialogDescription>
              Saem do Kontrol os pedidos e as compras {periodoDoResumo(resumo)}, com itens, orçamentos, aprovações, documentos e
              chegadas. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>{fraseDosLotes(resumo.lotes)} Saldo e custos do estoque não mudam.</li>
            <li>O valor dessas compras sai das contas dos projetos.</li>
            {resumo.emAndamento > 0 && (
              <li className="font-medium text-danger-strong">
                {resumo.emAndamento} em andamento {resumo.emAndamento === 1 ? "sai" : "saem"} junto: o que falta chegar deixa de
                contar como a caminho.
              </li>
            )}
            <li>Uma cópia fica guardada em Limpezas feitas, para baixar em planilha.</li>
          </ul>
          <form action={enviar} {...formularioSemPerda(estado)} className="space-y-3">
            <input type="hidden" name="processos" value={paraFormulario(marcados)} />
            <input type="hidden" name="tudo" value={tudo ? "1" : "0"} />
            <input type="hidden" name="de" value={de} />
            <input type="hidden" name="ate" value={ate} />
            <input type="hidden" name="incluir_andamento" value={incluirAndamento ? "1" : "0"} />
            <div>
              <label htmlFor={`${id}-motivo`} className="block text-sm font-medium">
                Motivo (opcional)
              </label>
              <Input id={`${id}-motivo`} name="motivo" maxLength={300} placeholder="Ex.: compras de teste" className="mt-1" />
            </div>
            <div>
              <label htmlFor={`${id}-confirmacao`} className="block text-sm font-medium">
                Digite {PALAVRA_DE_CONFIRMACAO} para confirmar
              </label>
              <Input
                id={`${id}-confirmacao`}
                name="confirmacao"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
            <MensagemAcao estado={estado.ok ? null : estado} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Voltar
                </Button>
              </DialogClose>
              <SubmitButton
                variant="destructive"
                pendingLabel="Apagando…"
                disabled={marcados.length === 0 || confirmacao.trim().toUpperCase() !== PALAVRA_DE_CONFIRMACAO}
              >
                Apagar {quantosSaem(resumo)}
              </SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
