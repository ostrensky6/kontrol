"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  aceitarLote,
  ajustarSaldoLote,
  bloquearLote,
  desbloquearLote,
  descartarLote,
  estornarRecebimentoLote,
  excluirLote,
} from "@/lib/actions/estoque";
import type { FormState } from "@/lib/actions/cadastros";
import { MoreHorizontal } from "lucide-react";

import { DarBaixaDialog } from "@/components/estoque/DarBaixaDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HelpTip } from "@/components/common/HelpTip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ModeloQuantidadeLote } from "@/lib/estoque/baixa";
import { nomeEmbalagem, nomeEmbalagemVariavel } from "@/lib/estoque/tipo-embalagem";

type Acao = (fd: FormData) => Promise<{ ok: boolean; message?: string }>;
type ActionState = (prev: FormState, fd: FormData) => Promise<FormState>;

export function LoteAcoes({
  loteId,
  codigoLote = `LOTE-${loteId}`,
  status,
  quantidadeAtual,
  unidade,
  tipoEmbalagem,
  critico,
  validade = null,
  rotuloBaixa = "Dar baixa",
  compacto = false,
  reservado = 0,
  modeloQuantidade = "LEGADO",
  estornoDiretoPermitido = false,
  estornoRecebimento = false,
  origemRecebimento = "compra",
  responsavelPadrao = "",
  aceiteBloqueadoMotivo = null,
  podeAceitar,
  podeGerir,
  podeCorrigir = podeAceitar,
  // sem a permissão explícita, o botão de baixa não aparece (o banco recusaria)
  podeBaixar = false,
  exclusaoBloqueadaMotivo,
}: {
  loteId: number;
  codigoLote?: string;
  status: string;
  quantidadeAtual: number;
  unidade: string;
  /** tipo de embalagem do cadastro do insumo (pacote, caixa, frasco...) */
  tipoEmbalagem?: string | null;
  critico: boolean;
  /** validade efetiva (aaaa-mm-dd) */
  validade?: string | null;
  vencido?: boolean;
  /** texto do botão de baixa */
  rotuloBaixa?: string;
  /** linha de lista: só "Dar baixa" à vista; as outras ações no menu "…" */
  compacto?: boolean;
  reservado?: number;
  modeloQuantidade?: ModeloQuantidadeLote;
  estornoDiretoPermitido?: boolean;
  /** lote de compra ou pedido interno sem consumo: estorno bilateral do recebimento */
  estornoRecebimento?: boolean;
  /** de onde veio o recebimento estornável: muda só o texto do diálogo */
  origemRecebimento?: "compra" | "pedido_interno";
  /** nome (ou e-mail) de quem está logado: sugestão editável do responsável pelo aceite */
  responsavelPadrao?: string;
  /** quem registrou a chegada não aceita o próprio lote: explica por que o Aceitar sumiu */
  aceiteBloqueadoMotivo?: string | null;
  /** permissão "Aceitar lotes" */
  podeAceitar: boolean;
  /** permissão "Bloquear e descartar lotes" */
  podeGerir: boolean;
  /** permissão "Corrigir estoque": ajustar saldo e estornar entrada */
  podeCorrigir?: boolean;
  /** permissão "Dar baixa e registrar entradas" */
  podeBaixar?: boolean;
  /**
   * Exclusão definitiva (0147, permissão "Corrigir estoque"). Quando há
   * motivo, o botão não aparece e o motivo é mostrado no lugar.
   * undefined: a tela não oferece exclusão (ex.: listas).
   */
  exclusaoBloqueadaMotivo?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const executando = useRef(false);
  const [modal, setModal] = useState<null | "aceitar" | "estornar" | "bloquear" | "descartar" | "ajuste" | "excluir">(null);
  const [motivo, setMotivo] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [state, setState] = useState<FormState>({ ok: false });

  function fd(extra: Record<string, string> = {}) {
    const f = new FormData();
    f.set("lote_id", String(loteId));
    for (const [k, v] of Object.entries(extra)) f.set(k, v);
    return f;
  }
  function run(action: Acao, extra: Record<string, string> = {}) {
    if (executando.current) return;
    executando.current = true;
    start(async () => {
      try {
        const res = await action(fd(extra));
        setState(res);
        if (res.ok) {
          setModal(null);
          setMotivo("");
          setQuantidade("");
          setResponsavel("");
          setState({ ok: false });
          router.refresh();
        }
      } catch (error) {
        setState({
          ok: false,
          message: error instanceof Error ? error.message : "Não foi possível concluir a ação.",
        });
      } finally {
        executando.current = false;
      }
    });
  }
  function runState(action: ActionState, extra: Record<string, string>) {
    if (executando.current) return;
    executando.current = true;
    start(async () => {
      try {
        const res = await action({ ok: false }, fd(extra));
        setState(res);
        if (res.ok) {
          setModal(null);
          setMotivo("");
          setQuantidade("");
          setResponsavel("");
          router.refresh();
        }
      } catch (error) {
        setState({
          ok: false,
          message: error instanceof Error ? error.message : "Não foi possível concluir a ação.",
        });
      } finally {
        executando.current = false;
      }
    });
  }

  function excluirDefinitivo() {
    if (executando.current) return;
    executando.current = true;
    start(async () => {
      try {
        const res = await excluirLote({ ok: false }, fd({ motivo }));
        setState(res);
        // O lote deixa de existir: volta para o estoque em vez de recarregar a página dele.
        if (res.ok) router.push("/estoque");
      } catch (error) {
        setState({
          ok: false,
          message: error instanceof Error ? error.message : "Não foi possível concluir a ação.",
        });
      } finally {
        executando.current = false;
      }
    });
  }

  function fechar() {
    setModal(null);
    setState({ ok: false });
    setMotivo("");
    setQuantidade("");
    setResponsavel("");
  }

  const rotuloMotivo =
    modal === "aceitar"
      ? "Critério de aceite"
      : modal === "estornar"
        ? "Motivo do estorno"
        : modal === "bloquear"
          ? "Motivo do bloqueio"
          : modal === "descartar"
            ? "Justificativa do descarte"
            : modal === "excluir"
              ? "Motivo da exclusão"
              : "Motivo do ajuste";
  const btn = "toque rounded px-2 py-1 text-xs font-medium disabled:opacity-50";
  const loteAtivo = status === "aceito" || status === "em_uso";
  const emEmbalagens = modeloQuantidade === "EMBALAGEM_FECHADA";

  // As ações que não são a baixa: na lista viram o menu "…" (8.3 da revisão de 11/11); na página do lote, botões.
  type Secundaria = "estornar" | "bloquear" | "ajuste" | "descartar" | "excluir";
  const secundarias: { chave: Secundaria; rotulo: string; tom: "perigo" | "atencao" | "info" }[] = [
    ...(status === "quarentena" && estornoDiretoPermitido && podeCorrigir
      ? [{ chave: "estornar" as const, rotulo: "Estornar entrada", tom: "perigo" as const }]
      : []),
    ...(estornoRecebimento && podeCorrigir && (status === "quarentena" || status === "aceito")
      ? [{ chave: "estornar" as const, rotulo: "Estornar recebimento", tom: "perigo" as const }]
      : []),
    ...(loteAtivo && podeGerir ? [{ chave: "bloquear" as const, rotulo: "Bloquear", tom: "atencao" as const }] : []),
    ...(loteAtivo && podeCorrigir ? [{ chave: "ajuste" as const, rotulo: "Ajustar", tom: "info" as const }] : []),
    ...(status !== "consumido" && status !== "descartado" && podeGerir
      ? [{ chave: "descartar" as const, rotulo: "Descartar", tom: "perigo" as const }]
      : []),
    ...(podeCorrigir && exclusaoBloqueadaMotivo === null
      ? [{ chave: "excluir" as const, rotulo: "Excluir lote", tom: "perigo" as const }]
      : []),
  ];
  // desbloquear não abre diálogo: roda direto, fora da lista (a regra de refs do React pede o handler à parte)
  const podeDesbloquear = status === "bloqueado" && podeGerir;
  const classeTom = {
    perigo: "text-danger-strong hover:bg-danger-soft",
    atencao: "text-warning-strong hover:bg-warning-soft",
    info: "text-info-strong hover:bg-info-soft",
  } as const;

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {status === "quarentena" && podeAceitar && !aceiteBloqueadoMotivo && (
        <button disabled={pending} onClick={() => {
            setState({ ok: false });
            setResponsavel(responsavelPadrao);
            setModal("aceitar");
          }} className={`${btn} text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/30`}>
          Aceitar
        </button>
      )}
      {status === "quarentena" && podeAceitar && aceiteBloqueadoMotivo && (
        <span className="text-xs text-muted-foreground">{aceiteBloqueadoMotivo}</span>
      )}
      {/* vencido também: o diálogo só aceita o motivo Vencimento (0117) */}
      {loteAtivo && podeBaixar && (
        <DarBaixaDialog
          lotes={[{ id: loteId, codigoLote, validade, quantidadeAtual, reservado, modeloQuantidade, status }]}
          unidade={unidade}
          tipoEmbalagem={tipoEmbalagem}
          triggerLabel={rotuloBaixa}
          triggerClassName={compacto ? `${btn} border border-border text-foreground hover:bg-muted` : `${btn} text-danger-strong hover:bg-danger-soft`}
        />
      )}
      {compacto && (secundarias.length > 0 || podeDesbloquear) ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="h-11 w-11 md:h-7 md:w-7" disabled={pending} aria-label={`Mais ações do lote ${codigoLote}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {podeDesbloquear && (
              <DropdownMenuItem onSelect={() => run(desbloquearLote)}>{pending ? "Desbloqueando…" : "Desbloquear"}</DropdownMenuItem>
            )}
            {secundarias.map((item) => (
              <DropdownMenuItem
                key={`${item.chave}-${item.rotulo}`}
                variant={item.tom === "perigo" ? "destructive" : "default"}
                onSelect={() => setModal(item.chave)}
              >
                {item.rotulo}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <>
          {podeDesbloquear && (
            <button aria-busy={pending} disabled={pending} onClick={() => run(desbloquearLote)} className={`${btn} ${classeTom.info}`}>
              {pending ? "Desbloqueando…" : "Desbloquear"}
            </button>
          )}
          {secundarias.map((item) => (
            <button
              key={`${item.chave}-${item.rotulo}`}
              type="button"
              disabled={pending}
              onClick={() => setModal(item.chave)}
              className={`${btn} ${classeTom[item.tom]}`}
            >
              {item.rotulo}
            </button>
          ))}
        </>
      )}
      {!podeAceitar && !podeGerir && status === "quarentena" && (
        <span className="text-xs text-muted-foreground/80">aguardando aceitação</span>
      )}
      {state.message && !state.ok && !modal && (
        <span role="alert" className="basis-full rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {state.message}
        </span>
      )}

      {state.ok && state.message && !modal && (
        <span role="status" aria-live="polite" className="basis-full rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-800 dark:bg-brand-950/50 dark:text-brand-300">
          {state.message}
        </span>
      )}

      <Dialog
        open={modal !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !pending) fechar();
        }}
      >
        <DialogContent className="max-w-sm text-left" showCloseButton={false}>
          <DialogHeader>
            <div className="flex items-center gap-1">
              <DialogTitle>
                {modal === "aceitar"
                  ? "Aceitar lote"
                  : modal === "estornar"
                    ? estornoRecebimento ? "Estornar recebimento" : "Estornar entrada"
                  : modal === "bloquear"
                  ? "Bloquear lote"
                  : modal === "descartar"
                    ? "Descartar lote"
                    : modal === "excluir"
                      ? "Excluir lote definitivamente"
                      : "Ajustar saldo"}
              </DialogTitle>
              {modal === "estornar" && (
                <HelpTip title="Estorno de entrada">
                  <p>
                    Corrige uma entrada lançada por engano <b>sem apagar o histórico</b>: um movimento
                    compensatório zera o saldo do lote.
                  </p>
                  <p>
                    {estornoRecebimento
                      ? "Lote de compra ou de pedido: o estorno também devolve a quantidade ao item, que volta a aguardar a chegada."
                      : "Só aparece para lotes em quarentena que não vieram de um pedido."}
                  </p>
                </HelpTip>
              )}
              {modal === "ajuste" && (
                <HelpTip title="Ajuste de saldo">
                  <p>
                    Use quando a contagem física não bate com o sistema. O novo saldo substitui o
                    atual e a <b>diferença</b> fica registrada com o motivo.
                  </p>
                </HelpTip>
              )}
            </div>
            <DialogDescription className="text-xs">
              {modal === "aceitar"
                ? critico
                  ? "Material crítico precisa de responsável e critério de aceite antes de ficar disponível."
                  : "Registre a liberação do lote para uso."
                : modal === "estornar"
                  ? estornoRecebimento
                    ? origemRecebimento === "pedido_interno"
                      ? "O saldo do lote será zerado e o pedido volta a aguardar essa chegada. O histórico é mantido."
                      : "O saldo do lote será zerado e a compra volta a aguardar esse recebimento. O histórico é mantido."
                    : "O saldo do lote será zerado; o histórico é mantido."
                : modal === "bloquear"
                ? "Informe o motivo do bloqueio (não conformidade, recall, investigação…)."
                : modal === "descartar"
                  ? "Informe a justificativa do descarte. O saldo será zerado."
                : modal === "excluir"
                  ? "Para lote lançado por engano. Apaga o lote com as movimentações, reservas, contagens e códigos dele; saldos e relatórios passados mudam. Não pode ser desfeito; a auditoria guarda o que foi apagado e o motivo."
                  : `Informe o saldo contado no inventário. Saldo atual: ${quantidadeAtual} ${emEmbalagens ? nomeEmbalagemVariavel(tipoEmbalagem) : unidade}.`}
            </DialogDescription>
          </DialogHeader>
          {modal === "ajuste" && (
            <div>
              <label htmlFor={`lote-${loteId}-saldo-contado`} className="block text-xs font-medium text-muted-foreground">
                Saldo contado{emEmbalagens ? ` (número inteiro de ${nomeEmbalagem(tipoEmbalagem, 2)})` : ""}
                <span className="text-danger-strong"> *</span>
              </label>
              <input
                id={`lote-${loteId}-saldo-contado`}
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                type="number"
                step={emEmbalagens ? 1 : "any"}
                min="0"
                className="mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-medium text-brand-700 dark:text-brand-300"
              />
              {state.errors?.quantidade_nova && <p className="mt-1 text-xs text-danger-strong">{state.errors.quantidade_nova}</p>}
            </div>
          )}
          {modal === "aceitar" && (
            <div>
              <label htmlFor={`lote-${loteId}-responsavel`} className="block text-xs font-medium text-muted-foreground">
                Responsável {critico && <span className="text-danger-strong">*</span>}
              </label>
              <input
                id={`lote-${loteId}-responsavel`}
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                autoComplete="off"
                className="mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-medium text-brand-700 dark:text-brand-300"
              />
            </div>
          )}
          <div>
            <label htmlFor={`lote-${loteId}-motivo`} className="block text-xs font-medium text-muted-foreground">
              {rotuloMotivo}
              {modal !== "aceitar" || critico ? <span className="text-danger-strong"> *</span> : null}
            </label>
            <textarea
              id={`lote-${loteId}-motivo`}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-medium text-brand-700 dark:text-brand-300"
            />
            {state.errors?.motivo && <p className="mt-1 text-xs text-danger-strong">{state.errors.motivo}</p>}
          </div>
          {state.message && !state.ok && (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
              {state.message}
            </p>
          )}
          <DialogFooter>
            <button
              type="button"
              onClick={fechar}
              disabled={pending}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
            >
              Voltar
            </button>
            <button
              type="button"
              aria-busy={pending}
              disabled={
                pending ||
                (modal !== "aceitar" && !motivo.trim()) ||
                (modal === "aceitar" && critico && (!motivo.trim() || !responsavel.trim())) ||
                (modal === "ajuste" && !quantidade)
              }
              onClick={() => {
                if (modal === "aceitar") run(aceitarLote, { criterio: motivo, responsavel });
                if (modal === "estornar") runState(estornarRecebimentoLote, { motivo });
                if (modal === "bloquear") run(bloquearLote, { motivo });
                if (modal === "descartar") run(descartarLote, { justificativa: motivo });
                if (modal === "ajuste") runState(ajustarSaldoLote, { motivo, quantidade_nova: quantidade });
                if (modal === "excluir") excluirDefinitivo();
              }}
              /* KAT-04: cada fundo com o texto pareado ao tema (no escuro os fundos clareiam e o texto escurece) */
              className={`rounded-md px-4 py-1.5 text-sm font-medium disabled:opacity-50 ${
                modal === "bloquear"
                  ? "bg-warning-strong text-white hover:bg-warning-strong/90 dark:text-neutral-950"
                  : modal === "aceitar"
                    ? "bg-brand-600 text-white hover:bg-brand-500"
                  : modal === "ajuste"
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              }`}
            >
              {pending
                ? "Processando…"
                 : modal === "aceitar"
                   ? "Aceitar"
                 : modal === "estornar"
                   ? "Confirmar estorno"
                 : modal === "bloquear"
                  ? "Bloquear"
                  : modal === "descartar"
                    ? "Descartar"
                    : modal === "excluir"
                      ? "Excluir definitivamente"
                      : "Ajustar saldo"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </span>
  );
}
