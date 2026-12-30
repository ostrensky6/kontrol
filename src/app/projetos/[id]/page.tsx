import { CalendarClock, ClipboardList, FileText, Package, ShoppingCart } from "lucide-react";
import { VazioCompacto } from "@/components/app/EmptyState";
import Link from "next/link";
import { createClient, createClientUntyped } from "@/lib/supabase/server";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { HelpTip } from "@/components/common/HelpTip";
import { PlanoLinhaAcoes } from "@/components/planejamento/PlanoGestao";
import { pode } from "@/lib/auth/permissao-efetiva";
import { avaliarGestaoPlano } from "@/lib/planejamento/gestao";
import { criarResolvedorDeTaxas, valorLaboratorioNaProposta, valorProjetoNaProposta } from "@/lib/orcamento/valores-modulos";
import { formatCurrency as moeda, formatDate as fmtData, hojeIso } from "@/lib/formatters";
import { rotuloStatusOrcamento } from "@/lib/orcamento/rotulos-status";
import { STATUS_PROJETO } from "../_lib/status";
import { coordenadorDoProjeto, responsavelDoProjeto, type UsuarioCoordenador } from "../_lib/responsavel";
import { temPapel } from "@/lib/auth/roles";
import { VinculosProjeto, type VinculoPessoa } from "@/components/projetos/VinculosProjeto";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura, semRegistro } from "@/lib/supabase/leitura";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EtapaProgresso } from "@/components/pedido/EtapaProgresso";
import { etapaDoPedido, etapaEmAndamento } from "@/lib/pedido/etapas";
import { lerDadosDoPainel } from "@/lib/projetos/painel-leitura";
import {
  comprometidoPorMes,
  insumosMaisCaros,
  numerosPorProjeto,
  pedidoCancelado,
  pedidosPorEtapa,
  prazoDecorrido,
  usoDoPrevisto,
} from "@/lib/projetos/painel";
import { BarraAndamento } from "@/components/projetos/PainelBlocos";
import { ResumirProjeto } from "@/components/projetos/ResumirProjeto";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";
import {
  COR_COMPROMETIDO,
  COR_CONSUMIDO,
  COR_CONTAGEM,
  COR_PREVISTO,
  GraficoBarrasHorizontais,
  GraficoPorMes,
  Quadro,
} from "@/components/projetos/PainelGraficos";
import { pedidoInternoNumero, pedidoInternoSituacao } from "@/lib/pedido/status";
import { quantos } from "@/lib/plural";
import type { BemPatrimonial } from "@/lib/equipamentos/bens";

export const dynamic = "force-dynamic";
// "Resumir o projeto" espera a resposta do provedor de IA
export const maxDuration = 60;

const STATUS_ORC: Record<string, { label: string; cls: string }> = {
  rascunho: { label: "Rascunho", cls: "bg-warning-soft text-warning-strong" },
  enviado: { label: "Enviado", cls: "bg-info-soft text-info-strong" },
  aprovado: { label: "Aprovado", cls: "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300" },
  recusado: { label: "Recusado", cls: "bg-muted text-muted-foreground" },
};

const ROTULO_TIPO_ORC: Record<string, string> = {
  analises: "Análises de laboratório",
  projeto: "Custos do projeto",
};

const STATUS_COMPRA: Record<string, { label: string; cls: string }> = {
  solicitado: { label: "Solicitado", cls: "bg-warning-soft text-warning-strong" },
  aprovado: { label: "Aprovado", cls: "bg-info-soft text-info-strong" },
  enviado: { label: "Enviado", cls: "bg-info-soft text-info-strong" },
  em_transito: { label: "Em trânsito", cls: "bg-info-soft text-info-strong" },
  recebido: { label: "Recebido", cls: "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground" },
};

function Badge({ map, status }: { map: Record<string, { label: string; cls: string }>; status: string }) {
  const s = map[status] ?? { label: status, cls: "bg-muted text-muted-foreground" };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>
      {s.label}
    </span>
  );
}

function Kpi({
  label,
  valor,
  hint,
  ajuda,
  cor,
}: {
  label: string;
  valor: string;
  hint?: React.ReactNode;
  ajuda?: React.ReactNode;
  cor?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-3 shadow-sm sm:p-4">
      <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {cor && <span aria-hidden className="mr-0.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cor }} />}
        {label}
        {ajuda}
      </p>
      <p className="mt-1 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">{valor}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground/80">{hint}</p>}
    </div>
  );
}

/** Os demais bens do projeto abrem na lista de Equipamentos, já filtrada. */
const BENS_NA_TELA = 20;

const cardCls =
  "rounded-lg border border-border bg-card shadow-sm";

export default async function ProjetoHubPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const leitura = novaLeitura("/projetos/[id]");
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isFinite(id)) semRegistro(leitura);

  const supabase = await createClient();

  const { data: projeto } = await leitura.de("projetos", supabase
    .from("projetos")
    .select("id, nome, cliente_id, responsavel, coordenador, coordenador_nome, status, data_inicio, data_fim, descricao")
    .eq("id", id)
    .single());

  if (!projeto) semRegistro(leitura);

  // quem aprova os pedidos do projeto é o usuário indicado como coordenador (0136/0169)
  // (coordenador_id ainda não está nos tipos gerados: lido à parte)
  const { data: linhaCoordenador } = await (await createClientUntyped())
    .from("projetos")
    .select("coordenador_id")
    .eq("id", id)
    .maybeSingle();
  const coordenadorId = (linhaCoordenador as { coordenador_id: string | null } | null)?.coordenador_id ?? null;
  const { data: usuarioCoordenador } = coordenadorId
    ? await leitura.de("pessoas", supabase.from("perfis").select("id, nome, email, suspenso").eq("id", coordenadorId))
    : { data: [] };
  const coordenador = coordenadorDoProjeto(
    { ...projeto, coordenador_id: coordenadorId },
    (usuarioCoordenador ?? []) as UsuarioCoordenador[],
  );
  const escrito = responsavelDoProjeto(projeto);

  // 0200: bens da base patrimonial usados neste projeto
  const { data: bensDoProjeto } = await leitura.de("bens do projeto", (await createClientUntyped())
    .from("v_patrimonio_bens")
    .select("id, codigo_patrimonio, bem, proprietario, local_uso, responsavel_guarda")
    .eq("projeto_id", id)
    .order("id")
    .limit(BENS_NA_TELA + 1));
  const bens = (bensDoProjeto ?? []) as Pick<BemPatrimonial, "id" | "codigo_patrimonio" | "bem" | "proprietario" | "local_uso" | "responsavel_guarda">[];

  // 0160: só o Admin vê e altera quem atua no projeto.
  const ehAdmin = await temPapel("admin");
  const vinculos = ehAdmin
    ? (((await leitura.de("pessoas do projeto", supabase.rpc("vinculos_projeto" as never, { p_projeto_id: id } as never))).data ?? []) as VinculoPessoa[])
    : null;

  const [
    { data: cliente },
    { data: orcamentos },
    { data: orcProjetos },
    { data: planos },
    { data: compras },
    { data: demandas },
    { data: fornecedores },
    { data: parametrosGlobais },
    { data: pedidosInternos },
  ] = await Promise.all([
    projeto.cliente_id != null
      ? leitura.de("clientes", supabase.from("clientes").select("id, nome").eq("id", projeto.cliente_id).single())
      : Promise.resolve({ data: null }),
    leitura.de("orçamentos de laboratório", supabase
      .from("orcamentos")
      .select("id, tipo, status, data_orcamento, demanda_id, orcamento_itens(n_amostras, custo_unitario, preco_unitario)")
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
    leitura.de("orçamentos de projeto", supabase
      .from("orcamento_projetos")
      .select(
        "id, demanda_id, titulo, status, data_orcamento, margem_lucro, impostos, impostos_legacy, incubacao, reserva, investimentos, lucro, orcamento_projeto_analises(n_amostras, custo_unitario, preco_unitario), orcamento_projeto_custos(rubrica, quantidade, custo_unitario, preco_unitario, meses_selecionados)",
      )
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
    leitura.de("planejamentos", supabase
      .from("planejamento")
      .select("id, nome, data_alvo, criado_em, status_operacional, planejamento_itens(n_amostras), reservas_estoque(status, quantidade_consumida)")
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
    leitura.de("compras", supabase
      .from("pedidos_compra")
      .select("id, status, data_solicitacao, fornecedor_id, pedidos_compra_itens!pedidos_compra_itens_pedido_id_fkey(quantidade, custo_unitario_estimado)")
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
    leitura.de("demandas", supabase
      .from("demandas_propostas")
      .select("id, titulo, status, data_solicitacao, param_impostos, param_incubacao, param_reserva, param_investimentos, param_lucro")
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
    leitura.de("fornecedores", supabase.from("fornecedores").select("id, nome")),
    leitura.de("parâmetros", supabase.from("parametros").select("chave, valor")),
    // pedidos do projeto (o que se pediu, antes de virar compra com fornecedor)
    leitura.de("pedidos", supabase
      .from("pedidos_internos")
      .select("id, titulo, status, natureza, aprovacao_area_em, data_necessidade, criado_em, pedidos_internos_itens(quantidade, orcamento_previo), pedidos_internos_aprovacoes(decisao)")
      .eq("projeto_id", id)
      .order("criado_em", { ascending: false })),
  ]);

  // Orçamento ligado ao projeto só pela entrada (demanda) também é do projeto:
  // o módulo de laboratório ou de custos pode não ter o projeto preenchido.
  const demandaIds = (demandas ?? []).map((d) => d.id);
  const [{ data: orcamentosPelaDemanda }, { data: orcProjetosPelaDemanda }] = demandaIds.length
    ? await Promise.all([
        leitura.de("orçamentos de laboratório", supabase
          .from("orcamentos")
          .select("id, tipo, status, data_orcamento, demanda_id, orcamento_itens(n_amostras, custo_unitario, preco_unitario)")
          .in("demanda_id", demandaIds)
          .order("criado_em", { ascending: false })),
        leitura.de("orçamentos de projeto", supabase
          .from("orcamento_projetos")
          .select(
            "id, demanda_id, titulo, status, data_orcamento, margem_lucro, impostos, impostos_legacy, incubacao, reserva, investimentos, lucro, orcamento_projeto_analises(n_amostras, custo_unitario, preco_unitario), orcamento_projeto_custos(rubrica, quantidade, custo_unitario, preco_unitario, meses_selecionados)",
          )
          .in("demanda_id", demandaIds)
          .order("criado_em", { ascending: false })),
      ])
    : [{ data: [] }, { data: [] }];
  const semRepetir = <T extends { id: number }>(...listas: Array<T[] | null | undefined>) => {
    const vistos = new Set<number>();
    return listas.flatMap((lista) => lista ?? []).filter((linha) => !vistos.has(linha.id) && vistos.add(linha.id));
  };
  const orcamentosDoProjeto = semRepetir(orcamentos, orcamentosPelaDemanda);
  const orcProjetosDoProjeto = semRepetir(orcProjetos, orcProjetosPelaDemanda);
  // ORC-9/ORC2-5: "orçado" = propostas aprovadas em vigor (uma por orçamento),
  // pelo total congelado na emissão; o status dos módulos não chega a "aprovado".
  const { data: propostasVigentes } = await leitura.de("proposta aprovada", supabase
    .from("v_proposta_aprovada_vigente")
    .select("versao_id, total_final")
    .eq("projeto_id", id));

  const fornecedorNome = new Map((fornecedores ?? []).map((f) => [f.id, f.nome]));

  // --- Orçamentos (dois modelos) unificados em linhas com total ---
  type OrcLinha = { key: string; href: string; titulo: string; tipo: string; data: string; status: string; total: number };

  // valores pela mesma regra da emissão (custo técnico + gross-up único com as taxas da proposta)
  const taxasDa = criarResolvedorDeTaxas({ projetos: orcProjetosDoProjeto, demandas, parametrosGlobais });

  const orcAnalises: OrcLinha[] = orcamentosDoProjeto.map((o) => {
    const total = valorLaboratorioNaProposta(o.orcamento_itens ?? [], taxasDa(o.demanda_id));
    return {
      key: `a-${o.id}`,
      href: `/orcamento/${o.id}`,
      titulo: `Orçamento ${o.id}`,
      tipo: o.tipo ?? "analises",
      data: o.data_orcamento ?? "",
      status: o.status,
      total,
    };
  });

  const orcProjetoLinhas: OrcLinha[] = orcProjetosDoProjeto.map((o) => {
    const total = valorProjetoNaProposta(
      { custos: o.orcamento_projeto_custos, analises: o.orcamento_projeto_analises },
      taxasDa(o.demanda_id, o),
    );
    return {
      key: `p-${o.id}`,
      href: o.demanda_id != null ? `/orcamento/demandas/${o.demanda_id}?etapa=projeto` : `/orcamento/projetos/${o.id}`,
      titulo: o.titulo ?? `Projeto ${o.id}`,
      tipo: "projeto",
      data: o.data_orcamento ?? "",
      status: o.status,
      total,
    };
  });

  const orcLinhas = [...orcAnalises, ...orcProjetoLinhas];
  const orcadoAprovado = (propostasVigentes ?? []).reduce((a, v) => a + Number(v.total_final ?? 0), 0);

  // --- Compras com fornecedor: linhas da tabela (valor estimado dos itens) ---
  const comprasLinhas = (compras ?? []).map((c) => {
    const total = (c.pedidos_compra_itens ?? []).reduce(
      (a, it) => a + Number(it.quantidade) * Number(it.custo_unitario_estimado ?? 0),
      0,
    );
    return {
      id: c.id,
      status: c.status,
      data: c.data_solicitacao,
      fornecedor: c.fornecedor_id != null ? fornecedorNome.get(c.fornecedor_id) ?? "—" : "—",
      itens: (c.pedidos_compra_itens ?? []).length,
      total,
    };
  });

  const pedidosLinhas = (pedidosInternos ?? []).map((p) => ({
    id: p.id,
    numero: pedidoInternoNumero(p.id),
    titulo: p.titulo,
    etapa: etapaDoPedido(p),
    // a mesma situação da lista de pedidos: espera do laboratório e "Reprovado" (0186)
    situacao: pedidoInternoSituacao(p, p.pedidos_internos_aprovacoes).label,
    necessidade: p.data_necessidade,
    previo: (p.pedidos_internos_itens ?? []).reduce(
      (a, it) => a + Number(it.quantidade ?? 0) * Number(it.orcamento_previo ?? 0),
      0,
    ),
  }));

  const [podeGerirPlanos, podeResumir] = await Promise.all([pode("planejamento.editar"), funcaoIaDisponivel("resumir_projeto")]);
  const planosLinhas = (planos ?? []).map((p) => ({
    id: p.id,
    gestao: avaliarGestaoPlano({
      status: p.status_operacional,
      reservas: p.reservas_estoque ?? [],
      podeGerir: podeGerirPlanos,
    }),
    nome: p.nome ?? `Plano ${p.id}`,
    dataAlvo: p.data_alvo,
    amostras: (p.planejamento_itens ?? []).reduce((a, it) => a + Number(it.n_amostras), 0),
    itens: (p.planejamento_itens ?? []).length,
  }));

  // painel (05/12/2026)
  const hoje = hojeIso();
  const dados = await lerDadosDoPainel(supabase, leitura, id);
  const numeros = numerosPorProjeto(dados.propostas, dados.lancamentos, dados.consumos).get(id) ?? {
    orcado: 0,
    custoPrevisto: 0,
    propostas: 0,
    comprometido: 0,
    consumido: 0,
  };
  const pedidosValidos = dados.pedidos.filter((p) => !pedidoCancelado(p)).length;
  const pedidosEmAndamento = dados.pedidos.filter((p) => etapaEmAndamento(etapaDoPedido(p)));
  const pedidosAndamento = pedidosEmAndamento.length;
  const etapas = pedidosPorEtapa(pedidosEmAndamento);
  const insumosCaros = insumosMaisCaros(dados.consumos);
  const porMes = comprometidoPorMes(dados.lancamentos, hoje);

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <Breadcrumbs items={[{ label: "Projetos", href: "/projetos" }, { label: projeto.nome }]} />

        {/* Header */}
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold tracking-tight">{projeto.nome}</h1>
              <Badge map={STATUS_PROJETO} status={projeto.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {cliente?.nome ? `Cliente: ${cliente.nome}` : "Sem cliente vinculado"}
              {coordenador.situacao === "ok" ? ` · Coordenador: ${coordenador.nome}` : ""}
              {escrito && !(coordenador.situacao === "ok" && coordenador.nome === escrito) ? ` · Responsável técnico: ${escrito}` : ""}
              {projeto.data_inicio || projeto.data_fim
                ? ` · ${fmtData(projeto.data_inicio)} → ${fmtData(projeto.data_fim)}`
                : ""}
            </p>
            {projeto.descricao && (
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{projeto.descricao}</p>
            )}
          </div>
          <Link
            href={`/cadastros/projetos?focus=${projeto.id}`}
            className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300"
          >
            Editar cadastro
          </Link>
        </div>

        {coordenador.situacao !== "ok" && !["concluido", "cancelado"].includes(projeto.status) && (
          <div
            data-testid="projeto-sem-coordenador"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-strong/40 bg-warning-soft px-4 py-3 text-sm text-warning-strong"
          >
            <p className="max-w-3xl">
              <b>
                {coordenador.situacao === "suspenso"
                  ? `O coordenador ${coordenador.nome} está com o usuário suspenso.`
                  : "Este projeto está sem coordenador."}
              </b>{" "}
              Os pedidos do projeto não seguem para aprovação.
              {coordenador.situacao === "falta" && coordenador.escrito
                ? ` O nome “${coordenador.escrito}” está só escrito no cadastro: para aprovar, a pessoa precisa ser indicada como coordenador.`
                : ""}
            </p>
            <Link href={`/cadastros/projetos?focus=${projeto.id}`} className="font-semibold underline">
              Indicar coordenador
            </Link>
          </div>
        )}

        {podeResumir && <ResumirProjeto projetoId={id} />}

        {/* Painel (05/12/2026): só o que o app já registra, sem pedir dado novo */}
        <div data-testid="painel-projeto" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            label="Orçado (aprovado)"
            valor={moeda(orcadoAprovado)}
            hint={quantos((propostasVigentes ?? []).length, "proposta aprovada", "propostas aprovadas")}
            ajuda={
              <HelpTip title="Orçado (aprovado)">
                <p>Soma das <b>propostas aprovadas em vigor</b> deste projeto, pelo valor final da emissão (uma por orçamento). Propostas canceladas ou substituídas não entram.</p>
              </HelpTip>
            }
          />
          <Kpi
            label="Custo previsto"
            cor={COR_PREVISTO}
            valor={moeda(numeros.custoPrevisto)}
            hint={numeros.propostas > 0 ? "custo técnico das propostas aprovadas" : "sem proposta aprovada"}
            ajuda={
              <HelpTip title="Custo previsto">
                <p>Custo técnico das <b>propostas aprovadas em vigor</b> (laboratório e custos do projeto), sem impostos nem margem. É o valor com que os gastos do projeto se comparam.</p>
              </HelpTip>
            }
          />
          <Kpi
            label="Comprometido"
            cor={COR_COMPROMETIDO}
            valor={moeda(numeros.comprometido)}
            hint={
              <>
                {quantos(pedidosValidos, "pedido")} · <span>{`${quantos(comprasLinhas.length, "compra")} com fornecedor`}</span>
              </>
            }
            ajuda={
              <HelpTip title="Comprometido">
                <p>O que já se pediu para o projeto, exceto o cancelado. Pedido com <b>cotação escolhida</b> vale a cotação; sem ela, o <b>orçamento prévio</b> do pedido.</p>
                <p>Compra com fornecedor que não nasceu de um pedido entra pelo valor <b>estimado</b> dos itens. A compra que nasceu de um pedido não conta duas vezes.</p>
                <p>O app não guarda o valor pago na nota fiscal: o comprometido é a leitura do gasto.</p>
              </HelpTip>
            }
          />
          <Kpi
            label="Consumido do estoque"
            cor={COR_CONSUMIDO}
            valor={moeda(numeros.consumido)}
            hint={`${planosLinhas.length} ${planosLinhas.length === 1 ? "planejamento" : "planejamentos"} · ${planosLinhas.reduce((a, p) => a + p.amostras, 0)} amostras`}
            ajuda={
              <HelpTip title="Consumido do estoque">
                <p>O que os <b>planejamentos</b> deste projeto já baixaram do estoque, pelo custo do lote (ou do cadastro do insumo, quando o lote não tem custo).</p>
                <p>Retirada avulsa, fora de planejamento, não fica ligada a projeto e não entra aqui.</p>
              </HelpTip>
            }
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Quadro titulo="Execução do orçamento" descricao="Quanto do custo previsto já foi comprometido e quanto do prazo já passou.">
            <GraficoBarrasHorizontais
              linhas={[
                { nome: "Custo previsto", valor: numeros.custoPrevisto, cor: COR_PREVISTO },
                { nome: "Comprometido", valor: numeros.comprometido, cor: COR_COMPROMETIDO },
                { nome: "Consumido do estoque", valor: numeros.consumido, cor: COR_CONSUMIDO },
              ]}
              rotuloCategoria="Valor"
              rotuloValor="Reais (R$)"
              moeda
              vazio="Sem proposta aprovada, pedido, compra ou consumo registrado neste projeto."
            />
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Uso do previsto</dt>
                <dd className="mt-1"><BarraAndamento fracao={usoDoPrevisto(numeros)} rotulo="Uso do custo previsto" semDados="sem proposta aprovada" /></dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Prazo decorrido</dt>
                <dd className="mt-1">
                  <BarraAndamento
                    fracao={["concluido", "cancelado"].includes(projeto.status) ? null : prazoDecorrido(projeto.data_inicio, projeto.data_fim, hoje)}
                    rotulo="Prazo decorrido"
                    semDados={["concluido", "cancelado"].includes(projeto.status) ? "encerrado" : "sem datas no cadastro"}
                    alertaAcimaDe={0.999}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Saldo do previsto</dt>
                <dd className={`mt-1 font-semibold tabular-nums ${numeros.custoPrevisto > 0 && numeros.custoPrevisto < numeros.comprometido ? "text-danger-strong" : ""}`}>
                  {numeros.custoPrevisto > 0 ? moeda(numeros.custoPrevisto - numeros.comprometido) : "—"}
                </dd>
              </div>
            </dl>
          </Quadro>
          <Quadro titulo="Pedidos por etapa" descricao={`Pedidos em andamento (${pedidosAndamento}) em cada etapa do fluxo de compra.`}>
            <GraficoBarrasHorizontais
              linhas={etapas.map((e) => ({ nome: e.rotulo, valor: e.total }))}
              rotuloCategoria="Etapa"
              rotuloValor="Pedidos"
              cor={COR_CONTAGEM}
              vazio="Nenhum pedido em andamento neste projeto."
            />
          </Quadro>
          <Quadro titulo="Insumos que mais custaram" descricao="Consumo do estoque pelos planejamentos do projeto, os 10 maiores.">
            <GraficoBarrasHorizontais
              linhas={insumosCaros.map((i) => ({ nome: i.insumo, valor: i.valor }))}
              rotuloCategoria="Insumo"
              rotuloValor="Consumido (R$)"
              moeda
              cor={COR_CONSUMIDO}
              vazio="Nenhuma baixa de estoque pelos planejamentos deste projeto."
            />
          </Quadro>
          <Quadro titulo="Comprometido por mês" descricao="Pedidos e compras do projeto nos últimos 12 meses, pela data do pedido.">
            <GraficoPorMes meses={porMes} />
          </Quadro>
        </div>

        {/* Orçamentos: a entrada (o que o cliente pediu) e, embaixo, os valores de cada módulo */}
        <section className="mt-8" aria-labelledby="projeto-orcamentos">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="projeto-orcamentos" className="text-lg font-semibold tracking-tight">Orçamentos</h2>
            <Link href="/orcamento" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Ver todos</Link>
          </div>
          {(demandas ?? []).length === 0 && orcLinhas.length === 0 ? (
            <div className={cardCls}>
              <VazioCompacto icon={FileText} className="justify-center px-3 py-6">Nenhum orçamento ligado a este projeto.</VazioCompacto>
            </div>
          ) : (
            <div className="space-y-3">
              {(demandas ?? []).length > 0 && (
                <div className={`${cardCls} overflow-x-auto`}>
                  <Table cartaoNoCelular>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="min-w-44">Orçamento</TableHead>
                        <TableHead>Solicitado em</TableHead>
                        <TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(demandas ?? []).map((d) => (
                        <TableRow key={d.id}>
                          <TableCell><Link href={`/orcamento/demandas/${d.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">{d.titulo}</Link></TableCell>
                          <TableCell data-label="Solicitado em">{fmtData(d.data_solicitacao)}</TableCell>
                          <TableCell data-label="Situação">{rotuloStatusOrcamento(d.status)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {orcLinhas.length > 0 && (
                <div className={`${cardCls} overflow-x-auto`}>
                  <p className="px-3 pt-3 text-sm font-medium text-muted-foreground">Valores por módulo (laboratório e custos do projeto)</p>
                  <Table cartaoNoCelular>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="min-w-36">Documento</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orcLinhas.map((o) => (
                        <TableRow key={o.key}>
                          <TableCell><Link href={o.href} className="font-medium text-brand-700 hover:underline dark:text-brand-300">{o.titulo}</Link></TableCell>
                          <TableCell data-label="Tipo">{ROTULO_TIPO_ORC[o.tipo] ?? o.tipo}</TableCell>
                          <TableCell data-label="Data">{fmtData(o.data)}</TableCell>
                          <TableCell data-label="Situação"><Badge map={STATUS_ORC} status={o.status} /></TableCell>
                          <TableCell data-label="Total" className="text-right tabular-nums">{moeda(o.total)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Planejamentos */}
        <section className="mt-8" aria-labelledby="projeto-planejamentos">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="projeto-planejamentos" className="text-lg font-semibold tracking-tight">Planejamentos</h2>
            <Link href="/planejamento" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Ver todos</Link>
          </div>
          <div className={`${cardCls} overflow-x-auto`}>
            {planosLinhas.length === 0 ? (
              <VazioCompacto icon={CalendarClock} className="justify-center px-3 py-6">Nenhum planejamento vinculado a este projeto.</VazioCompacto>
            ) : (
              <Table cartaoNoCelular>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-36">Plano</TableHead>
                    <TableHead>Data-alvo</TableHead>
                    <TableHead className="text-right">Análises</TableHead>
                    <TableHead className="text-right">Amostras</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {planosLinhas.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell><Link href={`/planejamento/${p.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">{p.nome}</Link></TableCell>
                      <TableCell data-label="Data-alvo">{fmtData(p.dataAlvo)}</TableCell>
                      <TableCell data-label="Análises" className="text-right tabular-nums">{p.itens}</TableCell>
                      <TableCell data-label="Amostras" className="text-right tabular-nums">{p.amostras}</TableCell>
                      <TableCell data-label="Ações" className="text-right">
                        <PlanoLinhaAcoes
                          planId={p.id}
                          nome={p.nome}
                          editavel={p.gestao.podeEditar}
                          gestao={{ acao: p.gestao.acao, bloqueado: p.gestao.acaoBloqueada, motivo: p.gestao.motivoAcao }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        {/* Pedidos do projeto */}
        <section className="mt-8" aria-labelledby="projeto-pedidos">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="projeto-pedidos" className="text-lg font-semibold tracking-tight">Pedidos</h2>
            <Link href="/pedido" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Ver todos</Link>
          </div>
          <div className={`${cardCls} overflow-x-auto`}>
            {pedidosLinhas.length === 0 ? (
              <VazioCompacto icon={ClipboardList} className="justify-center px-3 py-6">Nenhum pedido deste projeto.</VazioCompacto>
            ) : (
              <Table cartaoNoCelular>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-52">Pedido</TableHead>
                    <TableHead className="min-w-48">Etapa</TableHead>
                    <TableHead>Precisa até</TableHead>
                    <TableHead className="text-right">Valor prévio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pedidosLinhas.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Link href={`/pedido/${p.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                          <span className="tabular-nums text-muted-foreground">{p.numero}</span> · {p.titulo}
                        </Link>
                      </TableCell>
                      <TableCell data-label="Etapa">
                        <div className="min-w-36 space-y-1">
                          <EtapaProgresso etapa={p.etapa} />
                          <span className="block text-xs text-muted-foreground">{p.situacao}</span>
                        </div>
                      </TableCell>
                      <TableCell data-label="Precisa até" className="whitespace-nowrap">{fmtData(p.necessidade)}</TableCell>
                      <TableCell data-label="Valor prévio" className="text-right tabular-nums">{p.previo > 0 ? moeda(p.previo) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        {/* Compras */}
        <section className="mt-8" aria-labelledby="projeto-compras">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="projeto-compras" className="text-lg font-semibold tracking-tight">Compras</h2>
            <Link href="/compras" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Ver todas</Link>
          </div>
          <div className={`${cardCls} overflow-x-auto`}>
            {comprasLinhas.length === 0 ? (
              <VazioCompacto icon={ShoppingCart} className="justify-center px-3 py-6">Nenhuma compra com fornecedor ligada a este projeto.</VazioCompacto>
            ) : (
              <Table cartaoNoCelular>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-28">Compra</TableHead>
                    <TableHead className="min-w-36">Fornecedor</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Itens</TableHead>
                    <TableHead className="text-right">Estimado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {comprasLinhas.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell><Link href={`/compras/${c.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">Compra #{c.id}</Link></TableCell>
                      <TableCell data-label="Fornecedor">{c.fornecedor}</TableCell>
                      <TableCell data-label="Data">{fmtData(c.data)}</TableCell>
                      <TableCell data-label="Situação"><Badge map={STATUS_COMPRA} status={c.status} /></TableCell>
                      <TableCell data-label="Itens" className="text-right tabular-nums">{c.itens}</TableCell>
                      <TableCell data-label="Estimado" className="text-right tabular-nums">{moeda(c.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        {/* Bens patrimoniais em uso no projeto */}
        <section className="mt-8" aria-labelledby="projeto-bens">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="projeto-bens" className="text-lg font-semibold tracking-tight">Equipamentos e bens</h2>
            <Link href={`/estoque/equipamentos?projeto=${id}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Ver todos</Link>
          </div>
          <div className={`${cardCls} overflow-x-auto`}>
            {bens.length === 0 ? (
              <VazioCompacto icon={Package} className="justify-center px-3 py-6">Nenhum bem em uso neste projeto.</VazioCompacto>
            ) : (
              <Table cartaoNoCelular>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Patrimônio</TableHead>
                    <TableHead className="min-w-44">Bem</TableHead>
                    <TableHead>Proprietário</TableHead>
                    <TableHead className="min-w-32">Local de uso</TableHead>
                    <TableHead className="min-w-32">Guarda</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bens.slice(0, BENS_NA_TELA).map((bem) => (
                    <TableRow key={bem.id}>
                      <TableCell className="font-mono text-xs">{bem.codigo_patrimonio ?? "—"}</TableCell>
                      <TableCell data-label="Bem"><Link href={`/estoque/equipamentos?focus=${bem.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">{bem.bem ?? `Bem #${bem.id}`}</Link></TableCell>
                      <TableCell data-label="Proprietário">{bem.proprietario ?? "—"}</TableCell>
                      <TableCell data-label="Local de uso" className="text-muted-foreground">{bem.local_uso ?? "—"}</TableCell>
                      <TableCell data-label="Guarda" className="text-muted-foreground">{bem.responsavel_guarda ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                  {bens.length > BENS_NA_TELA && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">Mostrando os primeiros {BENS_NA_TELA}. Abra “Ver todos” para a lista inteira.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        {vinculos && <VinculosProjeto projetoId={id} pessoas={vinculos} />}

      </main>
    </div>
  );
}
