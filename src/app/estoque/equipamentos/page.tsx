import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { HelpTip } from "@/components/common/HelpTip";
import { AbasEquipamentos } from "@/components/estoque/AbasEquipamentos";
import { AvisosEquipamentos } from "@/components/estoque/AvisosEquipamentos";
import { BemProvider, CadastrarBemBotao, type OpcoesBem } from "@/components/estoque/BemForm";
import { FichaBem } from "@/components/estoque/FichaBem";
import { BENS_POR_PAGINA, FiltrosDosBens, PaginasDosBens, ResumoDosBens, TabelaDeBens, hrefBens } from "@/components/estoque/ListaBens";
import {
  OperacaoUnidade,
  type ManutencaoEquipamento,
  type PlanoManutencao,
  type StatusLogEquipamento,
} from "@/components/estoque/OperacaoUnidade";
import { BotoesPlanilhaBens } from "@/components/estoque/PlanilhaBens";
import { buttonVariants } from "@/components/ui/button";
import { pode } from "@/lib/auth/permissao-efetiva";
import { ordenarAvisos, type AvisoEquipamento } from "@/lib/equipamentos/avisos";
import { PRUMO_PATRIMONIO, filtrarBens, lerFiltrosBens, valoresEmUso } from "@/lib/equipamentos/bens";
import { lerContextoBens } from "@/lib/equipamentos/bens-banco";
import { hojeIso } from "@/lib/formatters";
import { origemPublicaKontrol } from "@/lib/scanner/origem";
import { gerarUrlCurtaKontrol } from "@/lib/scanner/urls";
import { novaLeitura, type Leitura } from "@/lib/supabase/leitura";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined> & {
  tab?: string;
  /** ficha de uma unidade: o destino do QR e dos avisos */
  focus?: string;
  /** formato antigo dos links do scanner; mantido para links já impressos */
  scan?: string;
  pagina?: string;
};

async function lerOperacao(supabase: Awaited<ReturnType<typeof createClientUntyped>>, leitura: Leitura, unidadeId: number) {
  const [manutencoes, planos, historico] = await Promise.all([
    leitura.de("manutenções", supabase
      .from("equipamento_manutencoes")
      .select("id, equipamento_unidade_id, tipo, data_programada, data_inicio, data_conclusao, proxima_data, status, bloqueia_operacao, tecnico_responsavel, descricao, resultado, ordem_servico, numero_documento")
      .eq("equipamento_unidade_id", unidadeId)
      .order("data_programada", { ascending: false })
      .limit(200)),
    leitura.de("planos de manutenção", supabase
      .from("equipamento_planos_manutencao")
      .select("id, equipamento_id, equipamento_unidade_id, tipo, periodicidade_dias, tolerancia_dias, obrigatorio, descricao, ativo")
      .eq("ativo", true)
      .limit(1000)),
    leitura.de("histórico dos equipamentos", supabase
      .from("equipamento_status_log")
      .select("id, equipamento_unidade_id, status_anterior, status_novo, motivo, criado_em")
      .eq("equipamento_unidade_id", unidadeId)
      .order("criado_em", { ascending: false })
      .limit(20)),
  ]);
  return {
    manutencoes: manutencoes.error ? null : ((manutencoes.data ?? []) as ManutencaoEquipamento[]),
    planos: planos.error ? null : ((planos.data ?? []) as PlanoManutencao[]),
    historico: (historico.data ?? []) as StatusLogEquipamento[],
  };
}

export default async function EquipamentosPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const leitura = novaLeitura("/estoque/equipamentos");
  const params = await searchParams;
  const foco = params.focus ?? params.scan;
  const focoId = typeof foco === "string" && /^\d+$/.test(foco) ? Number(foco) : null;
  const filtros = lerFiltrosBens(params);
  const supabase = await createClientUntyped();

  const [{ contexto, falhas }, avisosResult, antecedenciaResult, podeEditar, origem, operacao] = await Promise.all([
    lerContextoBens(supabase),
    leitura.de("avisos de manutenção", supabase
      .from("v_equipamento_avisos")
      .select("equipamento_unidade_id, tipo, obrigatorio, periodicidade_dias, antecedencia_dias, ultima_conclusao, vencimento, situacao, dias_para_vencer, agendada_para, encaminhamento_decisao, encaminhamento_observacao, encaminhado_em, encaminhado")
      .limit(1000)),
    leitura.de("parâmetros", supabase.from("parametros").select("valor").eq("chave", "equipamento_aviso_antecedencia_dias").maybeSingle()),
    pode("cadastros.editar"),
    origemPublicaKontrol(),
    focoId == null ? null : lerOperacao(supabase, leitura, focoId),
  ]);
  for (const falha of falhas) await leitura.anotar(falha.rotulo, falha.erro);

  const { bens, listas, catalogos } = contexto;
  const porId = new Map(bens.map((bem) => [Number(bem.id), bem]));
  const bem = focoId == null ? null : (porId.get(focoId) ?? null);
  const avisos = ordenarAvisos(((avisosResult.data ?? []) as unknown as AvisoEquipamento[])
    .filter((aviso) => (focoId == null ? porId.has(Number(aviso.equipamento_unidade_id)) : Number(aviso.equipamento_unidade_id) === focoId)));
  const antecedenciaPadrao = Number(antecedenciaResult.data?.valor ?? 90);
  const nomeUnidade = (id: number) => {
    const unidade = porId.get(id);
    return `${unidade?.bem ?? "Bem"} · ${unidade?.codigo_patrimonio ?? unidade?.numero_serie ?? `unidade #${id}`}`;
  };
  const opcoes: OpcoesBem = {
    projetos: catalogos.projetos as OpcoesBem["projetos"],
    equipamentos: catalogos.equipamentos as OpcoesBem["equipamentos"],
    locais: valoresEmUso([...listas.locais.map((local) => local.nome), ...bens.map((item) => item.local_uso)]),
    proprietarios: [...listas.proprietarios],
    tipos: [...listas.tipos],
    responsaveis: [...listas.responsaveis],
    hoje: hojeIso(),
  };

  const filtrados = filtrarBens(bens, filtros);
  const paginas = Math.max(1, Math.ceil(filtrados.length / BENS_POR_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Math.floor(Number(params.pagina)) || 1));
  const secaoAvisos = (
    <AvisosEquipamentos avisos={avisos} indisponiveis={avisosResult.error != null} antecedenciaPadrao={antecedenciaPadrao} podeEditar={podeEditar} nomeUnidade={nomeUnidade} />
  );

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <AbasEquipamentos ativa="unidades" />
        <BemProvider opcoes={opcoes}>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <h1 className="text-xl font-semibold tracking-tight">Equipamentos e bens</h1>
              <HelpTip title="Equipamentos e bens">
                <p>
                  Base patrimonial: cada aparelho, veículo, móvel ou computador, com o dono, o projeto, o local e quem
                  guarda. O QR colado no bem abre a ficha dele.
                </p>
                <p>
                  Para cadastrar vários de uma vez, baixe o modelo, preencha e use <b>Importar planilha</b>: o Kontrol
                  confere tudo antes de gravar. <b>Exportar Excel</b> leva a lista com os filtros da tela, e a planilha
                  exportada pode voltar pela importação.
                </p>
                <p>
                  Os bens daqui aparecem no Patrimônio do Prumo, atualizados todo dia. <b>Conexão com o Prumo</b> abre
                  o Patrimônio e atualiza na hora.
                </p>
                <p>
                  Os avisos mostram calibrações e manutenções vencidas ou perto de vencer. Nada é bloqueado sozinho:
                  quem decide é a pessoa responsável.
                </p>
              </HelpTip>
            </div>
            {focoId == null && (
              <div className="flex flex-wrap items-center gap-2">
                {podeEditar && <CadastrarBemBotao />}
                <BotoesPlanilhaBens podeEditar={podeEditar} hrefExportar={hrefBens(filtros, {}, "/estoque/equipamentos/exportar")} />
                {podeEditar && (
                  <a href={PRUMO_PATRIMONIO} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
                    <ExternalLink aria-hidden="true" />
                    Conexão com o Prumo
                  </a>
                )}
              </div>
            )}
          </div>

          {focoId != null ? (
            <>
              <Link href="/estoque/equipamentos?tab=unidades" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Ver todos os bens
              </Link>
              {bem ? (
                <>
                  <FichaBem
                    bem={bem}
                    equipamento={catalogos.equipamentos.find((item) => item.id === Number(bem.equipamento_id))?.nome ?? null}
                    urlQr={gerarUrlCurtaKontrol("equipamento_unidade", focoId, origem)}
                    podeEditar={podeEditar}
                  />
                  {secaoAvisos}
                  <OperacaoUnidade
                    unidadeId={focoId}
                    equipamentoId={bem.equipamento_id == null ? null : Number(bem.equipamento_id)}
                    manutencoes={operacao?.manutencoes ?? null}
                    planos={operacao?.planos ?? null}
                    historico={operacao?.historico ?? []}
                    podeEditar={podeEditar}
                    antecedenciaPadrao={antecedenciaPadrao}
                  />
                </>
              ) : (
                <p role="status" className="mt-3 rounded-lg border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
                  {falhas.length > 0 ? "Não foi possível carregar este bem. Atualize a página para tentar de novo." : `Nenhum bem encontrado para #${focoId}.`}
                </p>
              )}
            </>
          ) : (
            <>
              <FiltrosDosBens bens={bens} filtros={filtros} />
              <ResumoDosBens bens={filtrados} />
              <TabelaDeBens
                bens={filtrados.slice((pagina - 1) * BENS_POR_PAGINA, pagina * BENS_POR_PAGINA)}
                podeEditar={podeEditar}
                filtrada={bens.length > 0}
              />
              <PaginasDosBens pagina={pagina} paginas={paginas} filtros={filtros} />
              {secaoAvisos}
            </>
          )}
        </BemProvider>
      </main>
    </div>
  );
}
