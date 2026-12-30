"use client";

import { unidadePara } from "@/lib/plural";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Camera, Keyboard, Loader2, ScanLine } from "lucide-react";

import { registrarContagemInventario } from "@/lib/actions/inventario";
import {
  resolverCodigoInventario,
  type ResultadoScannerInventario,
} from "@/lib/actions/scanner";
import {
  iniciarLeitorCamera,
  type ScannerCameraControls,
} from "@/components/scanner/zxing-adapter";
import { calcularDivergenciaInventario, descreverDiferencaInventario } from "@/lib/inventario/contagem";
import { HelpTip } from "@/components/common/HelpTip";
import type { FormState } from "@/lib/actions/cadastros";
import { enviarSemReset } from "@/lib/formulario-sem-perda";

type StatusCamera = "parada" | "iniciando" | "ativa" | "erro";

export type InventarioCicloOpcao = {
  id: number;
  nome: string;
};

export type InventarioLocalOpcao = {
  id: number;
  nome: string;
};

export type InventarioLoteOpcao = {
  id: number;
  codigoLote: string | null;
  quantidadeAtual: number;
  localId: number | null;
  localNome: string | null;
  insumoDescricao: string | null;
  unidade: string | null;
};

/** Insumo contado sem lote: total de embalagens fechadas (0143). */
export type InventarioInsumoOpcao = {
  id: number;
  descricao: string;
  fechadas: number;
  unidade: string | null;
};

type Alvo = "lote" | "insumo";

export function InventarioScannerPanel({
  ciclos,
  locais,
  lotes,
  insumos = [],
}: {
  ciclos: InventarioCicloOpcao[];
  locais: InventarioLocalOpcao[];
  lotes: InventarioLoteOpcao[];
  insumos?: InventarioInsumoOpcao[];
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<ScannerCameraControls | null>(null);
  const [scanPending, startScanTransition] = useTransition();
  const [submitPending, startSubmitTransition] = useTransition();
  const [codigoScanner, setCodigoScanner] = useState("");
  const [resultadoScanner, setResultadoScanner] = useState<ResultadoScannerInventario | null>(null);
  const [cameraStatus, setCameraStatus] = useState<StatusCamera>("parada");
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const cameraLigada = cameraStatus === "iniciando" || cameraStatus === "ativa";
  const uid = useId();
  const [cicloId, setCicloId] = useState(ciclos[0]?.id ? String(ciclos[0].id) : "");
  const [localId, setLocalId] = useState("");
  const [alvo, setAlvo] = useState<Alvo>(insumos.length > 0 ? "insumo" : "lote");
  const [loteId, setLoteId] = useState("");
  const [insumoId, setInsumoId] = useState("");
  const [quantidadeContada, setQuantidadeContada] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [state, setState] = useState<FormState>({ ok: false });

  const loteSelecionado = useMemo(
    () => lotes.find((lote) => String(lote.id) === loteId) ?? null,
    [loteId, lotes],
  );
  const insumoSelecionado = useMemo(
    () => insumos.find((insumo) => String(insumo.id) === insumoId) ?? null,
    [insumoId, insumos],
  );
  const quantidadeSistema =
    alvo === "insumo" ? (insumoSelecionado?.fechadas ?? 0) : (loteSelecionado?.quantidadeAtual ?? 0);
  const unidadeSelecionada = alvo === "insumo" ? insumoSelecionado?.unidade : loteSelecionado?.unidade;
  const temAlvo = alvo === "insumo" ? Boolean(insumoSelecionado) : Boolean(loteSelecionado);
  const quantidadeNumero = quantidadeContada === "" ? Number.NaN : Number(quantidadeContada);
  const divergencia = temAlvo && Number.isFinite(quantidadeNumero)
    ? calcularDivergenciaInventario(quantidadeSistema, quantidadeNumero)
    : null;

  function pararCamera(status: StatusCamera = "parada") {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraStatus(status);
  }

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
      controlsRef.current = null;
    };
  }, []);

  function aplicarInsumo(insumo: InventarioInsumoOpcao) {
    setAlvo("insumo");
    setInsumoId(String(insumo.id));
    setQuantidadeContada(String(insumo.fechadas));
  }

  function aplicarLote(lote: InventarioLoteOpcao) {
    setAlvo("lote");
    setLoteId(String(lote.id));
    setQuantidadeContada(String(lote.quantidadeAtual));
    if (lote.localId) setLocalId(String(lote.localId));
  }

  function aplicarResultado(resultado: ResultadoScannerInventario) {
    setResultadoScanner(resultado);
    if (!resultado.ok || !resultado.encontrado) return;

    if (resultado.tipo === "local") {
      setLocalId(String(resultado.id));
      return;
    }

    if (resultado.tipo === "insumo") {
      // código de barras do fabricante: conta o total de embalagens fechadas
      const insumo = insumos.find((item) => item.id === resultado.id);
      if (resultado.porInsumo) {
        aplicarInsumo(
          insumo ?? {
            id: resultado.id,
            descricao: resultado.insumoDescricao ?? `Insumo #${resultado.id}`,
            fechadas: resultado.quantidadeAtual,
            unidade: resultado.unidade,
          },
        );
      }
      return;
    }

    aplicarLote({
      id: resultado.id,
      codigoLote: resultado.loteCodigo,
      quantidadeAtual: resultado.quantidadeAtual,
      localId: resultado.localId,
      localNome: resultado.localNome,
      insumoDescricao: resultado.insumoDescricao,
      unidade: resultado.unidade,
    });
  }

  function resolverScanner(codigo: string) {
    const codigoLimpo = codigo.trim();
    if (!codigoLimpo) {
      setResultadoScanner({ ok: false, message: "Informe um código para resolver." });
      return;
    }

    startScanTransition(async () => {
      const resultado = await resolverCodigoInventario(codigoLimpo);
      aplicarResultado(resultado);
    });
  }

  async function iniciarCamera() {
    const video = videoRef.current;
    if (!video) return;

    pararCamera();
    setCameraStatus("iniciando");
    setCameraMessage(null);

    try {
      controlsRef.current = await iniciarLeitorCamera(video, (codigoLido) => {
        setCodigoScanner(codigoLido);
        resolverScanner(codigoLido);
      });
      setCameraStatus("ativa");
    } catch (error) {
      setCameraStatus("erro");
      setCameraMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível acessar a câmera. Digite o código.",
      );
    }
  }

  function salvarContagem(formData: FormData) {
    setState({ ok: false });
    startSubmitTransition(async () => {
      const result = await registrarContagemInventario({ ok: false }, formData);
      setState(result);
      if (result.ok) {
        setJustificativa("");
        router.refresh();
      }
    });
  }

  const inp =
    "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
            <ScanLine className="h-4 w-4 text-brand-600 dark:text-brand-300" />
            Contar por scanner
          </h2>
          <HelpTip title="Como contar">
            <p>
              Leia a etiqueta do <b>local</b> e depois a do <b>lote</b> (ou escolha nas listas) e
              digite a quantidade encontrada na prateleira.
            </p>
            <p>
              Sem lote: leia o <b>código de barras do fabricante</b> e digite quantas embalagens
              fechadas há do insumo. A quantidade contada vale para o total do insumo.
            </p>
            <p>
              Código não reconhecido vai para a triagem. Se a quantidade contada diferir do sistema, a
              justificativa é obrigatória.
            </p>
          </HelpTip>
        </div>
        <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
          {cameraStatus === "ativa"
            ? "Câmera ativa"
            : cameraStatus === "iniciando"
              ? "Iniciando câmera"
              : "Digitação disponível"}
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <div>
          <div className={`overflow-hidden rounded-md border border-border bg-card ${cameraLigada ? "" : "hidden"}`}>
            <video ref={videoRef} muted playsInline className="aspect-video w-full bg-card object-cover" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={iniciarCamera}
              disabled={cameraStatus === "iniciando" || scanPending || submitPending}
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
              disabled={submitPending}
              className="toque rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              Parar câmera
            </button>
            )}
          </div>

          {/* regiões fixas: aviso da câmera e resultado da leitura são anunciados */}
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
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/80" />
              <input
                value={codigoScanner}
                onChange={(event) => setCodigoScanner(event.target.value)}
                className={`${inp} mt-0 pl-8`}
                aria-label="Etiqueta do local, do lote ou código de barras"
                placeholder="Etiqueta do local, do lote ou código de barras"
              />
            </div>
            <button
              type="button"
              onClick={() => resolverScanner(codigoScanner)}
              disabled={scanPending || submitPending || codigoScanner.trim().length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              {scanPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Procurar
            </button>
          </div>

          <div role="status" aria-live="polite" aria-atomic="true">
          {resultadoScanner && (
            <div
              className={`mt-3 rounded-md px-3 py-2 text-xs ${
                resultadoScanner.ok && resultadoScanner.encontrado
                  ? "bg-brand-50 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300"
                  : "bg-warning-soft text-warning-strong"
              }`}
            >
              <p>{resultadoScanner.message}</p>
              {resultadoScanner.ok && resultadoScanner.encontrado && resultadoScanner.tipo === "lote" && (
                <p className="mt-1 font-medium">
                  {resultadoScanner.insumoDescricao ?? `Lote #${resultadoScanner.id}`}
                  {resultadoScanner.loteCodigo ? ` · ${resultadoScanner.loteCodigo}` : ""}
                </p>
              )}
              {resultadoScanner.ok && resultadoScanner.encontrado && resultadoScanner.tipo === "insumo" && (
                <p className="mt-1 font-medium">
                  {resultadoScanner.insumoDescricao ?? `Insumo #${resultadoScanner.id}`}
                </p>
              )}
              {resultadoScanner.ok && resultadoScanner.encontrado && resultadoScanner.tipo === "local" && (
                <p className="mt-1 font-medium">{resultadoScanner.nome ?? `Local #${resultadoScanner.id}`}</p>
              )}
              {resultadoScanner.ok && !resultadoScanner.encontrado && (
                <Link href={resultadoScanner.triagemUrl} className="mt-1 inline-block font-medium underline">
                  Abrir triagem
                </Link>
              )}
            </div>
          )}
          </div>
        </div>

        <form onSubmit={enviarSemReset(salvarContagem)} className="grid gap-3">
          <div>
            <label htmlFor={`${uid}-ciclo_id`} className="block text-xs font-medium text-muted-foreground">Contagem</label>
            <select
              id={`${uid}-ciclo_id`}
              name="ciclo_id"
              value={cicloId}
              onChange={(event) => setCicloId(event.target.value)}
              required
              className={inp}
            >
              <option value="">Selecione</option>
              {ciclos.map((ciclo) => (
                <option key={ciclo.id} value={ciclo.id}>
                  {ciclo.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-local_id`} className="block text-xs font-medium text-muted-foreground">Local</label>
            <select
              id={`${uid}-local_id`}
              name="local_id"
              value={localId}
              onChange={(event) => setLocalId(event.target.value)}
              className={inp}
            >
              <option value="">Sem local</option>
              {locais.map((local) => (
                <option key={local.id} value={local.id}>
                  {local.nome}
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend className="block text-xs font-medium text-muted-foreground">Contar por</legend>
            <div className="mt-1 inline-flex rounded-md border border-input p-0.5 text-xs">
              {(
                [
                  ["insumo", "Insumo (sem lote)"],
                  ["lote", "Lote"],
                ] as const
              ).map(([valor, rotulo]) => (
                <label
                  key={valor}
                  className={`toque inline-flex cursor-pointer items-center rounded px-3 py-1 ${alvo === valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                >
                  <input
                    type="radio"
                    name="_alvo"
                    value={valor}
                    checked={alvo === valor}
                    onChange={() => setAlvo(valor)}
                    className="sr-only"
                  />
                  {rotulo}
                </label>
              ))}
            </div>
          </fieldset>

          {alvo === "insumo" ? (
            <div>
              <label htmlFor={`${uid}-insumo_id`} className="block text-xs font-medium text-muted-foreground">Insumo</label>
              <select
                id={`${uid}-insumo_id`}
                name="insumo_id"
                value={insumoId}
                onChange={(event) => {
                  const insumo = insumos.find((item) => String(item.id) === event.target.value);
                  if (insumo) aplicarInsumo(insumo);
                  else setInsumoId("");
                }}
                required
                className={inp}
              >
                <option value="">Selecione</option>
                {insumos.map((insumo) => (
                  <option key={insumo.id} value={insumo.id}>
                    {insumo.descricao}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor={`${uid}-lote_id`} className="block text-xs font-medium text-muted-foreground">Lote</label>
              <select
                id={`${uid}-lote_id`}
                name="lote_id"
                value={loteId}
                onChange={(event) => {
                  const lote = lotes.find((item) => String(item.id) === event.target.value);
                  if (lote) aplicarLote(lote);
                  else setLoteId("");
                }}
                required
                className={inp}
              >
                <option value="">Selecione</option>
                {lotes.map((lote) => (
                  <option key={lote.id} value={lote.id}>
                    #{lote.id} {lote.codigoLote ? `· ${lote.codigoLote}` : ""} · {lote.insumoDescricao ?? "Insumo"}
                  </option>
                ))}
              </select>
            </div>
          )}

          {alvo === "lote" && loteSelecionado && (
            <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Sistema: <b>{loteSelecionado.quantidadeAtual}</b> {unidadePara(loteSelecionado.quantidadeAtual, loteSelecionado.unidade)}
              {loteSelecionado.localNome ? ` · ${loteSelecionado.localNome}` : ""}
            </p>
          )}
          {alvo === "insumo" && insumoSelecionado && (
            <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Sistema: <b>{insumoSelecionado.fechadas}</b> {unidadePara(insumoSelecionado.fechadas, insumoSelecionado.unidade ?? "embalagem(ns)")} · embalagens fechadas de todos os lotes
            </p>
          )}

          <div>
            <label htmlFor={`${uid}-quantidade_contada`} className="block text-xs font-medium text-muted-foreground">Quantidade contada</label>
            <input
              id={`${uid}-quantidade_contada`}
              name="quantidade_contada"
              type="number"
              min="0"
              step={alvo === "insumo" ? 1 : "any"}
              value={quantidadeContada}
              onChange={(event) => setQuantidadeContada(event.target.value)}
              required
              className={inp}
            />
          </div>

          {divergencia && (
            <p
              className={`rounded-md px-3 py-2 text-xs ${
                divergencia.temDivergencia
                  ? "bg-warning-soft text-warning-strong"
                  : "bg-brand-50 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300"
              }`}
            >
              <b>{descreverDiferencaInventario(divergencia.quantidadeSistema, divergencia.quantidadeContada, unidadeSelecionada).frase}</b>
              {divergencia.temDivergencia ? " Explique o motivo na justificativa." : ""}
            </p>
          )}

          <div>
            <label htmlFor={`${uid}-justificativa`} className="block text-xs font-medium text-muted-foreground">Justificativa</label>
            <textarea
              id={`${uid}-justificativa`}
              name="justificativa"
              rows={3}
              value={justificativa}
              onChange={(event) => setJustificativa(event.target.value)}
              required={Boolean(divergencia?.temDivergencia)}
              className={inp}
            />
            {state.errors?.justificativa && (
              <p className="mt-1 text-xs text-danger-strong">{state.errors.justificativa}</p>
            )}
          </div>

          <div role="status" aria-live="polite">
            {state.message && (
              <p
                className={`rounded-md px-3 py-2 text-sm ${
                  state.ok
                    ? "bg-brand-50 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300"
                    : "bg-danger-soft text-danger-strong"
                }`}
              >
                {state.message}
              </p>
            )}
          </div>

          <button
            disabled={submitPending || ciclos.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
          >
            {submitPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar item contado
          </button>
        </form>
      </div>
    </section>
  );
}
