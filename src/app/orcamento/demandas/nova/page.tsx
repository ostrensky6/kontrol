import Link from "next/link";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import {
  DemandaForm,
  type AnaliseCatalogoDemanda,
  type GrupoAmostraDemanda,
} from "@/components/orcamento/DemandaForm";
import { calcularTodas } from "@/lib/costing/loader";
import { createClient } from "@/lib/supabase/server";
import { calcularPrevisaoOperacionalDemanda } from "@/lib/orcamento/previsao-operacional";
import { reagentesParaEstimativa } from "@/lib/orcamento/reagentes-estimativa";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";

export const dynamic = "force-dynamic";

export default async function NovaDemandaPage() {
  const leitura = novaLeitura("/orcamento/demandas/nova");
  const supabase = await createClient();
  const [
    { data: clientes },
    { data: projetos },
    { data: analisesCatalogo },
    { data: etapasAnalises },
    { breakdowns, insumosDe },
    { data: matrizes },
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
      .select("codigo_analise, nome_etapa, nome_atividade, execucoes_por_dia, amostras_por_execucao")),
    calcularTodas(),
    // A matriz do grupo referencia o cadastro (FK): só códigos cadastrados.
    leitura.de("matrizes de amostra", supabase.from("matrizes_amostras").select("codigo, nome").eq("ativo", true).order("nome")),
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
      reagentes: reagentesParaEstimativa(insumosDe(analise.codigo)),
    };
  });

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
  };

  const gruposAmostras: GrupoAmostraDemanda[] = [{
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
          <Link
            href="/orcamento/demandas"
            className="rounded-md border border-input px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            Voltar à lista
          </Link>
        </div>

        {/* pb-4/px-4 casam com a barra de ação presa (-mx-4 -mb-4) do formulário. */}
        <section className="mt-3 rounded-lg border border-border bg-card px-4 pb-4 pt-3 shadow-sm">
          <DemandaForm
            demanda={demandaNova}
            clientes={(clientes ?? []) as { id: number; nome: string }[]}
            projetos={(projetos ?? []) as { id: number; nome: string }[]}
            analises={analisesFormulario}
            gruposAmostras={gruposAmostras}
            analisesSelecionadas={[]}
            matrizes={(matrizes ?? []) as { codigo: string; nome: string }[]}
            modo="completo"
          />
        </section>
      </main>
    </div>
  );
}
