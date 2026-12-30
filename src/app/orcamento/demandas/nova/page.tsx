import Link from "next/link";

import { HelpTip } from "@/components/common/HelpTip";
import { CopiarDeOrcamento } from "@/components/orcamento/CopiarDeOrcamento";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import {
  DemandaForm,
  type AnaliseCatalogoDemanda,
  type GrupoAmostraDemanda,
} from "@/components/orcamento/DemandaForm";
import { calcularTodas } from "@/lib/costing/loader";
import { createClient } from "@/lib/supabase/server";
import { copiarOrcamento } from "@/lib/orcamento/copiar-orcamento";
import { servicosMaisPedidos } from "@/lib/orcamento/servicos-mais-pedidos";
import { quantos } from "@/lib/plural";
import { calcularPrevisaoOperacionalDemanda } from "@/lib/orcamento/previsao-operacional";
import { reagentesParaEstimativa } from "@/lib/orcamento/reagentes-estimativa";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";

export const dynamic = "force-dynamic";

export default async function NovaDemandaPage({ searchParams }: { searchParams: Promise<{ copiar?: string }> }) {
  const copiarDe = Number((await searchParams).copiar) || null;
  const leitura = novaLeitura("/orcamento/demandas/nova");
  const supabase = await createClient();
  const [
    { data: clientes },
    { data: projetos },
    { data: analisesCatalogo },
    { data: etapasAnalises },
    { breakdowns, insumosDe },
    { data: matrizes },
    { data: anteriores },
    { data: origem },
  ] = await Promise.all([
    leitura.de("clientes", supabase.from("clientes").select("id, nome").eq("ativo", true).order("nome")),
    leitura.de("projetos", supabase.from("projetos").select("id, nome").order("nome")),
    leitura.de("análises", supabase
      .from("analises")
      .select("codigo, nome, nome_simplificado, descricao, status, ativo")
      .eq("ativo", true)
      .eq("ofertavel", true)
      .order("codigo")),
    leitura.de("etapas das análises", supabase
      .from("etapas")
      .select("codigo_analise, nome_etapa, nome_atividade, escopo_operacional, execucoes_por_dia, amostras_por_execucao, tempo_maquina_h, tempo_bancada_h")),
    calcularTodas(),
    // A matriz do grupo referencia o cadastro (FK): só códigos cadastrados.
    leitura.de("matrizes de amostra", supabase.from("matrizes_amostras").select("codigo, nome").eq("ativo", true).order("nome")),
    leitura.de("orçamentos anteriores", supabase.from("demandas_propostas")
      .select("id, titulo, cliente_nome, status, demanda_analises(codigo_analise), orcamento_final_versoes(status)")
      .order("id", { ascending: false })
      .limit(200)),
    !copiarDe ? { data: null } : leitura.de("o orçamento a copiar", supabase
          .from("demandas_propostas")
          .select("titulo, modalidade, instituicao, descricao, escopo_preliminar, matriz_amostra, quantidade_amostras_estimada, prazo_tecnico_dias, demanda_grupos_amostras(id, identificacao, tipo_matriz, quantidade_amostras, unidade, observacao, ordem), demanda_analises(grupo_amostra_id, codigo_analise, quantidade_amostras, origem_quantidade), orcamentos(status, orcamento_itens(codigo_analise, n_amostras)), orcamento_projetos(status)")
          .eq("id", copiarDe)
          .maybeSingle()),
  ]);

  const quantidadeBase = 1;
  const analisesFormulario: AnaliseCatalogoDemanda[] = (analisesCatalogo ?? []).map((analise) => {
    const etapasDaAnalise = (etapasAnalises ?? []).filter((etapa) => etapa.codigo_analise === analise.codigo);
    const capacidades = etapasDaAnalise
      .map((etapa) => Number(etapa.execucoes_por_dia ?? 0) * Number(etapa.amostras_por_execucao ?? 0))
      .filter((capacidade) => capacidade > 0);
    const metodo = etapasDaAnalise[0]?.nome_etapa ?? etapasDaAnalise[0]?.nome_atividade ?? null;
    const previsaoBase = calcularPrevisaoOperacionalDemanda({
      analises: [{ codigo_analise: analise.codigo, quantidade_amostras: quantidadeBase }],
      etapas: etapasAnalises ?? [],
      insumos: [], // só lote e capacidade são usados aqui; os insumos vêm do custeio
    })[0];
    return {
      codigo: analise.codigo,
      nome: analise.nome,
      nome_simplificado: analise.nome_simplificado,
      descricao: analise.descricao,
      status: analise.status ?? "Ativa",
      metodo,
      unidade: "amostra",
      prazo_tecnico_dias: capacidades.length > 0 ? Math.max(1, Math.ceil(quantidadeBase / Math.min(...capacidades))) : null,
      matriz: null,
      custeio_disponivel: breakdowns.some((breakdown) => breakdown.codigo === analise.codigo && Number(breakdown.custoTotal) > 0),
      lote_padrao: previsaoBase?.lote_padrao ?? null,
      capacidade_dia: previsaoBase?.capacidade_dia ?? null,
      reagentes: reagentesParaEstimativa(insumosDe(analise.codigo), etapasDaAnalise),
    };
  });

  const copia = origem
    ? copiarOrcamento({
        demanda: origem,
        grupos: [...(origem.demanda_grupos_amostras ?? [])].sort((a, b) => a.ordem - b.ordem),
        analises: origem.demanda_analises ?? [],
        itensLaboratorio: (origem.orcamentos ?? []).filter((o) => o.status !== "cancelado").flatMap((o) => o.orcamento_itens ?? []),
        ofertaveis: analisesFormulario.map((a) => a.codigo),
        matrizes: (matrizes ?? []).map((m) => m.codigo),
      })
    : null;
  const tinhaCustosDeProjeto = (origem?.orcamento_projetos ?? []).some((p) => p.status !== "cancelado");

  const nomeDaAnalise = new Map(analisesFormulario.map((a) => [a.codigo, a.nome_simplificado?.trim() || a.nome || a.codigo]));
  const maisPedidos = copiarDe ? [] : servicosMaisPedidos(anteriores ?? [], [...nomeDaAnalise.keys()]);

  const demandaNova = {
    id: 0,
    titulo: null,
    cliente_id: null,
    projeto_id: null,
    cliente_nome: null,
    cliente_cnpj: null,
    cliente_contato: null,
    instituicao: null,
    responsavel_interno: null,
    origem: null,
    data_solicitacao: null,
    prazo_esperado: null,
    matriz_amostra: null,
    quantidade_amostras_estimada: 1,
    prazo_tecnico_dias: null,
    modalidade: "analises",
    status: "nova",
    prioridade: "normal",
    descricao: null,
    escopo_preliminar: null,
    observacoes: null,
    ...copia?.demanda,
  };

  const gruposAmostras: GrupoAmostraDemanda[] = copia?.grupos ?? [{
    identificacao: "Grupo A",
    tipo_matriz: null,
    quantidade_amostras: 1,
    unidade: "amostras",
    observacao: null,
  }];

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Breadcrumbs
              items={[
                { label: "Orçamentos", href: "/orcamento/demandas" },
                { label: "Novo orçamento" },
              ]}
            />
            <p className="mt-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
              Entrada comercial
            </p>
            <div className="mt-0.5 flex items-center gap-1">
              <h1 className="text-xl font-semibold tracking-tight">Novo orçamento</h1>
            </div>
          </div>
          <CopiarDeOrcamento
            atual={copia ? copiarDe : null}
            opcoes={(anteriores ?? []).map((o) => ({
              id: o.id,
              rotulo: [`Nº ${o.id}`, o.titulo, o.cliente_nome].filter(Boolean).join(" · "),
            }))}
          />
        </div>

        {maisPedidos.length > 0 && (
          <nav aria-label="Serviços mais pedidos" className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="flex items-center gap-1 text-muted-foreground">
              Serviços mais pedidos
              <HelpTip title="Serviços mais pedidos">
                <p>Modelos prontos, tirados dos orçamentos que a equipe já fez: primeiro os serviços mais aprovados.</p>
                <p>Escolher um traz as análises, as quantidades e a descrição do orçamento mais recente. O cliente fica em branco e os preços usam os custos de hoje.</p>
              </HelpTip>
            </span>
            {maisPedidos.map((servico) => (
              <Link
                key={servico.copiarDe}
                href={`/orcamento/demandas/nova?copiar=${servico.copiarDe}`}
                title={[
                  servico.codigos.map((codigo) => nomeDaAnalise.get(codigo)).join(" + "),
                  quantos(servico.vezes, "orçamento"),
                  servico.aprovados > 0 && quantos(servico.aprovados, "aprovado"),
                ].filter(Boolean).join(" · ")}
                className="max-w-72 truncate rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:border-brand-300 hover:bg-muted"
              >
                {servico.codigos.map((codigo) => nomeDaAnalise.get(codigo)).join(" + ")}
              </Link>
            ))}
          </nav>
        )}

        {copiarDe && !copia && (
          <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
            O orçamento nº {copiarDe} não foi encontrado. O formulário está em branco.
          </p>
        )}
        {copia && (
          <div role="status" className="mt-3 space-y-0.5 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
            <p>
              <b className="font-semibold">Cópia do orçamento nº {copiarDe}.</b> Informe o cliente e confira a descrição e as quantidades.
              Os preços são calculados com os custos de hoje.
            </p>
            {copia.fora.length > 0 && (
              <p className="font-medium text-warning-strong">Fora do catálogo hoje, por isso não vieram: {copia.fora.join(", ")}.</p>
            )}
            {tinhaCustosDeProjeto && (
              <p className="text-muted-foreground">
                Os custos do projeto não vêm na cópia. Na etapa Custos do projeto, use “Usar modelo” ou lance os itens.
              </p>
            )}
          </div>
        )}

        {/* pb-4/px-4 casam com a barra de ação presa (-mx-4 -mb-4) do formulário. */}
        <section className="mt-3 rounded-lg border border-border bg-card px-4 pb-4 pt-3 shadow-sm">
          <DemandaForm
            key={copia ? copiarDe : "novo"}
            demanda={demandaNova}
            clientes={(clientes ?? []) as { id: number; nome: string }[]}
            projetos={(projetos ?? []) as { id: number; nome: string }[]}
            analises={analisesFormulario}
            gruposAmostras={gruposAmostras}
            analisesSelecionadas={copia?.analises ?? []}
            matrizes={(matrizes ?? []) as { codigo: string; nome: string }[]}
            modo="completo"
          />
        </section>
      </main>
    </div>
  );
}
