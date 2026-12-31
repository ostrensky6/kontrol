"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Camera, Keyboard, Loader2, ScanLine } from "lucide-react";
import { toast } from "sonner";

import { HelpTip } from "@/components/common/HelpTip";
import { CampoPrecoChegada } from "@/components/compras/CampoPrecoChegada";
import { LerRotuloComIa } from "@/components/estoque/LerRotuloComIa";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { receberItemPedido } from "@/lib/actions/compras";
import type { PrecosDaChegada } from "@/lib/compras/preco-chegada";
import { nomeEmbalagem, nomeEmbalagemMaiusculo } from "@/lib/estoque/tipo-embalagem";
import {
  resolverCodigoRecebimentoInterno,
  type ResultadoScannerRecebimento,
} from "@/lib/actions/scanner";
import {
  iniciarLeitorCamera,
  type ScannerCameraControls,
} from "@/components/scanner/zxing-adapter";

type StatusCamera = "parada" | "iniciando" | "ativa" | "erro";

export type ItemCompraRecebivel = {
  id: number;
  pedidoId: number;
  quantidade: number;
  quantidadeRecebida: number;
  insumoId: number | null;
  insumoDescricao: string | null;
  unidade: string | null;
  /** Item comprado em embalagens fechadas (0123): quantidade inteira e conteúdo de cada embalagem. */
  emFrascos?: boolean;
  conteudoEmbalagem?: number | null;
  /** tipo de embalagem do cadastro do insumo (pacote, caixa, frasco...); sem ele, "embalagem" */
  tipoEmbalagem?: string | null;
} & PrecosDaChegada;

const textoDoNumero = (valor: number | null | undefined) => (valor == null ? "" : String(valor));

export function ScannerRecebimentoCompra({
  item,
  locais = [],
}: {
  item: ItemCompraRecebivel;
  /** onde o lote vai ficar guardado (opcional, CAD2-8) */
  locais?: { id: number; nome: string }[];
}) {
  const router = useRouter();
  const uid = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<ScannerCameraControls | null>(null);
  // Muda a cada parada: uma câmera que termina de iniciar depois de o diálogo
  // fechar (permissão concedida tarde) é desligada em vez de ficar ligada.
  const sessaoCameraRef = useRef(0);
  const codigoScannerRef = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [operacaoId, setOperacaoId] = useState("");
  const [recebimentoPending, startRecebimentoTransition] = useTransition();
  const [scanPending, startScanTransition] = useTransition();
  const [codigoScanner, setCodigoScanner] = useState("");
  const [codigoLote, setCodigoLote] = useState("");
  const [validade, setValidade] = useState("");
  const [resultadoScanner, setResultadoScanner] = useState<ResultadoScannerRecebimento | null>(null);
  const [aplicacaoMessage, setAplicacaoMessage] = useState<string | null>(null);
  const [erroRecebimento, setErroRecebimento] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<StatusCamera>("parada");
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const cameraLigada = cameraStatus === "iniciando" || cameraStatus === "ativa";
  const saldoPendente = Math.max(0, item.quantidade - item.quantidadeRecebida);
  // Campos controlados: o React limpa campos não controlados ao fim de cada envio,
  // inclusive quando o banco recusa; a quantidade voltava ao total pendente e um
  // segundo "Confirmar" registrava mais frascos do que chegaram.
  const [quantidade, setQuantidade] = useState(String(saldoPendente));
  const [conteudo, setConteudo] = useState(textoDoNumero(item.conteudoEmbalagem));
  const [preco, setPreco] = useState(textoDoNumero(item.precoCompra));
  const [localId, setLocalId] = useState("");

  function pararCamera(status: StatusCamera = "parada") {
    sessaoCameraRef.current += 1;
    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraStatus(status);
  }

  function abrir() {
    setOperacaoId((atual) => atual || crypto.randomUUID());
    if (!aberto) {
      setQuantidade(String(saldoPendente));
      setConteudo(textoDoNumero(item.conteudoEmbalagem));
      setPreco(textoDoNumero(item.precoCompra));
      setLocalId("");
    }
    setAberto(true);
  }

  useEffect(() => {
    return () => {
      sessaoCameraRef.current += 1;
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  function fechar() {
    if (recebimentoPending || scanPending) return;
    pararCamera();
    setAberto(false);
  }

  // Esc, clique fora, "Fechar" e "Cancelar" passam por aqui: a câmera sempre para.
  function alternar(abrirDialogo: boolean) {
    if (abrirDialogo) abrir();
    else fechar();
  }

  function aplicarResultadoScan(resultado: ResultadoScannerRecebimento) {
    setResultadoScanner(resultado);
    setAplicacaoMessage(null);

    if (!resultado.ok || !resultado.encontrado) return;

    if (item.insumoId && resultado.insumoId !== item.insumoId) {
      setAplicacaoMessage(
        `Código aponta para o insumo #${resultado.insumoId}, mas este item do pedido é do insumo #${item.insumoId}.`,
      );
      return;
    }

    if (resultado.tipo === "lote") {
      if (resultado.loteCodigo) setCodigoLote(resultado.loteCodigo);
      if (resultado.validade) setValidade(resultado.validade);
      setAplicacaoMessage("Lote compatível identificado. Confira os campos antes de confirmar.");
      return;
    }

    setAplicacaoMessage("Insumo compatível identificado. Confira quantidade, validade e código do lote.");
  }

  function resolverScanner(codigo: string) {
    const codigoLimpo = codigo.trim();
    if (!codigoLimpo) {
      setResultadoScanner({ ok: false, message: "Informe um código para resolver." });
      return;
    }

    startScanTransition(async () => {
      const resultado = await resolverCodigoRecebimentoInterno(codigoLimpo);
      aplicarResultadoScan(resultado);
    });
  }

  async function iniciarCamera() {
    const video = videoRef.current;
    if (!video) return;

    pararCamera();
    const sessao = sessaoCameraRef.current;
    setCameraStatus("iniciando");
    setCameraMessage(null);

    try {
      const controles = await iniciarLeitorCamera(video, (codigoLido) => {
        setCodigoScanner(codigoLido);
        resolverScanner(codigoLido);
      });
      if (sessao !== sessaoCameraRef.current) {
        // o diálogo fechou (ou a câmera foi parada) enquanto iniciava
        controles.stop();
        return;
      }
      controlsRef.current = controles;
      setCameraStatus("ativa");
    } catch (error) {
      if (sessao !== sessaoCameraRef.current) return;
      setCameraStatus("erro");
      setCameraMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível acessar a câmera. Digite o código.",
      );
    }
  }

  function action(formData: FormData) {
    setErroRecebimento(null);
    startRecebimentoTransition(async () => {
      try {
        const resultado = await receberItemPedido(formData);
        if (!resultado.ok) {
          setErroRecebimento(resultado.message ?? "Não foi possível receber o item.");
          return;
        }
        toast.success(resultado.message);
        setOperacaoId(crypto.randomUUID());
        // a próxima entrega é outro lote: nada desta pode sobrar no formulário
        setCodigoLote("");
        setValidade("");
        setCodigoScanner("");
        setResultadoScanner(null);
        setAplicacaoMessage(null);
        pararCamera();
        setAberto(false);
        router.refresh();
      } catch (error) {
        setErroRecebimento(error instanceof Error ? error.message : "Não foi possível receber o item.");
      }
    });
  }

  const inp =
    "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";
  const scanInput =
    "h-9 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

  function focoInicial(event: Event) {
    // Leitor de código USB/Bluetooth "digita" no campo focado. Em tela de toque
    // não abre o teclado por cima da câmera: fica o foco padrão do diálogo.
    if (!codigoScannerRef.current || !window.matchMedia?.("(pointer: fine)").matches) return;
    event.preventDefault();
    codigoScannerRef.current.focus();
  }

  return (
    <Dialog open={aberto} onOpenChange={alternar}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-500"
        >
          <ScanLine className="h-3.5 w-3.5" />
          Registrar chegada
        </button>
      </DialogTrigger>

      <DialogContent
        className="max-h-[92dvh] max-w-2xl gap-0 overflow-y-auto rounded-xl text-left"
        onOpenAutoFocus={focoInicial}
      >
        <DialogHeader className="gap-0 pr-6">
          <div className="flex items-center gap-1">
            <DialogTitle>Registrar chegada do item</DialogTitle>
            <HelpTip title="Recebimento com leitor">
              <p>
                A leitura do código só preenche ou confere os campos. O item é recebido quando você
                clica em <b>Confirmar chegada</b>.
              </p>
              <p>Ao confirmar, o lote já fica disponível no estoque.</p>
            </HelpTip>
          </div>
          <DialogDescription className="mt-1 text-xs">
            {item.insumoDescricao ?? `Insumo #${item.insumoId ?? "-"}`}
            {item.emFrascos
              ? ` · ${nomeEmbalagem(item.tipoEmbalagem, 2)}${item.conteudoEmbalagem ? ` de ${item.conteudoEmbalagem} ${item.unidade ?? ""}` : ""}`
              : item.unidade ? ` · ${item.unidade}` : ""}
          </DialogDescription>
        </DialogHeader>

        <section aria-labelledby={`${uid}-ler-codigo`} className="mt-4 rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={`${uid}-ler-codigo`} className="inline-flex items-center gap-2 text-sm font-semibold">
              <ScanLine className="h-4 w-4 text-brand-600 dark:text-brand-300" />
              Ler código
            </h3>
            <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
              {cameraStatus === "ativa"
                ? "Câmera ativa"
                : cameraStatus === "iniciando"
                  ? "Iniciando câmera"
                  : "Digitação disponível"}
            </span>
          </div>

          <div className={`mt-3 overflow-hidden rounded-md border border-border bg-card ${cameraLigada ? "" : "hidden"}`}>
            <video ref={videoRef} muted playsInline className="aspect-video w-full bg-card object-cover" />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={iniciarCamera}
              disabled={cameraStatus === "iniciando" || scanPending || recebimentoPending}
              className="toque inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {cameraStatus === "iniciando" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              Usar câmera
            </button>
            {cameraLigada && (
            <button
              type="button"
              onClick={() => pararCamera()}
              disabled={recebimentoPending}
              className="toque rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              Parar câmera
            </button>
            )}
          </div>

          {/* região fixa: o leitor de tela anuncia o aviso da câmera quando ele aparece */}
          <div aria-live="polite">
            {cameraMessage && (
              <p className="mt-3 flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning-strong">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {cameraMessage}
              </p>
            )}
          </div>

          <div className="mt-3 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <label htmlFor={`${uid}-codigo-scanner`} className="sr-only">
                Código da etiqueta ou do fornecedor
              </label>
              <Keyboard
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/80"
              />
              <input
                ref={codigoScannerRef}
                id={`${uid}-codigo-scanner`}
                autoComplete="off"
                value={codigoScanner}
                onChange={(event) => setCodigoScanner(event.target.value)}
                className={`${scanInput} pl-8`}
                placeholder="Código da etiqueta ou do fornecedor"
              />
            </div>
            <button
              type="button"
              onClick={() => resolverScanner(codigoScanner)}
              disabled={scanPending || recebimentoPending || codigoScanner.trim().length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              {scanPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Procurar
            </button>
          </div>

          {/* região fixa: o resultado de cada leitura é anunciado */}
          <div role="status" aria-live="polite" aria-atomic="true">
          {resultadoScanner && (
            <div
              className={`mt-3 rounded-md px-3 py-2 text-xs ${
                resultadoScanner.ok && resultadoScanner.encontrado && !aplicacaoMessage?.startsWith("Código aponta")
                  ? "bg-brand-50 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300"
                  : "bg-warning-soft text-warning-strong"
              }`}
            >
              <p>{aplicacaoMessage ?? resultadoScanner.message}</p>
              {resultadoScanner.ok && resultadoScanner.encontrado && (
                <p className="mt-1 font-medium">
                  {resultadoScanner.insumoDescricao ?? `Insumo #${resultadoScanner.insumoId}`}
                  {resultadoScanner.loteCodigo ? ` · lote ${resultadoScanner.loteCodigo}` : ""}
                </p>
              )}
              {resultadoScanner.ok && !resultadoScanner.encontrado && (
                <Link href={resultadoScanner.triagemUrl} className="mt-1 inline-block font-medium underline">
                  Abrir triagem
                </Link>
              )}
            </div>
          )}
          </div>
        </section>

        <form action={action} className="mt-4 grid grid-cols-2 gap-3">
          <input type="hidden" name="item_id" value={item.id} />
          <input type="hidden" name="pedido_id" value={item.pedidoId} />
          <input type="hidden" name="operacao_id" value={operacaoId} />
          <LerRotuloComIa insumoId={item.insumoId} />
          <div className="col-span-1">
            <label htmlFor={`${uid}-quantidade`} className="block text-xs font-medium text-muted-foreground">
              {item.emFrascos ? `${nomeEmbalagemMaiusculo(item.tipoEmbalagem)} que chegaram` : "Quantidade"}
            </label>
            <input
              id={`${uid}-quantidade`}
              name="quantidade_recebida"
              type="number"
              step={item.emFrascos ? "1" : "any"}
              min={item.emFrascos ? "1" : "0.0000001"}
              max={saldoPendente}
              value={quantidade}
              onChange={(event) => setQuantidade(event.target.value)}
              className={inp}
            />
          </div>
          <div className="col-span-1">
            <label htmlFor={`${uid}-validade`} className="block text-xs font-medium text-muted-foreground">
              Validade
            </label>
            <input
              id={`${uid}-validade`}
              name="validade"
              type="date"
              value={validade}
              onChange={(event) => setValidade(event.target.value)}
              className={inp}
            />
          </div>
          {item.emFrascos && (
            <div className="col-span-2">
              {/* o "?" fica ao lado do rótulo, fora do <label>: botão dentro de rótulo confunde leitor de tela */}
              <div className="flex items-center gap-1">
                <label htmlFor={`${uid}-conteudo`} className="text-xs font-medium text-muted-foreground">
                  Conteúdo de cada {nomeEmbalagem(item.tipoEmbalagem, 1)} ({item.unidade ?? "unidade do cadastro"})
                </label>
                <HelpTip title="Conteúdo da embalagem">
                  <p>Preencha só se a embalagem veio diferente do cadastro.</p>
                  <p>O conteúdo vale só para este lote; a compra continua com o conteúdo pedido.</p>
                </HelpTip>
              </div>
              <input
                id={`${uid}-conteudo`}
                name="conteudo_embalagem"
                type="number"
                step="any"
                min="0.0000001"
                value={conteudo}
                onChange={(event) => setConteudo(event.target.value)}
                aria-describedby={`${uid}-conteudo-ajuda`}
                className={inp}
              />
              <p id={`${uid}-conteudo-ajuda`} className="mt-1 text-xs text-muted-foreground">
                Altere só se a embalagem chegou diferente do cadastro.
              </p>
            </div>
          )}
          <div className="col-span-2">
            <CampoPrecoChegada
              id={`${uid}-preco`}
              medida={{ emEmbalagens: Boolean(item.emFrascos), tipoEmbalagem: item.tipoEmbalagem, unidade: item.unidade }}
              precos={item}
              conteudo={Number(conteudo) || null}
              valor={preco}
              aoMudar={setPreco}
              className={inp}
            />
          </div>
          {locais.length > 0 && (
            <div className="col-span-2">
              <label htmlFor={`${uid}-local`} className="block text-xs font-medium text-muted-foreground">
                Local de guarda (opcional)
              </label>
              <select
                id={`${uid}-local`}
                name="local_id"
                value={localId}
                onChange={(event) => setLocalId(event.target.value)}
                className={inp}
              >
                <option value="">Definir depois</option>
                {locais.map((local) => (
                  <option key={local.id} value={local.id}>{local.nome}</option>
                ))}
              </select>
            </div>
          )}
          <div className="col-span-2">
            <label htmlFor={`${uid}-codigo-lote`} className="block text-xs font-medium text-muted-foreground">
              Código do lote
            </label>
            <input
              id={`${uid}-codigo-lote`}
              name="codigo"
              type="text"
              value={codigoLote}
              onChange={(event) => setCodigoLote(event.target.value)}
              className={inp}
            />
          </div>

          {erroRecebimento && (
            <p role="alert" className="col-span-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
              {erroRecebimento}
            </p>
          )}

          <div className="col-span-2 mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={fechar}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
            >
              Cancelar
            </button>
            <button
              disabled={recebimentoPending || scanPending}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              {recebimentoPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {recebimentoPending ? "Registrando…" : "Confirmar chegada"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
