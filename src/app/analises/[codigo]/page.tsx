import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  calcularCurvaCustoAmostras,
  equipCustoDia,
  gargalo,
  horasBancadaPorAmostra,
  insumosSelecionados,
  type EquipAlloc,
  type Etapa,
  type InsumoLinha,
} from "@/lib/costing/engine";
import { calcularTodas } from "@/lib/costing/loader";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { HelpExample, HelpFormula, HelpTip } from "@/components/common/HelpTip";
import { CustoAnaliseChart } from "@/components/analises/CustoAnaliseChart";
import {
  EquipamentosEditTable,
  type EquipamentoEditRowData,
  type EquipamentoOption,
} from "@/components/analises/EquipamentosEditTable";
import { EtapasEditTable, type EtapaEditRowData } from "@/components/analises/EtapasEditTable";
import {
  MateriaisEditTable,
  type InsumoOption,
  type MaterialEditRowData,
} from "@/components/analises/MateriaisEditTable";
import { atualizarCatalogoAnalise } from "@/lib/actions/receita";
import { AnaliseSituacao } from "@/components/analises/AnaliseCatalogoAcoes";
import { podeEditarAnalises } from "@/lib/auth/permissao-efetiva";
import { usuarioAtual } from "@/lib/auth/roles";
import { AlternativasValidacao, type AlternativaLinha } from "@/components/analises/AlternativasValidacao";
import { formatCurrency, formatNumber } from "@/lib/formatters";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { FormAcao } from "@/components/common/FormAcao";
import { nomesResumidos } from "@/lib/orcamento/insumos-sem-custo";
import { novaLeitura, semRegistro } from "@/lib/supabase/leitura";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

type EquipamentoVinculado = {
  id: number;
  equipamento_id: number;
  peso_alocacao: number | null;
  equipamentos: {
    nome: string;
    quantidade: number | null;
    custo_unitario: number | null;
    vida_util_anos: number | null;
    percentual_manutencao_anual: number | null;
    manutencao_anual_fixa: number | null;
    possui: boolean | null;
    custo_parceiro_por_amostra?: number | null;
    custo_parceiro_estimado?: boolean | null;
  } | null;
};

type MaterialVinculado = {
  id: number;
  nome_etapa: string;
  nome_atividade: string;
  especificacao_insumo: string | null;
  grupo_escolha: string | null;
  alternativa_situacao: string | null;
  alternativa_observacao: string | null;
  alternativa_validada_em: string | null;
  quantidade_por_amostra: number | null;
  unidade: string | null;
  modo_cobranca: string | null;
  base_calculo: string | null;
  preferencial: boolean | null;
  etapa_id: number | null;
  insumo_id: number | null;
  insumos: {
    especificacao: string | null;
    nome_item: string | null;
    unidade: string | null;
    custo_unitario: number | null;
    estoque_seguranca: number | null;
    ponto_reposicao: number | null;
    lead_time_dias: number | null;
  } | null;
};

type SaldoEstoque = {
  insumo_id: number;
  disponivel: number | null;
  em_maos?: number | null;
  reservado?: number | null;
  unidade: string | null;
};

type InsumoOpcao = {
  id: number;
  especificacao: string | null;
  nome_item: string | null;
  unidade: string | null;
};

type EquipamentoOpcao = {
  id: number;
  nome: string;
};

const panel = "rounded-lg border border-border bg-card p-3 shadow-sm";
const labelClass = "text-xs font-medium text-blue-700 dark:text-blue-300";
const inputClass = "mt-0.5 h-7 w-full rounded-md border border-blue-300 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-blue-950 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-100";
const primaryButtonClass = "rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90";
const editablePanelClass = "rounded-md border border-blue-200 bg-blue-50/35 p-2 dark:border-blue-900 dark:bg-blue-950/15";
const navItems = [
  ["Resumo", "resumo"],
  ["Ficha técnica", "ficha-tecnica"],
  ["Insumos", "materiais-insumos"],
  ["Equipamentos", "equipamentos"],
  ["Custo", "custeio"],
  ["Estoque", "estoque"],
  ["Histórico", "historico-versoes"],
] as const;
type ViewId = (typeof navItems)[number][1];

export default async function AnaliseDetalhe({
  params,
  searchParams,
}: {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const leitura = novaLeitura("/analises/[codigo]");
  const { codigo: codigoRaw } = await params;
  const { view } = await searchParams;
  const codigo = decodeURIComponent(codigoRaw);
  const activeView = isViewId(view) ? view : "resumo";
  const supabase = await createClient();
  const [podeEditar, usuario] = await Promise.all([podeEditarAnalises(), usuarioAtual()]);
  // 0159: quem valida alternativas (o banco confere de novo).
  const podeValidarAlternativas = Boolean(usuario && !usuario.suspenso
    && ["laboratorio", "coordenador", "supervisor", "admin"].includes(usuario.papel));

  const { data: analise } = await leitura.de("análises", supabase
    .from("analises")
    .select("codigo, nome, nome_simplificado, descricao, status, ativo, ofertavel")
    .eq("codigo", codigo)
    .single());
  if (!analise) semRegistro(leitura);

  const [
    { data: etapas },
    { data: equipamentos },
    { data: materiais },
    { data: insumosCatalogo },
    { data: equipamentosCatalogo },
  ] = await Promise.all([
    leitura.de("etapas das análises", supabase
      .from("etapas")
      .select("*")
      .eq("codigo_analise", codigo)
      .order("ordem", { nullsFirst: false })),
    leitura.de("equipamentos das análises", supabase
      .from("equipamento_analise")
      .select(
        "id, equipamento_id, peso_alocacao, equipamentos(nome, quantidade, custo_unitario, vida_util_anos, percentual_manutencao_anual, manutencao_anual_fixa, possui, custo_parceiro_por_amostra, custo_parceiro_estimado)",
      )
      .eq("codigo_analise", codigo)
      .gt("peso_alocacao", 0)),
    leitura.de("insumos das análises", supabase
      .from("insumo_analise")
      .select(
        "id, nome_etapa, nome_atividade, especificacao_insumo, grupo_escolha, alternativa_situacao, alternativa_observacao, alternativa_validada_em, quantidade_por_amostra, unidade, modo_cobranca, base_calculo, preferencial, etapa_id, insumo_id, insumos(especificacao, nome_item, unidade, custo_unitario, estoque_seguranca, ponto_reposicao, lead_time_dias)",
      )
      .eq("codigo_analise", codigo)
      .order("nome_etapa")),
    leitura.de("insumos", supabase
      .from("insumos")
      .select("id, especificacao, nome_item, unidade")
      .eq("ativo", true)
      .order("especificacao")),
    leitura.de("equipamentos", supabase
      .from("equipamentos")
      .select("id, nome")
      .order("nome")),
  ]);

  const etapasT = (etapas ?? []) as unknown as Etapa[];
  const etapasLaboratorio = etapasT.filter((etapa) => !isEtapaPosAnalise(etapa));
  const etapasPosAnalise = etapasT.filter((etapa) => isEtapaPosAnalise(etapa));
  const materiaisT = (materiais ?? []) as unknown as MaterialVinculado[];
  const equipamentosT = (equipamentos ?? []) as unknown as EquipamentoVinculado[];
  const insumosOpcoes = (insumosCatalogo ?? []) as InsumoOpcao[];
  const equipamentosOpcoes = (equipamentosCatalogo ?? []) as EquipamentoOpcao[];
  const idsInsumos = [...new Set(materiaisT.map((m) => m.insumo_id).filter((id): id is number => id != null))];

  const saldoResult =
    idsInsumos.length > 0
      ? await leitura.de("saldo do estoque", supabase
          .from("v_estoque_saldo")
          .select("insumo_id, disponivel, em_maos, reservado, unidade")
          .in("insumo_id", idsInsumos))
      : { data: [] as SaldoEstoque[] };
  const saldoPorInsumo = new Map(
    ((saldoResult.data ?? []) as SaldoEstoque[]).map((saldo) => [saldo.insumo_id, saldo]),
  );

  let custoData = null as Awaited<ReturnType<typeof calcularTodas>> | null;
  let custo = null as Awaited<ReturnType<typeof calcularTodas>>["breakdowns"][number] | null;
  let erroCusteio = false;
  try {
    custoData = await calcularTodas();
    custo = custoData.breakdowns.find((b) => b.codigo === codigo) ?? null;
  } catch {
    erroCusteio = true;
  }
  const semVinculo = custo?.insumosSemVinculo ?? [];
  const semPreco = (custo?.insumosSemCusto ?? []).filter((nome) => !semVinculo.includes(nome));

  const g = gargalo(etapasLaboratorio);
  const tempoBancada = horasBancadaPorAmostra(etapasLaboratorio);
  const prazoLaboratorio = Math.max(0, ...etapasLaboratorio.map((e) => Number((e as unknown as { dia_fim_max?: number | null }).dia_fim_max ?? 0)));
  const prazoPosAnalise = Math.max(0, ...etapasPosAnalise.map((e) => Number((e as unknown as { dia_fim_max?: number | null }).dia_fim_max ?? 0)));
  const prazoTotal = Math.max(prazoLaboratorio, prazoPosAnalise);
  const posAnaliseSemParametros = etapasPosAnalise.some((e) => !e.tempo_maquina_h && !e.tempo_bancada_h);
  const comId = materiaisT.map((m) => ({ ...toInsumoLinha(m), id: m.id }));
  const alternativasOrcadas = insumosSelecionados(comId).map((l) => l.id);
  const alternativas: AlternativaLinha[] = materiaisT
    .filter((m) => m.grupo_escolha && m.grupo_escolha.trim() !== "")
    .map((m) => {
      const custo = m.insumos?.custo_unitario ?? null;
      return {
        id: m.id,
        grupo_escolha: (m.grupo_escolha as string).trim(),
        especificacao_insumo: m.especificacao_insumo,
        custo_por_amostra: custo != null ? custo * Number(m.quantidade_por_amostra ?? 0) : null,
        alternativa_situacao: m.alternativa_situacao ?? null,
        alternativa_observacao: m.alternativa_observacao ?? null,
        alternativa_validada_em: m.alternativa_validada_em ?? null,
      };
    });
  const curvaCusto =
    custoData && !erroCusteio
      ? calcularCurvaCustoAmostras({
          codigo,
          etapas: etapasT,
          equip: equipamentosT.map((linha) => toEquipAlloc(linha, custoData.params.dias_uteis_ano)),
          insumos: materiaisT.map(toInsumoLinha),
          valorHoraPessoal: custoData.valorHoraPessoal,
          custoHoraOverhead: custoData.custoHoraOverhead,
          params: custoData.params,
          maxAmostras: maxAmostrasCurva(g.amostrasDia),
        })
      : [];
  const avisos = [
    etapasT.length === 0 ? "Sem etapas cadastradas." : null,
    materiaisT.length === 0 ? "Sem materiais/insumos vinculados." : null,
    equipamentosT.length === 0 ? "Sem equipamentos vinculados." : null,
    materiaisT.some((m) => Number(m.quantidade_por_amostra ?? 0) > 0 && !m.insumo_id)
      ? "Há materiais com consumo técnico sem vínculo com item de estoque."
      : null,
    analise.ativo && !analise.ofertavel ? "Análise ativa, mas fora da oferta comercial." : null,
    analise.ativo && /experimental|experimento|revis|avali|pend|todo/i.test(analise.status ?? "")
      ? "Análise ativa com observação pendente de revisão."
      : null,
    posAnaliseSemParametros
      ? "Bioinformática classificada como pós-análise, mas ainda sem parâmetros de custo/prazo cadastrados."
      : null,
    !custo || custo.custoTotal <= 0 ? "Custeio calculado ausente ou zerado." : null,
  ].filter(Boolean) as string[];

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <Breadcrumbs items={[{ label: "Análises", href: "/analises" }, { label: analise.nome_simplificado || analise.nome || codigo }]} />

        <section className="mt-3 rounded-lg border border-border bg-card shadow-sm">
          <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {/* o nome que a equipe usa é o título; o código do sistema fica ao lado, menor */}
                <h1 className="text-xl font-semibold tracking-tight">{analise.nome_simplificado || analise.nome || analise.codigo}</h1>
                {(analise.nome_simplificado || analise.nome) && (
                  <span className="font-mono text-sm text-muted-foreground">{analise.codigo}</span>
                )}
                <Badge>{analise.ativo ? "Ativa" : "Inativa"}</Badge>
                <Badge muted>{analise.ofertavel ? "Ofertável" : "Não ofertável"}</Badge>
                {analise.status && <Badge muted>{analise.status}</Badge>}
              </div>
              {analise.nome_simplificado && analise.nome && analise.nome !== analise.nome_simplificado && (
                <p className="mt-1 text-sm font-medium text-muted-foreground">{analise.nome}</p>
              )}
              {analise.descricao && <p className="mt-2 max-w-4xl text-sm leading-5 text-muted-foreground">{analise.descricao}</p>}
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <MiniStat label="Etapas" value={String(etapasT.length)} />
                <MiniStat label="Insumos" value={String(materiaisT.length)} />
                <MiniStat label="Equip." value={String(equipamentosT.length)} />
                <MiniStat label="Capacidade" value={g.amostrasDia > 0 ? `${formatNumber(g.amostrasDia)}/dia` : "—"} />
                <MiniStat label="Preço" value={custo ? formatCurrency(custo.preco) : "—"} />
              </div>
            </div>

            <FormAcao action={atualizarCatalogoAnalise} className={`grid content-start gap-2 ${editablePanelClass}`}>
              <input type="hidden" name="codigo" value={codigo} />
              <fieldset disabled={!podeEditar} className="contents">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass}>Nome curto</span>
                  <input name="nome_simplificado" defaultValue={analise.nome_simplificado ?? ""} className={inputClass} />
                </label>
                <label className="block">
                  <span className={labelClass}>Situação</span>
                  <input name="status" defaultValue={analise.status ?? ""} className={inputClass} />
                </label>
              </div>
              <label className="block">
                <span className={labelClass}>Descrição</span>
                <textarea name="descricao" defaultValue={analise.descricao ?? ""} className={`${inputClass} h-16 min-h-16 resize-y`} />
              </label>
              {podeEditar ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button className={primaryButtonClass}>Salvar cadastro</button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Somente consulta: editar exige a permissão “Editar análises”.</p>
              )}
              </fieldset>
            </FormAcao>
            <div className="lg:col-start-2">
              <AnaliseSituacao
                codigo={codigo}
                ativo={analise.ativo}
                ofertavel={analise.ofertavel}
                podeEditar={podeEditar}
              />
            </div>
          </div>
        </section>

        {avisos.length > 0 && (
          <div className="mt-5 rounded-lg border border-warning-strong/30 bg-warning-soft p-4 text-sm text-warning-strong">
            <p className="font-medium">Alertas de completude</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {avisos.map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
            </ul>
          </div>
        )}

        <nav className="sticky top-2 z-10 mt-5 flex flex-wrap gap-1.5 rounded-lg border border-border bg-background/95 p-1.5 text-xs shadow-sm backdrop-blur">
          {navItems.map(([label, id]) => (
            <Link
              key={id}
              href={`/analises/${encodeURIComponent(codigo)}?view=${id}`}
              className={`rounded-md px-3 py-1.5 font-medium ${
                activeView === id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {activeView === "resumo" && (
          <section className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Execuções/dia" value={g.execucoesDia > 0 ? formatNumber(g.execucoesDia) : "—"} compact />
            <Stat label="Amostras/exec." value={g.amostrasPorExecucao > 0 ? formatNumber(g.amostrasPorExecucao) : "—"} compact />
            <Stat
              label="Bancada/amostra"
              value={tempoBancada > 0 ? `${formatNumber(tempoBancada)} h` : "—"}
              compact
              ajuda={
                <HelpTip title="Bancada por amostra">
                  <p>Horas de <b>trabalho manual</b> por amostra: horas de bancada de uma corrida ÷ amostras por corrida.</p>
                  <HelpExample>3 h por corrida e 12 amostras por corrida → 0,25 h por amostra.</HelpExample>
                </HelpTip>
              }
            />
            <Stat label="Prazo lab." value={prazoLaboratorio > 0 ? `${prazoLaboratorio} dias` : "—"} compact />
            <Stat
              label="Prazo total"
              value={prazoTotal > 0 ? `${prazoTotal} dias` : "—"}
              compact
              ajuda={
                <HelpTip title="Prazo total">
                  <p>Dia em que termina a <b>última etapa</b>, contando o laboratório e a pós-análise (bioinformática).</p>
                </HelpTip>
              }
            />
            {/* insumos, equipamentos e preço já estão nos números do alto: aqui não se repetem */}
            <Stat label="Custo total" value={custo ? formatCurrency(custo.custoTotal) : "—"} compact />
          </section>
        )}
        {custo && custo.insumosSemCusto.length > 0 && (
          <div role="status" className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-strong">
            <p>Custo incompleto: até resolver, o que está abaixo conta como zero.</p>
            <ul className="mt-0.5 list-disc pl-5">
              {semVinculo.length > 0 && (
                <li>
                  Sem ligação com o cadastro: {nomesResumidos(semVinculo)}.{" "}
                  <Link href="/analises/ligar-insumos" className="font-medium underline">
                    Ligar ao cadastro
                  </Link>
                </li>
              )}
              {semPreco.length > 0 && (
                <li>
                  Sem preço ou sem conversão de unidade: {nomesResumidos(semPreco)}.{" "}
                  <Link href="/cadastros/insumos" className="font-medium underline">
                    Cadastrar em Insumos
                  </Link>
                </li>
              )}
            </ul>
          </div>
        )}
        {custo && (custo.equipamentosEstimados ?? []).length > 0 && (
          <p role="status" className="mt-3 rounded-md bg-info-soft px-3 py-2 text-sm text-info-strong">
            Estimativa: o custo por amostra de {(custo.equipamentosEstimados ?? []).join(", ")} (equipamento de parceiro) ainda não
            foi confirmado. Atualize em Estoque → Equipamentos → Tipos e custo quando tiver o valor do parceiro.
          </p>
        )}

        {activeView === "ficha-tecnica" && (
        <Section
          title="Ficha técnica"
          help={
            <HelpTip title="Ficha técnica">
              <p>Tempos, capacidade e etapas editáveis da análise selecionada.</p>
              <p><b>Exec/dia</b> é o número de corridas por dia e <b>Amostras/exec.</b>, quantas amostras cabem em cada corrida. Os menores valores entre as etapas definem a capacidade e o lote da análise.</p>
              <p><b>Bancada h</b> são as horas de trabalho manual por corrida; divididas pelo lote, formam o custo de pessoal e o overhead de cada amostra.</p>
              <HelpExample>Etapa A: 4 corridas/dia de 96 amostras; etapa B: 2 corridas/dia de 12 → capacidade de 24 amostras/dia.</HelpExample>
            </HelpTip>
          }
        >
          <EtapasEditTable
            codigo={codigo}
            titulo="Laboratório"
            etapas={etapasLaboratorio.map((etapa) => toEtapaEditRowData(etapa, materiaisT))}
            showAddForm
            podeEditar={podeEditar}
          />
          <EtapasEditTable
            codigo={codigo}
            titulo="Pós-análise / Bioinformática"
            etapas={etapasPosAnalise.map((etapa) => toEtapaEditRowData(etapa, materiaisT))}
            emptyText="Nenhuma etapa pós-análise cadastrada."
            podeEditar={podeEditar}
          />
        </Section>
        )}

        {activeView === "materiais-insumos" && (
        <Section
          title="Insumos"
          help={
            <HelpTip title="Cobrança e grupos">
              <p>Materiais técnicos, item de estoque, consumo por amostra e modo de cobrança.</p>
              <p><b>Cobrança</b> “por amostra” multiplica o consumo pelo número de amostras; “por execução” cobra o item uma vez por corrida e divide entre as amostras do lote.</p>
              <p>Linhas com o mesmo <b>Grupo</b> são alternativas: entra só uma. Por segurança, o orçamento usa a mais cara entre as que servem; em “Alternativas”, abaixo da tabela, marque a que não serve.</p>
              <HelpExample>Controle de R$ 60 por execução e lote de 12: R$ 5 por amostra.</HelpExample>
            </HelpTip>
          }
        >
          <MateriaisEditTable
            codigo={codigo}
            materiais={materiaisT.map(toMaterialEditRowData)}
            insumos={insumosOpcoes.map(toInsumoOption)}
            etapas={etapasT.map((etapa) => ({ nome_etapa: etapa.nome_etapa ?? "", nome_atividade: etapa.nome_atividade ?? "" }))}
            podeEditar={podeEditar}
          />
          <AlternativasValidacao
            codigo={codigo}
            linhas={alternativas}
            orcadas={alternativasOrcadas}
            podeValidar={podeValidarAlternativas}
          />
        </Section>
        )}

        {activeView === "equipamentos" && (
        <Section
          title="Equipamentos"
          help={
            <HelpTip title="Custo de equipamento">
              <p>Equipamentos vinculados à receita e parâmetros usados no custo.</p>
              <p>O custo diário de cada equipamento (depreciação pela <b>vida útil</b> mais manutenção anual, ÷ dias úteis do ano) é multiplicado pelo <b>peso</b> e dividido pela capacidade diária da análise.</p>
              <HelpExample>R$ 50/dia × peso 0,5 ÷ 24 amostras/dia ≈ R$ 1,04 por amostra.</HelpExample>
            </HelpTip>
          }
        >
          <EquipamentosEditTable
            codigo={codigo}
            equipamentos={equipamentosT.map(toEquipamentoEditRowData)}
            opcoes={equipamentosOpcoes.map(toEquipamentoOption)}
            podeEditar={podeEditar}
          />
        </Section>
        )}

        {activeView === "custeio" && (
        <Section
          title="Custo"
          help={
            <HelpTip title="Composição do custo">
              <p>Composição calculada com os custos atuais.</p>
              <p>O <b>custo analítico</b> soma reagentes, equipamento e pessoal; com o overhead, forma o custo total. O preço aplica os <b>fatores</b> de Parâmetros de custeio.</p>
              <p>Os valores são só exibidos: nada é gravado e orçamentos já emitidos não mudam.</p>
              <HelpFormula>preço = custo total × (1 + fatores)</HelpFormula>
            </HelpTip>
          }
        >
          {erroCusteio && <p className="text-sm text-warning-strong">Não foi possível carregar o custeio atual.</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Reagentes" value={custo ? formatCurrency(custo.reagentes) : "—"} compact />
            <Stat label="Equipamento" value={custo ? formatCurrency(custo.equipamento) : "—"} compact />
            <Stat label="Pessoal" value={custo ? formatCurrency(custo.pessoal) : "—"} compact />
            <Stat label="Overhead" value={custo ? formatCurrency(custo.overhead) : "—"} compact />
            <Stat label="Custo analítico" value={custo ? formatCurrency(custo.custoAnalitico) : "—"} compact />
            <Stat label="Custo total" value={custo ? formatCurrency(custo.custoTotal) : "—"} compact />
            <Stat label="Fatores" value={custo ? `${formatNumber(custo.fatores * 100)}%` : "—"} compact />
            <Stat label="Preço" value={custo ? formatCurrency(custo.preco) : "—"} compact />
            <Stat label="Prazo laboratório" value={prazoLaboratorio > 0 ? `${prazoLaboratorio} dias` : "—"} compact />
            <Stat label="Prazo pós-análise" value={prazoPosAnalise > 0 ? `${prazoPosAnalise} dias` : "—"} compact />
            <Stat label="Prazo total" value={prazoTotal > 0 ? `${prazoTotal} dias` : "—"} compact />
          </div>
          {posAnaliseSemParametros && (
            <p className="mt-3 text-sm text-warning-strong">
              Bioinformática classificada como pós-análise, mas ainda sem parâmetros de custo/prazo cadastrados.
            </p>
          )}
          <CustoAnaliseChart data={curvaCusto} capacidade={curvaCusto[0]?.capacidadeOperacional ?? g.amostrasDia} />
        </Section>
        )}

        {activeView === "estoque" && (
        <Section
          title="Estoque"
          help={
            <HelpTip title="Estoque">
              <p>Disponibilidade dos insumos vinculados.</p>
              <p>Apenas informativo: esta ficha não reserva, não baixa e não abre compras.</p>
            </HelpTip>
          }
        >
          <div className="mt-2 overflow-x-auto">
            <Table grade>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Insumo</TableHead>
                  <TableHead>Disponível</TableHead>
                  <TableHead>Mínimo</TableHead>
                  <TableHead>Estoque de segurança</TableHead>
                  <TableHead>Prazo do fornecedor</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materiaisT.map((material) => {
                  const saldo = material.insumo_id ? saldoPorInsumo.get(material.insumo_id) : null;
                  const disponivel = Number(saldo?.disponivel ?? 0);
                  const ponto = Number(material.insumos?.ponto_reposicao ?? 0);
                  return (
                    <TableRow key={material.id}>
                      <TableCell>
                        {/* com vínculo, vale o nome atual do cadastro do insumo; o texto da receita pode estar desatualizado */}
                        {material.insumo_id && material.insumos?.especificacao
                          ? material.insumos.especificacao
                          : material.especificacao_insumo ?? "—"}
                        {material.insumo_id && material.insumos?.especificacao && material.especificacao_insumo &&
                          material.especificacao_insumo.trim() !== material.insumos.especificacao.trim() && (
                            <span className="block text-[11px] text-muted-foreground">Na receita: {material.especificacao_insumo}</span>
                          )}
                      </TableCell>
                      <TableCell>{material.insumo_id ? `${fmt(disponivel)} ${saldo?.unidade ?? material.insumos?.unidade ?? ""}` : "—"}</TableCell>
                      <TableCell>{fmt(material.insumos?.ponto_reposicao)}</TableCell>
                      <TableCell>{fmt(material.insumos?.estoque_seguranca)}</TableCell>
                      <TableCell>{material.insumos?.lead_time_dias ? `${material.insumos.lead_time_dias} dias` : "—"}</TableCell>
                      <TableCell>{!material.insumo_id ? "sem vínculo" : ponto > 0 && disponivel <= ponto ? "abaixo do ponto" : "ok"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Section>
        )}

        {activeView === "historico-versoes" && (
        <Section title="Histórico/Versões">
          <div className="rounded-lg border border-warning-strong/30 bg-warning-soft p-4 text-sm text-warning-strong">
            <p className="font-medium">Esta ficha ainda não guarda versões</p>
            <p className="mt-1">
              Mudanças na receita valem para novos cálculos. Propostas já emitidas mantêm os valores da emissão.
            </p>
          </div>
          <Link href="/analises" className="mt-4 inline-flex text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
            Voltar para análises
          </Link>
        </Section>
        )}
      </main>
    </div>
  );
}

function fmt(value: number | null | undefined) {
  return value == null ? "—" : formatNumber(value);
}

function isEtapaPosAnalise(etapa: Etapa) {
  return (
    etapa.escopo_operacional === "pos_analise" ||
    /bioinform/i.test(`${etapa.nome_etapa ?? ""} ${etapa.nome_atividade ?? ""}`)
  );
}

function isViewId(view: string | undefined): view is ViewId {
  return navItems.some(([, id]) => id === view);
}

function toEtapaEditRowData(
  etapa: Etapa,
  materiais: { nome_etapa: string | null; nome_atividade: string | null }[],
): EtapaEditRowData {
  const e = etapa as Etapa & {
    id: number;
    ordem?: number | null;
    tipo_limitacao?: string | null;
    atividade_opcional?: boolean | null;
  };
  return {
    id: e.id,
    ordem: e.ordem ?? null,
    nome_etapa: e.nome_etapa ?? null,
    nome_atividade: e.nome_atividade ?? null,
    execucoes_por_dia: e.execucoes_por_dia ?? null,
    amostras_por_execucao: e.amostras_por_execucao ?? null,
    tempo_maquina_h: e.tempo_maquina_h ?? null,
    tempo_bancada_h: e.tempo_bancada_h ?? null,
    tipo_limitacao: e.tipo_limitacao ?? null,
    atividade_opcional: e.atividade_opcional ?? null,
    materiais: materiais.filter((m) => m.nome_etapa === e.nome_etapa && m.nome_atividade === e.nome_atividade).length,
  };
}

function toMaterialEditRowData(material: MaterialVinculado): MaterialEditRowData {
  return {
    id: material.id,
    nome_etapa: material.nome_etapa,
    nome_atividade: material.nome_atividade,
    especificacao_insumo: material.especificacao_insumo,
    grupo_escolha: material.grupo_escolha,
    quantidade_por_amostra: material.quantidade_por_amostra,
    unidade: material.unidade,
    modo_cobranca: material.modo_cobranca,
    preferencial: material.preferencial,
    insumo_id: material.insumo_id,
    insumo_rotulo: material.insumos?.especificacao ?? material.insumos?.nome_item ?? "Sem vínculo",
    custo_unitario: material.insumos?.custo_unitario ?? null,
  };
}

function toInsumoLinha(material: MaterialVinculado): InsumoLinha {
  return {
    nome_etapa: material.nome_etapa,
    nome_atividade: material.nome_atividade,
    especificacao_insumo: material.especificacao_insumo,
    grupo_escolha: material.grupo_escolha,
    alternativa_situacao: material.alternativa_situacao ?? null,
    quantidade_por_amostra: material.quantidade_por_amostra,
    modo_cobranca: material.modo_cobranca,
    custo_unitario: material.insumos?.custo_unitario ?? null,
    insumo_id: material.insumo_id,
  };
}

function toInsumoOption(insumo: InsumoOpcao): InsumoOption {
  return {
    id: insumo.id,
    label: insumo.especificacao ?? insumo.nome_item ?? `Insumo ${insumo.id}`,
  };
}

function toEquipAlloc(linha: EquipamentoVinculado, diasUteisAno: number): EquipAlloc {
  return {
    peso: Number(linha.peso_alocacao ?? 0),
    custoDia: linha.equipamentos ? equipCustoDia(linha.equipamentos, diasUteisAno) : 0,
    custoPorAmostra: linha.equipamentos?.custo_parceiro_por_amostra ?? null,
    nome: linha.equipamentos?.nome,
    estimado: linha.equipamentos?.custo_parceiro_estimado === true,
  };
}

function maxAmostrasCurva(amostrasDia: number) {
  const capacidade = Math.max(1, Math.floor(amostrasDia || 1));
  return Math.min(Math.max(capacidade * 3, 24), 384);
}

function toEquipamentoEditRowData(linha: EquipamentoVinculado): EquipamentoEditRowData {
  return {
    id: linha.id,
    nome: linha.equipamentos?.nome ?? "—",
    peso_alocacao: linha.peso_alocacao,
    quantidade: linha.equipamentos?.quantidade ?? null,
    custo_unitario: linha.equipamentos?.custo_unitario ?? null,
    vida_util_anos: linha.equipamentos?.vida_util_anos ?? null,
    percentual_manutencao_anual: linha.equipamentos?.percentual_manutencao_anual ?? null,
    manutencao_anual_fixa: linha.equipamentos?.manutencao_anual_fixa ?? null,
    possui: linha.equipamentos?.possui ?? null,
  };
}

function toEquipamentoOption(equipamento: EquipamentoOpcao): EquipamentoOption {
  return {
    id: equipamento.id,
    label: equipamento.nome,
  };
}

function Badge({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
        muted
          ? "bg-muted text-muted-foreground ring-border"
          : "bg-success-soft text-success-strong ring-success-strong/30"
      }`}
    >
      {children}
    </span>
  );
}

/** Título + "?" e nada mais: a explicação da seção vai no `help` (HelpTip). */
function Section({
  title,
  help,
  children,
}: {
  title: string;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-6">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
        {help}
      </div>
      <div className={`mt-2 ${panel}`}>{children}</div>
    </section>
  );
}

function Stat({
  label,
  value,
  compact = false,
  ajuda,
}: {
  label: string;
  value: string;
  compact?: boolean;
  ajuda?: ReactNode;
}) {
  return (
    <div className={compact ? "rounded-md border border-border/60 bg-muted/35 px-3 py-2" : panel}>
      <p className="flex items-center gap-1 text-[11px] text-muted-foreground">{label}{ajuda}</p>
      <p className="mt-0.5 text-base font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-background/60 px-2.5 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

