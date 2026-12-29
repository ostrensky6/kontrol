"use client";

import { createContext, useActionState, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { MarcaObrigatorio } from "@/components/common/Campo";
import { CLASSE_BOTAO_ICONE, IconeAcao } from "@/components/common/IconeAcao";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { SubmitButton } from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { salvarBem, type EstadoBem } from "@/lib/actions/bens";
import {
  CAMPOS_BEM,
  PROPRIETARIOS_PADRAO,
  REGIMES_USO,
  SITUACOES_BEM,
  TIPOS_BEM,
  camposFaltantes,
  fichaDoBem,
  nomeDoBem,
  resolverEquipamento,
  rotulosPorId,
  valoresEmUso,
  type BemPatrimonial,
  type ChaveCampoBem,
  type FichaBem,
  type Nomeado,
} from "@/lib/equipamentos/bens";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";
import { cn } from "@/lib/utils";

export type OpcoesBem = {
  projetos: Nomeado[];
  locais: string[];
  equipamentos: Nomeado[];
  proprietarios: string[];
  tipos: string[];
  responsaveis: string[];
  /** aaaa-mm-dd no calendário do laboratório */
  hoje: string;
};

type Aberto = { bem: BemPatrimonial | null; vez: number } | null;

const BemContext = createContext<((bem: BemPatrimonial | null) => void) | null>(null);

function useAbrirBem() {
  const abrir = useContext(BemContext);
  if (!abrir) throw new Error("BemForm: use dentro de <BemProvider>.");
  return abrir;
}

/** Uma janela só para cadastrar e editar; os botões da lista e da ficha a abrem. */
export function BemProvider({ opcoes, children }: { opcoes: OpcoesBem; children: ReactNode }) {
  const [aberto, setAberto] = useState<Aberto>(null);
  const abrir = useCallback((bem: BemPatrimonial | null) => setAberto((atual) => ({ bem, vez: (atual?.vez ?? 0) + 1 })), []);
  return (
    <BemContext.Provider value={abrir}>
      {children}
      {aberto && <BemDialog key={`${aberto.bem?.id ?? "novo"}-${aberto.vez}`} bem={aberto.bem} opcoes={opcoes} aoFechar={() => setAberto(null)} />}
    </BemContext.Provider>
  );
}

export function CadastrarBemBotao() {
  const abrir = useAbrirBem();
  return (
    <Button type="button" onClick={() => abrir(null)}>
      <Plus aria-hidden="true" />
      Cadastrar bem
    </Button>
  );
}

export function EditarBemBotao({ bem, comTexto = false }: { bem: BemPatrimonial; comTexto?: boolean }) {
  const abrir = useAbrirBem();
  if (comTexto) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => abrir(bem)}>
        <Pencil aria-hidden="true" />
        Editar
      </Button>
    );
  }
  return (
    <button type="button" className={CLASSE_BOTAO_ICONE} onClick={() => abrir(bem)}>
      <IconeAcao icone={Pencil} rotulo={`Editar ${nomeDoBem(bem)}`} />
    </button>
  );
}

// mesma aparência do formulário Dados do orçamento: caixas delimitadas e campos de 32 px
const controle = "mt-0.5 h-8 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground aria-invalid:border-destructive";
const rotuloCls = "block text-xs font-medium text-muted-foreground";
const grupo = "min-w-0 rounded-lg border border-foreground/20 bg-muted px-2.5 pb-2.5 pt-2 shadow-sm dark:bg-muted/40";
const legenda = "float-left mb-2 w-full border-b border-foreground/15 pb-1 text-xs font-semibold text-brand-700 dark:text-brand-300";
const grade = "clear-both grid grid-cols-2 gap-x-2 gap-y-1.5 sm:grid-cols-6";

const OUTRA = "_outra";
const CAMPO = Object.fromEntries(CAMPOS_BEM.map((campo) => [campo.chave, campo])) as Record<ChaveCampoBem, (typeof CAMPOS_BEM)[number]>;

function emReais(valor: number | null): string {
  return valor == null ? "" : valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
}

function BemDialog({ bem, opcoes, aoFechar }: { bem: BemPatrimonial | null; opcoes: OpcoesBem; aoFechar: () => void }) {
  const [estado, enviar] = useActionState<EstadoBem, FormData>(salvarBem, { ok: false });
  const ficha: FichaBem | null = bem ? fichaDoBem(bem) : null;
  // no bem antigo incompleto, só é exigido o que ele já tinha (o resto dá para completar depois)
  const faltavam = useMemo(() => new Set(bem ? camposFaltantes(fichaDoBem(bem)).map((campo) => campo.chave) : []), [bem]);
  const projetos = useMemo(() => rotulosPorId(opcoes.projetos), [opcoes.projetos]);
  const donos = useMemo(
    () => [...PROPRIETARIOS_PADRAO, ...valoresEmUso([...opcoes.proprietarios, bem?.proprietario]).filter((nome) => !(PROPRIETARIOS_PADRAO as readonly string[]).includes(nome))],
    [opcoes.proprietarios, bem?.proprietario],
  );
  const [nome, setNome] = useState(ficha?.bem ?? "");
  const [equipamento, setEquipamento] = useState(bem?.equipamento_id == null ? "" : String(bem.equipamento_id));
  const [dono, setDono] = useState(ficha?.patrimonio_de ?? "");

  useEffect(() => {
    if (!estado.ok) return;
    toast.success(estado.message ?? "Bem salvo.");
    aoFechar();
    // aoFechar muda a cada render do provider; o aviso é um por resposta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const erro = (chave: string) => (estado.ok ? undefined : estado.errors?.[chave]);
  const comum = (chave: ChaveCampoBem) => ({
    id: `bem-${chave}`,
    name: chave as string,
    required: CAMPO[chave].obrigatorio && !faltavam.has(chave),
    maxLength: CAMPO[chave].max,
    "aria-invalid": erro(chave) ? true : undefined,
    "aria-describedby": erro(chave) ? `bem-${chave}-erro` : undefined,
    className: controle,
  });
  const campo = (chave: string, rotulo: string, colunas: string, filho: ReactNode, obrigatorio = false) => (
    <div className={cn("min-w-0", colunas)}>
      <label htmlFor={`bem-${chave}`} className={rotuloCls}>
        {rotulo}
        {obrigatorio && <MarcaObrigatorio />}
      </label>
      {filho}
      {erro(chave) && <p id={`bem-${chave}-erro`} role="alert" className="mt-0.5 text-xs text-danger-strong">{erro(chave)}</p>}
    </div>
  );
  const campoBem = (chave: ChaveCampoBem, colunas: string, filho: ReactNode) => campo(chave, CAMPO[chave].rotulo, colunas, filho, CAMPO[chave].obrigatorio);
  const situacoes = SITUACOES_BEM.filter((item) => item.valor !== "reservado" || bem?.status_operacional === "reservado");

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{bem ? `Editar ${nomeDoBem(bem)}` : "Cadastrar bem"}</DialogTitle>
          <DialogDescription>
            Campos com <MarcaObrigatorio /> são obrigatórios.
            {faltavam.size > 0 && ` Este cadastro ainda não tem ${CAMPOS_BEM.filter((item) => faltavam.has(item.chave)).map((item) => item.rotulo).join(", ")}; dá para completar aos poucos.`}
          </DialogDescription>
        </DialogHeader>
        <form action={enviar} {...formularioSemPerda(estado)} className="space-y-3">
          {bem && <input type="hidden" name="id" value={bem.id} />}
          <fieldset className={grupo}>
            <legend className={legenda}>Identificação</legend>
            <div className={grade}>
              {campoBem("codigo_patrimonio", "sm:col-span-2", <input {...comum("codigo_patrimonio")} defaultValue={ficha?.codigo_patrimonio ?? ""} autoComplete="off" />)}
              {campoBem("bem", "sm:col-span-4", (
                <input
                  {...comum("bem")}
                  value={nome}
                  onChange={(evento) => {
                    setNome(evento.target.value);
                    const igual = resolverEquipamento(evento.target.value, opcoes.equipamentos);
                    if (igual != null) setEquipamento(String(igual));
                  }}
                  autoComplete="off"
                />
              ))}
              {campoBem("tipo_bem", "sm:col-span-3", <input {...comum("tipo_bem")} defaultValue={ficha?.tipo_bem ?? ""} list="bem-tipos" autoComplete="off" />)}
              {campo("equipamento_id", "Equipamento do catálogo de análises", "sm:col-span-3", (
                <select
                  id="bem-equipamento_id"
                  name="equipamento_id"
                  value={equipamento}
                  onChange={(evento) => {
                    setEquipamento(evento.target.value);
                    const escolhido = opcoes.equipamentos.find((item) => String(item.id) === evento.target.value);
                    if (escolhido && !nome.trim()) setNome(escolhido.nome);
                  }}
                  className={controle}
                >
                  <option value="">Não está no catálogo</option>
                  {opcoes.equipamentos.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                </select>
              ))}
              {campo("numero_serie", "Número de série", "sm:col-span-2", <input id="bem-numero_serie" name="numero_serie" maxLength={80} defaultValue={ficha?.numero_serie ?? ""} className={controle} autoComplete="off" />)}
              {campo("fabricante", "Fabricante", "sm:col-span-2", <input id="bem-fabricante" name="fabricante" maxLength={120} defaultValue={ficha?.fabricante ?? ""} className={controle} autoComplete="off" />)}
              {campo("modelo", "Modelo", "sm:col-span-2", <input id="bem-modelo" name="modelo" maxLength={120} defaultValue={ficha?.modelo ?? ""} className={controle} autoComplete="off" />)}
            </div>
          </fieldset>

          <fieldset className={grupo}>
            <legend className={legenda}>Dono e uso</legend>
            <div className={grade}>
              {campo("dono", "Proprietário", "sm:col-span-2", (
                <select id="bem-dono" value={dono} onChange={(evento) => setDono(evento.target.value)} required={!faltavam.has("patrimonio_de")} aria-invalid={erro("patrimonio_de") ? true : undefined} className={controle}>
                  <option value="">Escolha…</option>
                  {donos.map((nomeDono) => <option key={nomeDono} value={nomeDono}>{nomeDono}</option>)}
                  <option value={OUTRA}>Outra instituição…</option>
                </select>
              ), true)}
              {dono === OUTRA
                ? campo("patrimonio_de", "Nome da instituição", "sm:col-span-4", <input {...comum("patrimonio_de")} required autoComplete="off" />, true)
                : <input type="hidden" name="patrimonio_de" value={dono} />}
              {dono !== OUTRA && erro("patrimonio_de") && <p role="alert" className="col-span-full text-xs text-danger-strong">{erro("patrimonio_de")}</p>}
              {campoBem("regime_uso", "sm:col-span-2", (
                <select {...comum("regime_uso")} defaultValue={ficha?.regime_uso ?? ""}>
                  <option value="">Não informado</option>
                  {REGIMES_USO.map((regime) => <option key={regime.valor} value={regime.valor}>{regime.rotulo}</option>)}
                </select>
              ))}
              {campoBem("origem_recursos", dono === OUTRA ? "sm:col-span-4" : "sm:col-span-2", <input {...comum("origem_recursos")} defaultValue={ficha?.origem_recursos ?? ""} autoComplete="off" />)}
              {campoBem("projeto", "sm:col-span-4", (
                <select {...comum("projeto")} defaultValue={ficha?.projeto_id == null ? "" : (projetos.get(ficha.projeto_id) ?? "")}>
                  <option value="">Escolha…</option>
                  {opcoes.projetos.map((projeto) => <option key={projeto.id} value={projetos.get(projeto.id)}>{projetos.get(projeto.id)}</option>)}
                </select>
              ))}
              {campoBem("inicio_uso", "sm:col-span-2", <input {...comum("inicio_uso")} type="date" max={opcoes.hoje} defaultValue={ficha?.inicio_uso ?? ""} />)}
              {campoBem("local_uso", "sm:col-span-3", <input {...comum("local_uso")} defaultValue={ficha?.local_uso ?? ""} list="bem-locais" autoComplete="off" />)}
              {campoBem("responsavel_guarda", "sm:col-span-3", <input {...comum("responsavel_guarda")} defaultValue={ficha?.responsavel_guarda ?? ""} list="bem-responsaveis" autoComplete="off" />)}
            </div>
          </fieldset>

          <fieldset className={grupo}>
            <legend className={legenda}>Aquisição e valores</legend>
            <div className={grade}>
              {campoBem("data_aquisicao", "sm:col-span-2", <input {...comum("data_aquisicao")} type="date" max={opcoes.hoje} defaultValue={ficha?.data_aquisicao ?? ""} />)}
              {campoBem("nota_fiscal_aquisicao", "sm:col-span-2", <input {...comum("nota_fiscal_aquisicao")} defaultValue={ficha?.nota_fiscal_aquisicao ?? ""} autoComplete="off" />)}
              {campoBem("garantia_ate", "sm:col-span-2", <input {...comum("garantia_ate")} type="date" defaultValue={ficha?.garantia_ate ?? ""} />)}
              {campoBem("custo_aquisicao", "sm:col-span-2", <input {...comum("custo_aquisicao")} inputMode="decimal" placeholder="0,00" defaultValue={emReais(ficha?.custo_aquisicao ?? null)} autoComplete="off" />)}
              {campoBem("vida_util_meses", "sm:col-span-2", <input {...comum("vida_util_meses")} type="number" min={1} max={1200} step={1} defaultValue={ficha?.vida_util_meses ?? ""} />)}
              {campoBem("valor_residual", "sm:col-span-2", <input {...comum("valor_residual")} inputMode="decimal" placeholder="0,00" defaultValue={emReais(ficha?.valor_residual ?? null)} autoComplete="off" />)}
            </div>
          </fieldset>

          <fieldset className={grupo}>
            <legend className={legenda}>Registro</legend>
            <div className={grade}>
              {campoBem("evidencia", "sm:col-span-4", <input {...comum("evidencia")} defaultValue={ficha?.evidencia ?? ""} autoComplete="off" />)}
              {campo("status_operacional", "Situação", "sm:col-span-2", (
                <select id="bem-status_operacional" name="status_operacional" defaultValue={bem ? (bem.ativo || bem.status_operacional === "descartado" ? bem.status_operacional : "inativo") : "operacional"} className={controle}>
                  {situacoes.map((item) => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
                </select>
              ))}
              {campo("observacoes", "Observações", "col-span-full", <input id="bem-observacoes" name="observacoes" maxLength={1000} defaultValue={bem?.observacoes ?? ""} className={controle} autoComplete="off" />)}
            </div>
          </fieldset>

          <datalist id="bem-tipos">{valoresEmUso([...TIPOS_BEM, ...opcoes.tipos]).map((valor) => <option key={valor} value={valor} />)}</datalist>
          <datalist id="bem-locais">{opcoes.locais.map((valor) => <option key={valor} value={valor} />)}</datalist>
          <datalist id="bem-responsaveis">{opcoes.responsaveis.map((valor) => <option key={valor} value={valor} />)}</datalist>

          {!estado.ok && (estado.duplicidades?.length ?? 0) > 0 && (
            <div className="rounded-md border border-warning-strong/40 bg-warning-soft px-3 py-2 text-sm text-warning-strong">
              <p className="font-medium">Pode ser repetido:</p>
              <ul className="list-disc pl-5">{estado.duplicidades?.map((aviso) => <li key={aviso}>{aviso}</li>)}</ul>
              <label className="mt-1 flex items-center gap-2 font-medium">
                <input type="checkbox" name="confirmar_duplicidade" className="accent-primary" />
                Não é repetido, salvar assim mesmo
              </label>
            </div>
          )}
          <MensagemAcao estado={estado.ok ? null : estado} />
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={aoFechar}>Cancelar</Button>
            <SubmitButton size="sm" pendingLabel="Salvando…">{bem ? "Salvar" : "Cadastrar"}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
