"use client";

import { useActionState, useMemo, useState } from "react";
import type { DemandaFormState } from "@/lib/actions/demandas";
import { criarDemandaCompleta, salvarDemanda } from "@/lib/actions/demandas";
import { modalidadeExigeLaboratorio, normalizarModalidadeOrcamento } from "@/lib/orcamento/orcamento-economico";
import { proximaIdentificacaoGrupo } from "@/lib/orcamento/grupos-amostras";
import { TOM_ENTRADA } from "@/lib/orcamento/tom-valor";
import { formatCurrency } from "@/lib/formatters";
import { textoPendenciaInsumo } from "@/lib/orcamento/insumos-sem-custo";
import { consumoEstimado, type ReagenteEstimativa } from "@/lib/orcamento/reagentes-estimativa";
import { ChevronRight, Pencil, Trash2 } from "lucide-react";
import { EscolhaModalidade, EscolhaPrioridade } from "@/components/orcamento/EscolhaModalidade";
import { NumeroPasso } from "@/components/common/NumeroPasso";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HelpExample, HelpLegend, HelpTip } from "@/components/common/HelpTip";
import { OPCOES_INSTITUICAO, opcaoInstituicao } from "@/lib/orcamento/identidade-institucional";
import { contemBuscaEm } from "@/lib/busca";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { quantos } from "@/lib/plural";

type Option = { id: number; nome: string };
type Demanda = {
  id: number;
  titulo: string | null;
  cliente_id: number | null;
  projeto_id: number | null;
  cliente_nome: string | null;
  cliente_cnpj: string | null;
  cliente_contato: string | null;
  instituicao: string | null;
  responsavel_interno: string | null;
  origem: string | null;
  data_solicitacao: string | null;
  prazo_esperado: string | null;
  matriz_amostra: string | null;
  quantidade_amostras_estimada: number | null;
  prazo_tecnico_dias: number | null;
  modalidade: string | null;
  status: string | null;
  prioridade: string | null;
  descricao: string | null;
  escopo_preliminar: string | null;
  observacoes: string | null;
};
export type AnaliseCatalogoDemanda = {
  codigo: string;
  nome: string | null;
  nome_simplificado: string | null;
  descricao: string | null;
  status: string | null;
  metodo: string | null;
  matriz?: string | null;
  unidade: string | null;
  prazo_tecnico_dias: number | null;
  custeio_disponivel: boolean;
  lote_padrao: number | null;
  capacidade_dia: number | null;
  reagentes: ReagenteEstimativa[];
};
export type GrupoAmostraDemanda = {
  id?: number | null;
  identificacao: string;
  tipo_matriz: string | null;
  quantidade_amostras: number;
  unidade: string;
  observacao: string | null;
};
export type AnaliseSelecionadaDemanda = {
  grupo_amostra_id?: number | null;
  grupo_identificacao?: string | null;
  codigo_analise: string;
  quantidade_amostras: number;
  origem_quantidade: string;
  status_custeio?: string | null;
};

const initialState: DemandaFormState = { ok: false };
/** Itens exibidos no catálogo de uma vez; acima disso, o usuário refina a busca. */
const LIMITE_CATALOGO = 30;
// Mesmo padrão compacto do formulário "Dados do orçamento" da edição
// (demandas/[id], aprovado em 28/09): campos de 32 px, grupos lado a lado,
// campos aos pares. §8.2: valor digitado/escolhido pelo usuário em azul.
const campo = `mt-0.5 h-8 w-full rounded-md border border-input bg-card px-2.5 text-sm font-medium ${TOM_ENTRADA}`;
const campoCalculado = "mt-0.5 flex h-8 w-full items-center rounded-md border border-dashed border-input bg-muted/50 px-2.5 text-sm font-medium text-muted-foreground";
const campoOperacional = "h-8 rounded-md border border-warning-strong/30 bg-warning-soft px-2.5 text-sm font-semibold tabular-nums text-warning-strong";
const areaTexto = `mt-0.5 block min-h-14 w-full rounded-md border bg-card px-2.5 py-1.5 text-sm font-medium ${TOM_ENTRADA}`;
const grupoCampos = "min-w-0 rounded-md border border-border bg-muted/20 px-2.5 pb-2.5 pt-2";
const legenda = "float-left mb-1 w-full text-xs font-semibold text-muted-foreground";
const grade = "clear-both grid grid-cols-6 gap-x-2 gap-y-1.5";
const lbl = "block text-xs font-medium text-muted-foreground";
const secao = "rounded-md border border-border px-3 pb-3 pt-2";
const cabecalhoSecao = "flex flex-wrap items-center gap-x-3 gap-y-1";

export function DemandaForm({
  demanda,
  clientes,
  projetos,
  analises,
  gruposAmostras,
  analisesSelecionadas,
  matrizes = [],
  modo = "completo",
}: {
  demanda: Demanda;
  clientes: Option[];
  projetos: Option[];
  analises: AnaliseCatalogoDemanda[];
  gruposAmostras: GrupoAmostraDemanda[];
  analisesSelecionadas: AnaliseSelecionadaDemanda[];
  /** Matrizes cadastradas; o grupo só aceita um código desta lista (FK). */
  matrizes?: { codigo: string; nome: string }[];
  modo?: "completo" | "demanda" | "laboratorio";
}) {
  const action: (state: DemandaFormState, formData: FormData) => Promise<DemandaFormState> =
    demanda.id > 0 ? salvarDemanda : criarDemandaCompleta;
  const [state, formAction, pending] = useActionState(action, initialState);
  const quantidadeInicial = demanda.quantidade_amostras_estimada ?? 1;
  const [modalidade, setModalidade] = useState<string>(normalizarModalidadeOrcamento(demanda.modalidade));
  const [clienteId, setClienteId] = useState(demanda.cliente_id ? String(demanda.cliente_id) : "");
  const [busca, setBusca] = useState("");
  // Quantidade aceita "" durante a digitação para o campo poder ser apagado.
  const [grupos, setGrupos] = useState<Array<Omit<GrupoAmostraDemanda, "quantidade_amostras"> & { quantidade_amostras: number | ""; key: string }>>(() => {
    const base = gruposAmostras.length > 0 ? gruposAmostras : [{
      identificacao: "Grupo A",
      tipo_matriz: demanda.matriz_amostra,
      quantidade_amostras: quantidadeInicial,
      unidade: "amostras",
      observacao: null,
    }];
    return base.map((grupo, index) => ({ ...grupo, key: `grupo-${grupo.id ?? index + 1}` }));
  });
  const [selecionadas, setSelecionadas] = useState<Array<{ grupoKey: string; codigo: string; quantidade: number | ""; origem: string; statusCusteio: string | null }>>(() =>
    analisesSelecionadas.map((item) => {
      const fallbackIndex = gruposAmostras.findIndex((grupo) => grupo.identificacao === item.grupo_identificacao);
      const fallbackKey = grupos[fallbackIndex >= 0 ? fallbackIndex : 0]?.key ?? "grupo-1";
      return {
        grupoKey: item.grupo_amostra_id ? `grupo-${item.grupo_amostra_id}` : fallbackKey,
        codigo: item.codigo_analise,
        quantidade: item.quantidade_amostras || quantidadeInicial,
        origem: item.origem_quantidade === "manual" ? "manual" : "padrao",
        statusCusteio: item.status_custeio ?? null,
      };
    }),
  );
  const [, setGrupoAtivo] = useState(() => grupos[0]?.key ?? "grupo-1");
  const [seletorAberto, setSeletorAberto] = useState<string | null>(null);
  const exigeAnalises = modalidadeExigeLaboratorio(modalidade);
  const mostraDemanda = modo !== "laboratorio";
  const mostraLaboratorio = modo !== "demanda";
  const porCodigo = useMemo(() => new Map(analises.map((analise) => [analise.codigo, analise])), [analises]);
  const [grupoParaRemover, setGrupoParaRemover] = useState<string | null>(null);
  const removerGrupo = (grupoKey: string) => {
    setGrupos((atuais) => (atuais.length > 1 ? atuais.filter((item) => item.key !== grupoKey) : atuais));
    setSelecionadas((atuais) => atuais.filter((item) => item.grupoKey !== grupoKey));
    setSeletorAberto((atual) => (atual === grupoKey ? null : atual));
    setGrupoParaRemover(null);
  };
  const { filtradas, totalEncontradas } = useMemo(() => {
    const base = analises.filter((analise) =>
      contemBuscaEm(
        [analise.codigo, analise.nome, analise.nome_simplificado, analise.metodo, analise.matriz, analise.status, analise.descricao],
        busca,
      ),
    );
    return { filtradas: base.slice(0, LIMITE_CATALOGO), totalEncontradas: base.length };
  }, [analises, busca]);

  const toggleAnalise = (grupoKey: string, codigo: string) => {
    setSelecionadas((atuais) => {
      if (atuais.some((item) => item.codigo === codigo && item.grupoKey === grupoKey)) return atuais.filter((item) => !(item.codigo === codigo && item.grupoKey === grupoKey));
      const grupo = grupos.find((item) => item.key === grupoKey);
      return [...atuais, { grupoKey, codigo, quantidade: Number(grupo?.quantidade_amostras) || quantidadeInicial, origem: "padrao", statusCusteio: porCodigo.get(codigo)?.custeio_disponivel ? "disponivel" : "pendente" }];
    });
  };
  const totalAmostras = selecionadas.reduce((total, item) => total + Number(item.quantidade || 0), 0);
  const pendentesCusteio = selecionadas.filter((item) => {
    const analise = porCodigo.get(item.codigo);
    return analise ? !analise.custeio_disponivel : item.statusCusteio === "pendente";
  }).length;
  const previsoesOperacionais = selecionadas.map((item) => {
    const analise = porCodigo.get(item.codigo);
    const quantidade = Math.max(1, Number(item.quantidade || 1));
    const lotePadrao = Math.max(1, Number(analise?.lote_padrao ?? quantidade));
    const lotes = Math.max(1, Math.ceil(quantidade / lotePadrao));
    const capacidadeDia = Math.max(0, Number(analise?.capacidade_dia ?? 0));
    return {
      key: `${item.grupoKey}-${item.codigo}`,
      grupoKey: item.grupoKey,
      codigo: item.codigo,
      quantidade,
      lotePadrao,
      lotes,
      prazoDias: capacidadeDia > 0 ? Math.max(1, Math.ceil(quantidade / capacidadeDia)) : null,
      reagentes: (analise?.reagentes ?? []).map((reagente) => {
        const consumo = consumoEstimado(reagente, quantidade);
        return { ...reagente, consumo, custo: Number(reagente.custo_unitario ?? 0) * consumo };
      }),
    };
  });
  const custoDiretoLaboratorio = previsoesOperacionais.reduce(
    (total, previsao) => total + previsao.reagentes.reduce((subtotal, reagente) => subtotal + Number(reagente.custo || 0), 0),
    0,
  );
  const prazoMaximoLaboratorio = Math.max(0, ...previsoesOperacionais.map((previsao) => Number(previsao.prazoDias ?? 0)));
  // só as análises escolhidas: o catálogo inteiro viraria uma lista enorme
  const pendenciasInsumos = [...new Set(selecionadas.map((item) => item.codigo))]
    .map((codigo) => ({
      codigo,
      semVinculo: [...new Set((porCodigo.get(codigo)?.reagentes ?? []).filter((r) => r.sem_vinculo).map((r) => r.especificacao))],
      semPreco: [...new Set((porCodigo.get(codigo)?.reagentes ?? []).filter((r) => !r.sem_vinculo && !(Number(r.custo_unitario) > 0)).map((r) => r.especificacao))],
    }))
    .filter((pendencia) => pendencia.semVinculo.length > 0 || pendencia.semPreco.length > 0);
  const erroDescricao = Boolean(state.errors?.descricao);

  return (
    <form action={formAction} {...formularioSemPerda(state)} aria-busy={pending} className="space-y-3">
      {demanda.id > 0 ? <input type="hidden" name="demanda_id" value={demanda.id} /> : null}
      <input type="hidden" name="escopo_salvamento" value={modo} />
      {/* Título + "?" e nada mais: orientação e legenda dos campos ficam no "?" (28/09). */}
      {mostraDemanda && (
        <div className="flex items-center gap-1">
          <h2 className="text-sm font-semibold">Dados do orçamento</h2>
          <HelpTip title="Dados do orçamento">
            <p>O número é gerado ao criar; depois vêm os custos e a proposta. Dá para criar só com o título; o que tem <b className="text-danger-strong">*</b> é cobrado na hora de emitir a proposta.</p>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <Legenda texto="Editável" classe="border-input bg-card" textoClasse={TOM_ENTRADA} />
              <Legenda texto="Operacional" classe="border-warning-strong/30 bg-warning-soft" />
            </p>
            <p>Depois da emissão, os dados ficam bloqueados na proposta emitida.</p>
          </HelpTip>
        </div>
      )}
      {!mostraDemanda && (
        <CamposDemandaLeitura
          demanda={demanda}
          quantidadeAmostras={grupos.reduce((total, grupo) => total + Number(grupo.quantidade_amostras || 0), 0) || quantidadeInicial}
          matrizAmostra={grupos.map((grupo) => grupo.tipo_matriz).filter(Boolean).join("; ") || (demanda.matriz_amostra ?? "")}
        />
      )}

      {mostraDemanda && (
        // Grupos lado a lado, três linhas de campos cada: Identificação | Cliente
        // (lg) + Controle e prazos (terceira coluna no 2xl; faixa de 12 colunas
        // no lg), como em "Dados do orçamento" da edição.
        <div className="grid gap-2.5 lg:grid-cols-2 2xl:grid-cols-[1fr_1fr_0.8fr]">
          <fieldset className={grupoCampos}>
            <legend className={`${legenda} flex items-center gap-1.5`}><NumeroPasso n={1} className="h-5 w-5 text-xs" />Identificação do orçamento</legend>
            <div className={grade}>
              <div className="col-span-6">
                <label htmlFor="nd-titulo" className={lbl}>Título <Obrigatorio /></label>
                <input id="nd-titulo" name="titulo" defaultValue={demanda.titulo ?? ""} className={campo} />
              </div>
              <EscolhaModalidade
                id="nd-modalidade"
                obrigatorio
                valor={modalidade}
                aoMudar={setModalidade}
                className="col-span-6"
              />
              <div className="col-span-6">
                <label htmlFor="demanda-instituicao" className={lbl} title="Empresa que emite a proposta (cabeçalho do documento)">
                  Empresa emissora <Obrigatorio />
                </label>
                <select id="demanda-instituicao" name="instituicao" defaultValue={opcaoInstituicao(demanda.instituicao)} className={campo}>
                  <option value="">Escolha…</option>
                  {OPCOES_INSTITUICAO.map((opcao) => <option key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</option>)}
                </select>
              </div>
              <input name="prazo_tecnico_dias" type="hidden" value={demanda.prazo_tecnico_dias ?? ""} />
              <input name="quantidade_amostras_estimada" type="hidden" value={grupos.reduce((total, grupo) => total + Number(grupo.quantidade_amostras || 0), 0) || quantidadeInicial} />
              <input name="matriz_amostra" type="hidden" value={grupos.map((grupo) => grupo.tipo_matriz).filter(Boolean).join("; ") || (demanda.matriz_amostra ?? "")} />
            </div>
          </fieldset>

          <fieldset className={grupoCampos}>
            <legend className={`${legenda} flex items-center gap-1.5`}><NumeroPasso n={2} className="h-5 w-5 text-xs" />Cliente</legend>
            <div className={grade}>
              <div className="col-span-6">
                <label htmlFor="nd-cliente" className={lbl}>Cliente <Obrigatorio /></label>
                <select id="nd-cliente" name="cliente_id" value={clienteId} onChange={(event) => setClienteId(event.target.value)} className={campo}>
                  <option value="">Sem cadastro (informe o nome)</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              {/* com cliente do cadastro, nome, CNPJ e contato vêm de lá ao criar */}
              {!clienteId && (<>
              <div className="col-span-6 sm:col-span-4">
                <label htmlFor="nd-cliente-nome" className={lbl}>Nome do cliente</label>
                <input id="nd-cliente-nome" name="cliente_nome" defaultValue={demanda.cliente_nome ?? ""} className={campo} />
              </div>
              <div className="col-span-6 sm:col-span-2">
                <label htmlFor="nd-cliente-cnpj" className={lbl}>CNPJ/CPF</label>
                <input id="nd-cliente-cnpj" name="cliente_cnpj" defaultValue={demanda.cliente_cnpj ?? ""} className={campo} />
              </div>
              <div className="col-span-6">
                <label htmlFor="nd-cliente-contato" className={lbl}>Contato</label>
                <input id="nd-cliente-contato" name="cliente_contato" defaultValue={demanda.cliente_contato ?? ""} className={campo} />
              </div>
              </>)}
            </div>
          </fieldset>

          <fieldset className={`${grupoCampos} lg:col-span-2 2xl:col-span-1`}>
            <legend className={`${legenda} flex items-center gap-1.5`}><NumeroPasso n={3} className="h-5 w-5 text-xs" />O que o cliente precisa</legend>
            <div className="clear-both">
                <label htmlFor="descricao" className={lbl}>Descrição do orçamento <Obrigatorio /></label>
                <textarea
                  id="descricao"
                  name="descricao"
                  rows={3}
                  defaultValue={demanda.descricao ?? ""}
                  aria-invalid={erroDescricao || undefined}
                  className={`${areaTexto} ${erroDescricao ? "border-danger-strong/60" : "border-input"}`}
                />
            </div>
          </fieldset>

          {/* fechado: nada aqui é preciso para criar nem para emitir */}
          <details className={`${grupoCampos} group/mais lg:col-span-2 2xl:col-span-3`} open={demanda.id > 0 || undefined}>
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="h-3.5 w-3.5 transition-transform group-open/mais:rotate-90" />
              Mais dados: projeto, prioridade, responsável, datas e observações
            </summary>
            <div className={`${grade} mt-2 lg:grid-cols-12`}>
              <div className="col-span-6 lg:col-span-4">
                <label htmlFor="nd-projeto" className={lbl}>Projeto</label>
                <select id="nd-projeto" name="projeto_id" defaultValue={demanda.projeto_id ?? ""} className={campo}>
                  <option value="">Sem projeto vinculado</option>
                  {projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </div>
              {demanda.id > 0 && (
                <div className="col-span-6 sm:col-span-3 lg:col-span-2">
                  <p className={lbl} title="Número do orçamento">Nº do orçamento</p>
                  <div className={campoCalculado}>#{demanda.id}</div>
                </div>
              )}
              <EscolhaPrioridade
                id="nd-prioridade"
                valorInicial={demanda.prioridade ?? "normal"}
                className="col-span-6 sm:col-span-6 lg:col-span-4"
              />
              <div className="col-span-6 sm:col-span-3 lg:col-span-2">
                <label htmlFor="nd-responsavel" className={lbl}>Responsável interno</label>
                <input id="nd-responsavel" name="responsavel_interno" defaultValue={demanda.responsavel_interno ?? ""} className={campo} />
              </div>
              <div className="col-span-6 sm:col-span-3 lg:col-span-2">
                <label htmlFor="nd-origem" className={lbl}>Origem</label>
                <input id="nd-origem" name="origem" defaultValue={demanda.origem ?? ""} className={campo} />
              </div>
              <div className="col-span-3 lg:col-span-2">
                <label htmlFor="nd-solicitacao" className={lbl}>Data da solicitação</label>
                <input id="nd-solicitacao" name="data_solicitacao" type="date" defaultValue={demanda.data_solicitacao ?? ""} className={campo} />
              </div>
              <div className="col-span-3 lg:col-span-2">
                <label htmlFor="nd-prazo" className={lbl}>Prazo esperado</label>
                <input id="nd-prazo" name="prazo_esperado" type="date" defaultValue={demanda.prazo_esperado ?? ""} className={campo} />
              </div>
              <div className="col-span-6 lg:col-span-12">
                <label htmlFor="nd-observacoes" className={lbl}>Observações gerais</label>
                <textarea id="nd-observacoes" name="observacoes" rows={2} defaultValue={demanda.observacoes ?? ""} className={`${areaTexto} border-input`} />
              </div>
            </div>
          </details>
        </div>
      )}

      {mostraLaboratorio && exigeAnalises && (
      <section className={secao}>
        <div className={cabecalhoSecao}>
          <div className="flex items-center gap-1">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><NumeroPasso n={4} />Amostras a processar</h3>
            <HelpTip title="Grupos de amostras">
              <p>Separe as amostras em <b>grupos</b> por tipo ou matriz, cada um com suas análises. A quantidade do grupo vale para todas as análises dele, salvo se você mudar na linha.</p>
              <HelpExample>Grupo A: 20 amostras de solo com qPCR e 16S. Grupo B: 5 amostras de água só com qPCR.</HelpExample>
            </HelpTip>
          </div>
          <button type="button" onClick={() => {
            const key = `grupo-novo-${Date.now()}`;
            setGrupos((atuais) => [...atuais, { key, identificacao: proximaIdentificacaoGrupo(atuais.map((g) => g.identificacao)), tipo_matriz: "", quantidade_amostras: 1, unidade: "amostras", observacao: null }]);
            setGrupoAtivo(key);
            setSeletorAberto(key);
          }} className="ml-auto inline-flex h-8 items-center rounded-md border border-input bg-card px-3 text-xs font-medium hover:bg-muted">Adicionar tipo de amostra</button>
        </div>
        <div className="mt-2 grid gap-2">
          {grupos.map((grupo) => {
            const selecionadasDoGrupo = selecionadas.filter((item) => item.grupoKey === grupo.key);
            return (
            <div key={grupo.key} id={`grupo-card-${grupo.key}`} className="rounded-md border border-border bg-muted/20 px-2.5 pb-2.5 pt-2">
              <input type="hidden" name="grupo_key" value={grupo.key} />
              {/* id do grupo existente: permite atualizar em vez de recriar,
                  preservando o vínculo de demanda_analises.grupo_amostra_id */}
              <input type="hidden" name="grupo_id" value={grupo.id ?? ""} />
              {/* Uma linha com largura pelo conteúdo: grupo, matriz, quantidade,
                  unidade, observação e, à direita, as análises do grupo. */}
              <div className="grid grid-cols-6 items-end gap-x-2 gap-y-1.5 sm:flex sm:flex-wrap">
                <div className="col-span-3 sm:w-32">
                  <label htmlFor={`grupo-${grupo.key}`} className={lbl}>Grupo</label>
                  <input id={`grupo-${grupo.key}`} name="grupo_identificacao" value={grupo.identificacao} onChange={(event) => setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, identificacao: event.target.value } : item))} className={campo} />
                </div>
                <div className="col-span-3 sm:w-52">
                  <label htmlFor={`matriz-${grupo.key}`} className={lbl}>Tipo/matriz</label>
                  {matrizes.length > 0 ? (
                    <select id={`matriz-${grupo.key}`} name="grupo_tipo_matriz" value={grupo.tipo_matriz ?? ""} onChange={(event) => setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, tipo_matriz: event.target.value } : item))} className={campo}>
                      <option value="">Selecione…</option>
                      {grupo.tipo_matriz && !matrizes.some((m) => m.codigo === grupo.tipo_matriz) && <option value={grupo.tipo_matriz}>{grupo.tipo_matriz}</option>}
                      {matrizes.map((m) => <option key={m.codigo} value={m.codigo}>{m.nome}</option>)}
                    </select>
                  ) : (
                    <input id={`matriz-${grupo.key}`} name="grupo_tipo_matriz" value={grupo.tipo_matriz ?? ""} onChange={(event) => setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, tipo_matriz: event.target.value } : item))} className={campo} />
                  )}
                </div>
                <div className="col-span-2 sm:w-24">
                  <label htmlFor={`quantidade-${grupo.key}`} className={lbl}>Quantidade</label>
                  <input id={`quantidade-${grupo.key}`} name="grupo_quantidade" type="number" min="1" step="1" required value={grupo.quantidade_amostras} onChange={(event) => {
                    const quantidade = lerQuantidade(event.target.value);
                    setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, quantidade_amostras: quantidade } : item));
                    // Análises que seguem o padrão do grupo acompanham a nova quantidade.
                    if (quantidade !== "") setSelecionadas((atuais) => atuais.map((atual) => atual.grupoKey === grupo.key && atual.origem === "padrao" ? { ...atual, quantidade } : atual));
                  }} className={`${campoOperacional} mt-0.5 w-full`} />
                </div>
                <div className="col-span-2 sm:w-28">
                  <label htmlFor={`unidade-${grupo.key}`} className={lbl}>Unidade</label>
                  <input id={`unidade-${grupo.key}`} name="grupo_unidade" value={grupo.unidade} onChange={(event) => setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, unidade: event.target.value } : item))} className={campo} />
                </div>
                <div className="col-span-2 sm:w-52 2xl:w-72">
                  <label htmlFor={`observacao-${grupo.key}`} className={lbl}>Observação</label>
                  <input id={`observacao-${grupo.key}`} name="grupo_observacao" value={grupo.observacao ?? ""} onChange={(event) => setGrupos((atuais) => atuais.map((item) => item.key === grupo.key ? { ...item, observacao: event.target.value } : item))} className={campo} />
                </div>
                {/* Análises do grupo na mesma linha, à direita. */}
                <div className="col-span-6 flex items-center gap-2 sm:ml-auto sm:h-8">
                  <span className="text-xs text-muted-foreground">
                    {selecionadasDoGrupo.length > 0
                      ? `${quantos(selecionadasDoGrupo.length, "análise")} no grupo`
                      : "Nenhuma análise"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGrupoAtivo(grupo.key);
                      setSeletorAberto((atual) => atual === grupo.key ? null : grupo.key);
                    }}
                    aria-expanded={seletorAberto === grupo.key}
                    className="inline-flex h-8 items-center rounded-md bg-brand-600 px-3 text-xs font-medium text-white hover:bg-brand-500"
                  >
                    Selecionar análises
                  </button>
                </div>
                {grupos.length > 1 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (selecionadasDoGrupo.length === 0) removerGrupo(grupo.key);
                        else setGrupoParaRemover(grupo.key);
                      }}
                      title="Remover grupo"
                      aria-label={`Remover grupo ${grupo.identificacao}`.trim()}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-danger-strong hover:bg-danger-soft"
                    >
                      <Trash2 aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              <div className="empty:hidden">
                {selecionadasDoGrupo.length > 0 && (
                  <div tabIndex={0} aria-label="Análises selecionadas do grupo" className="mt-1.5 overflow-x-auto">
                    {/* Largura pelo conteúdo em telas largas: a lixeira fica junto da quantidade. */}
                    <Table cartaoNoCelular densidade="compacta" rente className="lg:w-auto lg:min-w-[40rem]">
                      <TableHeader>
                        <TableRow className="hover:bg-transparent"><TableHead>Código</TableHead><TableHead>Análise</TableHead><TableHead>Amostras</TableHead><TableHead className="w-10 text-right"></TableHead></TableRow>
                      </TableHeader>
                      <TableBody>
                        {selecionadasDoGrupo.map((item) => {
                          const analise = porCodigo.get(item.codigo);
                          return (
                            <TableRow key={`${item.grupoKey}-${item.codigo}`}>
                              <TableCell data-label="Código" className="font-mono text-xs text-muted-foreground">
                                <input type="hidden" name="analise_grupo_key" value={item.grupoKey} />
                                <input type="hidden" name="analise_codigo" value={item.codigo} />
                                <input type="hidden" name="analise_origem_quantidade" value={item.origem} />
                                {item.codigo}
                              </TableCell>
                              <TableCell data-titulo="">{analise?.nome_simplificado ?? analise?.nome ?? "Sem nome"}</TableCell>
                              <TableCell data-label="Amostras">
                                <input
                                  name="analise_quantidade"
                                  type="number"
                                  min="1"
                                  step="1"
                                  required
                                  value={item.quantidade}
                                  aria-label={`Quantidade de amostras para ${item.codigo}`}
                                  onChange={(event) => setSelecionadas((atuais) => atuais.map((atual) => atual.codigo === item.codigo && atual.grupoKey === item.grupoKey ? { ...atual, quantidade: lerQuantidade(event.target.value), origem: "manual" } : atual))}
                                  className={`${campoOperacional} w-24`}
                                />
                              </TableCell>
                              <TableCell data-acoes="" className="text-right">
                                <button type="button" onClick={() => toggleAnalise(item.grupoKey, item.codigo)} className="text-danger-strong hover:text-danger-strong" title="Remover análise" aria-label={`Remover análise ${item.codigo}`}>
                                  <Trash2 aria-hidden className="h-4 w-4 inline" />
                                </button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                {seletorAberto === grupo.key && (
                  <div className="mt-2 rounded-md border border-brand-200 bg-brand-50/40 p-2 dark:border-brand-900 dark:bg-brand-950/20">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <input value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar por código, nome ou método" aria-label="Buscar análises" className={`${campo} mt-0 sm:max-w-md`} />
                      <p className="text-xs text-muted-foreground">{quantos(analises.length, "análise oficial disponível", "análises oficiais disponíveis")}.</p>
                      {totalEncontradas > filtradas.length && (
                        <p role="status" className="text-xs text-muted-foreground">
                          Mostrando {filtradas.length} de {totalEncontradas}. Refine a busca para ver as demais.
                        </p>
                      )}
                    </div>
                    {/* Catálogo em colunas para caber mais itens por tela. */}
                    <div tabIndex={0} aria-label="Catálogo de análises filtradas" className="mt-2 grid max-h-[20rem] overflow-y-auto rounded-md border border-border bg-card sm:grid-cols-2 2xl:grid-cols-3">
                      {filtradas.length === 0 ? (
                        <p className="px-3 py-3 text-xs text-muted-foreground sm:col-span-2 2xl:col-span-3">
                          {analises.length === 0 ? "Não existem análises ativas cadastradas ou você não possui permissão para visualizar este catálogo." : "Nenhuma análise corresponde à busca ou à matriz informada."}
                        </p>
                      ) : filtradas.map((analise) => {
                        const marcada = selecionadas.some((item) => item.codigo === analise.codigo && item.grupoKey === grupo.key);
                        const pendenteInsumo = analise.reagentes.some((reagente) => reagente.sem_vinculo);
                        return (
                          <label key={`${grupo.key}-${analise.codigo}`} className="flex cursor-pointer gap-2.5 border-b border-border/70 px-2.5 py-1.5 text-sm hover:bg-brand-50 focus-within:bg-brand-50 dark:hover:bg-brand-950/20">
                            <input type="checkbox" checked={marcada} onChange={() => toggleAnalise(grupo.key, analise.codigo)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-input focus:ring-2 focus:ring-brand-500" />
                            <span className="min-w-0">
                              <span className="font-medium">{analise.codigo} · {analise.nome_simplificado ?? analise.nome ?? "Sem nome"}</span>
                              <span className="block text-xs text-muted-foreground">
                                Método: {analise.metodo ?? "não informado"} · Lote: {analise.lote_padrao ? quantos(analise.lote_padrao, "amostra") : "a calcular"} · Custeio: {analise.custeio_disponivel ? "disponível" : "pendente"}{pendenteInsumo ? " · insumo sem cadastro" : ""}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
            );
          })}
        </div>
      </section>
      )}

      {mostraLaboratorio && exigeAnalises && (
        <section id="analises-solicitadas" className={secao}>
          <div className={cabecalhoSecao}>
            <div className="flex items-center gap-1">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><NumeroPasso n={5} />Análises por grupo de amostra</h3>
              <HelpTip title="Previsão por análise">
                <p><b>Lotes previstos</b> é o número de corridas necessárias, conforme o lote de cada análise. O sistema ainda <b>não verifica a matriz</b>: confirme tecnicamente se cada análise serve para a amostra.</p>
                <HelpLegend
                  items={[
                    { tom: "info", rotulo: "Disponível", texto: "custo da análise já calculado; insumos cadastrados (Mapeados)." },
                    { tom: "atencao", rotulo: "Pendente", texto: "falta custo calculado ou há reagente sem cadastro no estoque." },
                  ]}
                />
                <p>Resumo das análises escolhidas em todos os grupos acima.</p>
                <HelpExample>30 amostras e lote de 12 → 3 lotes previstos.</HelpExample>
              </HelpTip>
            </div>
          </div>
          {/* Resumo numa linha; aviso e pendências só quando existem (28/09). */}
          <dl className="mt-1.5 flex flex-wrap items-baseline gap-x-5 gap-y-1 rounded-md border border-border bg-muted/40 px-3 py-1.5">
            <ResumoLaboratorio titulo="Análises" valor={`${selecionadas.length}`} detalhe={quantos(totalAmostras, "amostra")} />
            <ResumoLaboratorio titulo="Custo direto estimado" valor={formatCurrency(custoDiretoLaboratorio)} detalhe="insumos/reagentes" />
            <ResumoLaboratorio titulo="Prazo técnico" valor={prazoMaximoLaboratorio > 0 ? quantos(prazoMaximoLaboratorio, "dia") : "a calcular"} />
            <ResumoLaboratorio titulo="Custeio pendente" valor={`${pendentesCusteio}`} />
          </dl>
          {selecionadas.length > 0 && (
            <p className="mt-1.5 text-xs text-warning-strong">Confirme tecnicamente se cada análise serve para a matriz antes de emitir.</p>
          )}
          {pendenciasInsumos.length > 0 && (
            <p className="mt-1 text-xs text-warning-strong">
              <span className="font-semibold">Custo incompleto.</span>{" "}
              {pendenciasInsumos.map(textoPendenciaInsumo).join(" · ")}
            </p>
          )}
          {selecionadas.length === 0 ? (
            <p className="mt-1.5 text-xs text-muted-foreground">Nenhuma análise selecionada. Use “Selecionar análises” em cada grupo.</p>
          ) : (
          <div tabIndex={0} aria-label="Resumo de análises por grupo" className="mt-2 overflow-x-auto">
            <Table cartaoNoCelular densidade="compacta" rente>
              <TableHeader>
                <TableRow className="hover:bg-transparent"><TableHead>Grupo</TableHead><TableHead>Matriz</TableHead><TableHead>Código</TableHead><TableHead>Análise</TableHead><TableHead>Amostras</TableHead><TableHead>Prazo</TableHead><TableHead>Lotes</TableHead><TableHead>Custeio</TableHead><TableHead>Insumos</TableHead><TableHead className="w-16 text-right"></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {selecionadas.map((item) => {
                  const analise = porCodigo.get(item.codigo);
                  const grupo = grupos.find((grupo) => grupo.key === item.grupoKey);
                  const previsao = previsoesOperacionais.find((prev) => prev.key === `${item.grupoKey}-${item.codigo}`);
                  const statusInsumos = analise?.reagentes.some((reagente) => reagente.sem_vinculo) ? "Pendente" : "Mapeados";
                  return (
                    <TableRow key={`${item.grupoKey}-${item.codigo}`}>
                      <TableCell data-label="Grupo" className="whitespace-nowrap">{grupo?.identificacao ?? "Grupo"}</TableCell>
                      <TableCell data-label="Matriz" data-vazio={grupo?.tipo_matriz ? undefined : ""} className="text-muted-foreground">{grupo?.tipo_matriz || "—"}</TableCell>
                      <TableCell data-label="Código" className="font-mono text-xs text-muted-foreground">{item.codigo}</TableCell>
                      <TableCell data-titulo="">{analise?.nome_simplificado ?? analise?.nome ?? "Sem nome"}</TableCell>
                      <TableCell data-label="Amostras" className="font-semibold tabular-nums">{item.quantidade}</TableCell>
                      <TableCell data-label="Prazo" className="whitespace-nowrap text-muted-foreground">{previsao?.prazoDias ? quantos(previsao.prazoDias, "dia") : "a calcular"}</TableCell>
                      <TableCell data-label="Lotes" className="whitespace-nowrap text-muted-foreground">{previsao ? `${quantos(previsao.lotes, "lote")} de ${previsao.lotePadrao}` : "a calcular"}</TableCell>
                      <TableCell data-label="Custeio" className={analise?.custeio_disponivel ? "text-brand-700 dark:text-brand-300" : "text-warning-strong"}>
                        {analise?.custeio_disponivel ? "Disponível" : "Pendente"}
                      </TableCell>
                      <TableCell data-label="Insumos" className={statusInsumos === "Mapeados" ? "text-brand-700 dark:text-brand-300" : "text-warning-strong"}>{statusInsumos}</TableCell>
                      <TableCell data-label="Ações" className="text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSeletorAberto(item.grupoKey);
                            document.getElementById(`grupo-card-${item.grupoKey}`)?.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="text-muted-foreground hover:text-foreground"
                          title="Editar análises do grupo"
                          aria-label={`Editar análises do ${grupo?.identificacao ?? "grupo"}`}
                        >
                          <Pencil aria-hidden className="h-4 w-4 inline" />
                        </button>
                        <button type="button" onClick={() => toggleAnalise(item.grupoKey, item.codigo)} className="text-danger-strong hover:text-danger-strong" title="Remover análise" aria-label={`Remover análise ${item.codigo}`}>
                          <Trash2 aria-hidden className="h-4 w-4 inline" />
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          )}
          {previsoesOperacionais.length > 0 && (
            <div className="mt-2 rounded-md border border-border bg-muted/40 p-2">
              <h4 className="text-xs font-semibold text-muted-foreground">Previsão operacional calculada</h4>
              <div className="mt-1.5 grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
                {previsoesOperacionais.map((previsao) => (
                  <div key={previsao.key} className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{grupos.find((grupo) => grupo.key === previsao.grupoKey)?.identificacao ?? "Grupo"} · {previsao.codigo}</span>
                      <span className="text-muted-foreground">{quantos(previsao.quantidade, "amostra")} · {quantos(previsao.lotes, "lote")} de {previsao.lotePadrao}</span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                      {previsao.reagentes.length > 0 ? previsao.reagentes.slice(0, 4).map((reagente, index) => (
                        <li key={`${previsao.codigo}-${reagente.especificacao}-${index}`}>
                          {reagente.especificacao}: {formatNumber(reagente.consumo)} {reagente.unidade} · {formatCurrency(reagente.custo)} <span className="text-muted-foreground/80">({reagente.modo_cobranca === "por_execucao" ? "por execução" : "por amostra"})</span>
                        </li>
                      )) : <li>Sem reagentes configurados na receita técnica oficial.</li>}
                      {previsao.reagentes.length > 4 && (
                        <li>e mais {previsao.reagentes.length - 4}, já somados no custo</li>
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Barra de ação presa ao pé da tela, como em SalvarDemandaForm. */}
      <div className="sticky bottom-0 z-10 shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.18)] -mx-4 -mb-4 flex flex-wrap items-center justify-between gap-3 rounded-b-lg border-t border-border bg-card px-4 py-2.5">
        {state.message ? (
          <div
            role={state.ok ? "status" : "alert"}
            aria-live={state.ok ? "polite" : "assertive"}
            aria-atomic="true"
            className={`rounded-md px-3 py-1.5 text-sm ${
              state.ok
                ? "bg-brand-50 text-brand-900 dark:bg-brand-950/40 dark:text-brand-200"
                : "bg-danger-soft text-danger-strong"
            }`}
          >
            {state.message}
            {state.savedAt ? <span className="ml-2 text-xs opacity-75">Último salvamento: {new Date(state.savedAt).toLocaleString("pt-BR")}</span> : null}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            {demanda.id > 0 ? "Alterações só valem depois de salvar." : "Nada é gravado antes de criar o orçamento."}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {erroDescricao ? <a href="#descricao" className="text-sm font-medium text-danger-strong">Corrigir descrição</a> : null}
          <button
            type="submit"
            disabled={pending}
            className="min-h-10 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Salvando…" : demanda.id > 0 ? (modo === "laboratorio" ? "Salvar análises laboratoriais" : "Salvar orçamento") : "Criar orçamento"}
          </button>
        </div>
      </div>

      <Dialog open={grupoParaRemover !== null} onOpenChange={(aberto) => { if (!aberto) setGrupoParaRemover(null); }}>
        <DialogContent className="max-w-sm text-left" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Remover {grupos.find((g) => g.key === grupoParaRemover)?.identificacao ?? "grupo"}?</DialogTitle>
            <DialogDescription>
              As {quantos(selecionadas.filter((item) => item.grupoKey === grupoParaRemover).length, "análise")} deste grupo também saem do orçamento. A remoção só é gravada ao salvar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" onClick={() => setGrupoParaRemover(null)} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => grupoParaRemover && removerGrupo(grupoParaRemover)}
              className="rounded-md bg-destructive px-4 py-1.5 text-sm font-medium text-destructive-foreground hover:bg-destructive/90"
            >
              Remover grupo
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

function CamposDemandaLeitura({
  demanda,
  quantidadeAmostras,
  matrizAmostra,
}: {
  demanda: Demanda;
  quantidadeAmostras: number;
  matrizAmostra: string;
}) {
  // Os campos continuam no formulário (ocultos) para o salvamento não apagar
  // nada; na tela, só um resumo legível, sem IDs nem códigos (UI-7).
  const ocultos: Array<[string, string | number | null | undefined]> = [
    ["titulo", demanda.titulo],
    ["cliente_id", demanda.cliente_id],
    ["projeto_id", demanda.projeto_id],
    ["cliente_nome", demanda.cliente_nome],
    ["cliente_cnpj", demanda.cliente_cnpj],
    ["cliente_contato", demanda.cliente_contato],
    ["instituicao", demanda.instituicao],
    ["responsavel_interno", demanda.responsavel_interno],
    ["origem", demanda.origem],
    ["data_solicitacao", demanda.data_solicitacao],
    ["prazo_esperado", demanda.prazo_esperado],
    ["modalidade", demanda.modalidade ?? "analises"],
    ["prioridade", demanda.prioridade ?? "normal"],
    ["matriz_amostra", matrizAmostra],
    ["quantidade_amostras_estimada", quantidadeAmostras],
    ["prazo_tecnico_dias", demanda.prazo_tecnico_dias],
    ["descricao", demanda.descricao],
    ["escopo_preliminar", demanda.escopo_preliminar],
    ["observacoes", demanda.observacoes],
  ];
  return (
    <section className="rounded-md border border-border bg-muted/50 p-3">
      {ocultos.map(([name, valor]) => (
        <input key={name} type="hidden" name={name} value={valor == null ? "" : String(valor)} />
      ))}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-sm font-semibold">Dados do orçamento</h3>
        <Selo texto="Para alterar, volte à etapa Dados" />
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <ResumoLeitura rotulo="Título" valor={demanda.titulo} largo />
        <ResumoLeitura rotulo="Cliente" valor={demanda.cliente_nome} />
        <ResumoLeitura rotulo="Contato" valor={demanda.cliente_contato} />
        <ResumoLeitura rotulo="Empresa emissora" valor={demanda.instituicao} />
        <ResumoLeitura rotulo="Responsável interno" valor={demanda.responsavel_interno} />
        <ResumoLeitura rotulo="Prazo esperado" valor={formatarData(demanda.prazo_esperado)} />
        <ResumoLeitura rotulo="Amostras" valor={quantidadeAmostras ? `${quantidadeAmostras} · ${matrizAmostra || "matriz não informada"}` : null} />
        <ResumoLeitura rotulo="Descrição" valor={demanda.descricao || demanda.escopo_preliminar} largo />
      </dl>
    </section>
  );
}

function formatarData(valor: string | null | undefined) {
  if (!valor) return null;
  const [ano, mes, dia] = valor.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : valor;
}

function ResumoLeitura({ rotulo, valor, largo = false }: { rotulo: string; valor: string | number | null | undefined; largo?: boolean }) {
  return (
    <div className={largo ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap font-medium">{valor == null || valor === "" ? "—" : valor}</dd>
    </div>
  );
}


function Obrigatorio() {
  return (
    <>
      <span aria-hidden className="ml-0.5 font-semibold text-danger-strong">*</span>
      <span className="sr-only">(obrigatório)</span>
    </>
  );
}

/** Selo de estado do campo, na mesma linha do rótulo (não ocupa linha extra). */
function Selo({ texto }: { texto: string }) {
  return <span className="ml-0.5 whitespace-nowrap rounded border border-input px-1 text-[10px] font-medium leading-4 text-muted-foreground">{texto}</span>;
}

// "" mantém o campo vazio durante a edição; valores válidos viram inteiros >= 1.
function lerQuantidade(valor: string): number | "" {
  if (valor.trim() === "") return "";
  const n = Math.floor(Number(valor));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function formatNumber(valor: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(valor);
}

function Legenda({ texto, classe, textoClasse = "" }: { texto: string; classe: string; textoClasse?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${textoClasse}`}>
      <span aria-hidden className={`h-3 w-3 rounded border ${classe}`} />
      {texto}
    </span>
  );
}

/** Um par "rótulo valor · detalhe" da faixa de resumo do laboratório. */
function ResumoLaboratorio({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5">
      <dt className="whitespace-nowrap text-xs font-medium text-muted-foreground">{titulo}</dt>
      <dd className="text-sm font-semibold tabular-nums text-foreground">{valor}</dd>
      {detalhe && <dd className="text-xs text-muted-foreground">· {detalhe}</dd>}
    </div>
  );
}
