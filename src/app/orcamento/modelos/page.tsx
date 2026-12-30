import Link from "next/link";
import type { ReactNode } from "react";
import { Archive, ArchiveRestore, Check, Copy, History, Search, SlidersHorizontal, X } from "lucide-react";
import { CLASSE_BOTAO_ICONE, CLASSE_BOTAO_ICONE_PERIGO, IconeAcao } from "@/components/common/IconeAcao";

import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { DownloadButton } from "@/components/common/DownloadButton";
import { SubmitButton } from "@/components/common/SubmitButton";
import { HelpTip } from "@/components/common/HelpTip";
import { ItemCatalogoDialog } from "@/components/orcamento/catalogo/ItemCatalogoDialog";
import { UnificarItemDialog } from "@/components/orcamento/catalogo/UnificarItemDialog";
import { ImportarPlanilhaDialog } from "@/components/orcamento/catalogo/ImportarPlanilhaDialog";
import { VincularCadastroDialog, type OpcaoCadastro } from "@/components/orcamento/catalogo/VincularCadastroDialog";
import { FormAcao } from "@/components/common/FormAcao";
import { duplicarTemplateProjeto, excluirTemplate, reativarTemplate } from "@/lib/actions/orcamento-projetos";
import {
  definirAtivoItemCatalogo,
  importarPlanilhaCatalogo,
  resolverPendenciaCatalogo,
  salvarItemCatalogo,
  unificarItensCatalogo,
  vincularItemCatalogo,
} from "@/lib/actions/catalogo-custos";
import { temPermissao } from "@/lib/auth/permissao-efetiva";
import { podeOrcamento } from "@/lib/orcamento/governanca";
import {
  MESES_VALOR_VELHO,
  origemDoValor,
  ROTULO_EVENTO_CATALOGO,
  valorDesatualizado,
} from "@/lib/orcamento/catalogo-custos";
import {
  avisoSemCusto,
  cadastroDaRubrica,
  descreverVinculo,
  mapaVinculos,
  nomeCadastro,
  seloCadastro,
} from "@/lib/orcamento/catalogo-vinculos";
import { formatCurrency as brl, formatDate, formatDateTime } from "@/lib/formatters";
import { NOTA_VALOR_MASCARADO, VALOR_MASCARADO } from "@/lib/cadastros/mascara";
import { precoCatalogoMascarado } from "@/lib/cadastros/salario";
import { contemBuscaEm } from "@/lib/busca";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

type SearchParams = {
  origem?: string;
  rubrica?: string;
  status?: string;
  busca?: string;
  /** "1" = só valores com mais de 8 meses (DC7). */
  velho?: string;
  /** Código do item cujo histórico de valores aparece no painel. */
  historico?: string;
};

type TemplateProjeto = {
  id: number;
  nome: string;
  descricao: string | null;
  itens: Json;
  parametros: Json;
  origem: string;
  criado_em: string;
};

type CatalogoItem = {
  id: string;
  rubrica: string;
  descricao: string;
  unidade: string | null;
  preco_unitario: number | null;
  preco_mascarado?: boolean;
  categoria: string | null;
  origem: string;
  ativo: boolean;
  valid_from: string | null;
  // catálogo vivo (0137): unificação e origem do valor atual
  substituido_por?: string | null;
  valor_atualizado_em?: string | null;
  valor_atualizado_por?: string | null;
  valor_origem_demanda_titulo?: string | null;
};

/** Valor de pessoal informado por quem não tinha a permissão (0139): espera quem tem. */
type PendenciaPessoal = {
  pendencia_id: number;
  rubrica: string;
  descricao: string;
  unidade: string | null;
  preco_unitario: number | null;
  catalogo_item_id: string | null;
  preco_atual: number | null;
  demanda_titulo: string | null;
  usuario: string | null;
  registrado_em: string;
};

type HistoricoValor = {
  registrado_em: string;
  evento: string;
  preco_unitario: number | null;
  preco_anterior: number | null;
  aplicado: boolean;
  demanda_titulo: string | null;
  usuario: string | null;
  observacao: string | null;
};

/** Rubricas na ordem e com os rótulos da visão interna da proposta. */
const RUBRICAS = [
  { id: "PE", rotulo: "PE · Pessoal" },
  { id: "MC", rotulo: "MC · Material de consumo" },
  { id: "MP", rotulo: "MP · Material permanente" },
  { id: "ST", rotulo: "ST · Serviços de terceiros" },
  { id: "VD", rotulo: "VD · Viagens e diárias" },
  { id: "OU", rotulo: "OU · Outros" },
] as const;
const rubricas = RUBRICAS.map((rubrica) => rubrica.id);

export default async function OrcamentoModelosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const leitura = novaLeitura("/orcamento/modelos");
  const filtros = await searchParams;
  const supabase = await createClient();
  const [
    { data: templates },
    { data: catalogoCompleto },
    podeEditarCatalogo,
    podePessoal,
    podeSalario,
    { data: vinculosData },
  ] = await Promise.all([
    leitura.de("modelos de orçamento", supabase
      .from("orcamento_projeto_templates")
      .select("id, nome, descricao, itens, parametros, origem, criado_em")
      .order("criado_em", { ascending: false })),
    // Preço de PE (pessoas nominais) vem mascarado (NULL) do banco para quem
    // não tem "Valores de pessoal no orçamento" (0137). Já vem ordenado.
    leitura.de("catálogo de custos", supabase.rpc("orcamento_projeto_catalogo_listar")),
    // Editar o catálogo: "Modelos e catálogos" (0138, mesma regra da RLS da 0124).
    podeOrcamento("gerir_modelos"),
    temPermissao("orcamentos.pessoal"),
    temPermissao("tecnicos.salario.ver"),
    // Itens ligados aos cadastros de Insumos e Técnicos (0179), sem valores.
    leitura.de("vínculos do catálogo de custos", supabase.rpc("orcamento_projeto_catalogo_vinculos")),
  ]);
  const podeVerPessoal = podePessoal || podeSalario;
  const vinculos = mapaVinculos(vinculosData);
  // Opções para ligar: só para quem edita o catálogo; técnicos só para quem vê salário.
  const [{ data: insumosData }, { data: tecnicosData }] = podeEditarCatalogo
    ? await Promise.all([
        leitura.de("insumos", supabase
          .from("insumos")
          .select("id, especificacao, unidade, custo_total_embalagem, custo_unitario")
          .eq("ativo", true)
          .order("especificacao")),
        podeSalario
          ? leitura.de("técnicos", supabase.from("tecnicos").select("id, nome, processo").eq("ativo", true).order("nome"))
          : Promise.resolve({ data: null }),
      ])
    : [{ data: null }, { data: null }];
  const opcoesInsumo: OpcaoCadastro[] = (insumosData ?? []).map((insumo) => ({
    id: Number(insumo.id),
    nome: insumo.especificacao,
    detalhe: detalheInsumo(insumo),
  }));
  const opcoesTecnico: OpcaoCadastro[] = (tecnicosData ?? []).map((tecnico) => ({
    id: Number(tecnico.id),
    nome: tecnico.nome,
    detalhe: tecnico.processo ?? null,
  }));
  const catalogo = (catalogoCompleto ?? []) as CatalogoItem[];
  const itemHistorico = filtros.historico ? catalogo.find((item) => item.id === filtros.historico) : undefined;
  const { data: historicoData } = itemHistorico
    ? await leitura.de("histórico do catálogo", supabase.rpc("catalogo_projeto_historico", { p_id: itemHistorico.id }))
    : { data: null };
  const historico = (historicoData ?? []) as HistoricoValor[];
  // Pendências de pessoal: só quem pode decidir (catálogo + pessoal) as vê.
  const { data: pendenciasData } =
    podeEditarCatalogo && podeVerPessoal ? await leitura.de("pendências do catálogo", supabase.rpc("catalogo_projeto_pendencias")) : { data: null };
  const pendencias = (pendenciasData ?? []) as PendenciaPessoal[];

  const templatesFiltrados = filtrarTemplates((templates ?? []) as TemplateProjeto[], filtros);
  // A rubrica é escolhida nas abas do catálogo; as contagens das abas seguem os demais filtros.
  const catalogoSemRubrica = filtrarCatalogo(catalogo, { ...filtros, rubrica: undefined });
  const catalogoFiltrado = filtrarCatalogo(catalogo, filtros);
  const abasRubrica = RUBRICAS.map((rubrica) => ({
    ...rubrica,
    total: catalogoSemRubrica.filter((item) => item.rubrica === rubrica.id).length,
  })).filter((aba) => aba.total > 0 || aba.id === filtros.rubrica);
  const templatesAtivos = ((templates ?? []) as TemplateProjeto[]).filter((item) => !isArquivado(item)).length;
  const templatesArquivados = ((templates ?? []) as TemplateProjeto[]).filter(isArquivado).length;
  const itensAtivos = catalogo.filter((item) => item.ativo).length;
  const importados = catalogo.filter((item) => item.origem === "orcamento_projetos_antigo").length;
  const parametrosPadrao = resumirParametrosPadrao((templates ?? []) as TemplateProjeto[]);

  const filtrosAvancados = [filtros.origem, filtros.status, filtros.velho].filter(Boolean).length;
  const temFiltro = Boolean(filtros.busca || filtros.origem || filtros.status || filtros.rubrica || filtros.velho);
  const valoresVelhos = catalogo.filter((item) => item.ativo && valorDesatualizado(dataDoValor(item))).length;
  /** Itens ativos da mesma rubrica para onde um item repetido pode ser unificado. */
  const opcoesUnificar = (item: CatalogoItem) =>
    catalogo
      .filter((outro) => outro.id !== item.id && outro.rubrica === item.rubrica && outro.ativo && !outro.substituido_por)
      .map((outro) => ({ id: outro.id, descricao: outro.descricao, unidade: outro.unidade }));
  const mostrarRubrica = !filtros.rubrica;
  /** MC liga a Insumos; PE liga a Técnicos só para quem vê salário (o banco confere de novo). */
  const podeLigar = (item: CatalogoItem) =>
    item.rubrica === "MC" || (item.rubrica === "PE" && podeSalario);

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href="/orcamento" className="text-xs text-muted-foreground hover:underline">Orçamentos</Link>
            <div className="mt-1 flex items-center gap-1">
              <h1 className="text-xl font-semibold tracking-tight">Modelos e catálogo</h1>
              <HelpTip title="Modelos e catálogo">
                <p>Base reutilizável para montar orçamentos de projeto: <b>modelos</b> com itens prontos, o <b>catálogo institucional</b> de custos por rubrica e os parâmetros padrão.</p>
                <p>Nada é apagado: itens fora de uso são arquivados e continuam no histórico.</p>
              </HelpTip>
            </div>
            {/* resumo em uma linha (28/09), no lugar dos quatro cartões */}
            <p className="mt-0.5 text-sm text-muted-foreground">
              <Numero valor={templatesAtivos} /> {templatesAtivos === 1 ? "modelo ativo" : "modelos ativos"}
              {" · "}<Numero valor={templatesArquivados} /> {templatesArquivados === 1 ? "modelo arquivado" : "modelos arquivados"}
              {" · "}<Numero valor={itensAtivos} /> {itensAtivos === 1 ? "item ativo" : "itens ativos"} no catálogo
              {" · "}<Numero valor={importados} /> de origem importada
            </p>
          </div>
        </div>

        {/* Barra de filtros no padrão do Histórico: busca de largura fixa, o resto num painel.
            A rubrica fica nas abas do catálogo; o campo oculto a preserva ao filtrar. */}
        <form
          key={JSON.stringify(filtros)}
          role="search"
          aria-label="Filtrar modelos e catálogo"
          className="relative mt-4 flex flex-wrap items-center gap-2"
        >
          {filtros.rubrica && <input type="hidden" name="rubrica" value={filtros.rubrica} />}
          <div className="relative w-full sm:w-72">
            <label htmlFor="modelos-busca" className="sr-only">Buscar por código, descrição ou categoria</label>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              id="modelos-busca"
              type="search"
              name="busca"
              defaultValue={filtros.busca ?? ""}
              placeholder="Código, descrição ou categoria"
              className={`${campoCls} w-full pl-8`}
            />
          </div>
          <details>
            <summary className={`${campoCls} flex cursor-pointer list-none items-center gap-1.5 font-medium hover:bg-accent [&::-webkit-details-marker]:hidden`}>
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden />
              Mais filtros
              {filtrosAvancados > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                  {filtrosAvancados}
                </span>
              )}
            </summary>
            <div className="absolute left-0 top-full z-20 mt-2 grid w-[min(24rem,calc(100vw-2rem))] grid-cols-2 gap-3 rounded-lg border border-border bg-card p-4 shadow-lg">
              <CampoFiltro label="Origem">
                <select name="origem" defaultValue={filtros.origem ?? ""} className={inputCls}>
                  <option value="">Todas</option>
                  <option value="kontrol">Kontrol</option>
                  <option value="orcamento_projetos_antigo">Importada</option>
                </select>
              </CampoFiltro>
              <CampoFiltro label="Situação">
                <select name="status" defaultValue={filtros.status ?? ""} className={inputCls}>
                  <option value="">Todos</option>
                  <option value="ativo">Ativo</option>
                  <option value="arquivado">Arquivado</option>
                  <option value="inativo">Inativo</option>
                </select>
              </CampoFiltro>
              <CampoFiltro label="Valor do catálogo">
                <select name="velho" defaultValue={filtros.velho ?? ""} className={inputCls}>
                  <option value="">Todos</option>
                  <option value="1">Mais de {MESES_VALOR_VELHO} meses sem atualizar</option>
                </select>
              </CampoFiltro>
            </div>
          </details>
          <button className="inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-500">
            Filtrar
          </button>
          {temFiltro && (
            <Link href="/orcamento/modelos" className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
              Limpar
            </Link>
          )}
        </form>

        <section id="templates" aria-labelledby="templates-titulo" className="mt-4 scroll-mt-8 rounded-lg border border-border bg-card shadow-sm">
          <Cabecalho
            id="templates-titulo"
            titulo="Modelos de projeto"
            subtitulo="Os modelos são salvos e usados dentro da proposta, na etapa Custos do projeto (Salvar como modelo / Usar modelo). Aqui você duplica, arquiva ou reativa."
            semBorda={templatesFiltrados.length === 0}
            extra={
              <>
                {templatesFiltrados.length === 0 && (
                  <p className="text-xs text-muted-foreground/80">Nenhum modelo encontrado.</p>
                )}
              </>
            }
          />
          {templatesFiltrados.length > 0 && (
            <div tabIndex={0} aria-label="Modelos de projeto" className="overflow-x-auto">
              <Table densidade="compacta" className="min-w-[60rem] table-fixed">
                <colgroup>
                  <col className="w-[18%]" />
                  <col />
                  <col className="w-[6.5rem]" />
                  <col className="w-[3.5rem]" />
                  <col className="w-[22%]" />
                  <col className="w-[6.5rem]" />
                  <col className="w-[6.5rem]" />
                  <col className="w-[9rem]" />
                </colgroup>
                <TableHeader className={cabecalhoTabela}>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead className="text-right">Itens</TableHead>
                    <TableHead>Parâmetros</TableHead>
                    <TableHead>Criado em</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templatesFiltrados.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="truncate font-medium" title={nomeVisivel(template.nome)}>{nomeVisivel(template.nome)}</TableCell>
                      <TableCell className="truncate text-muted-foreground" title={template.descricao ?? undefined}>{template.descricao ?? "—"}</TableCell>
                      <TableCell><Origem origem={template.origem} /></TableCell>
                      <TableCell className="text-right tabular-nums">{contarItens(template.itens)}</TableCell>
                      <TableCell className="truncate text-xs text-muted-foreground" title={resumoParametros(template.parametros)}>{resumoParametros(template.parametros)}</TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">{formatDate(template.criado_em)}</TableCell>
                      <TableCell>{isArquivado(template) ? <Badge tom="zinc">Arquivado</Badge> : <Badge tom="brand">Ativo</Badge>}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <FormAcao action={duplicarTemplateProjeto}>
                            <input type="hidden" name="template_id" value={template.id} />
                            <SubmitButton variant="ghost" size="icon" className={CLASSE_BOTAO_ICONE} pendingLabel="…">
                              <IconeAcao icone={Copy} rotulo="Duplicar modelo" />
                            </SubmitButton>
                          </FormAcao>
                          {!isArquivado(template) && (
                            <ConfirmActionButton
                              action={excluirTemplate}
                              fields={{ template_id: template.id }}
                              trigger={<IconeAcao icone={Archive} rotulo="Arquivar modelo" />}
                              titulo="Arquivar modelo"
                              mensagem={`Arquivar o modelo ${nomeVisivel(template.nome)}? Ele deixa de ser oferecido como ativo, mas o registro permanece no histórico.`}
                              confirmLabel="Arquivar"
                              triggerClassName={CLASSE_BOTAO_ICONE_PERIGO}
                            />
                          )}
                          {isArquivado(template) && (
                            <FormAcao action={reativarTemplate} aria-label={`Reativar o modelo ${nomeVisivel(template.nome)}`}>
                              <input type="hidden" name="template_id" value={template.id} />
                              <SubmitButton variant="ghost" size="icon" className={CLASSE_BOTAO_ICONE} pendingLabel="…">
                                <IconeAcao icone={ArchiveRestore} rotulo="Reativar modelo" />
                              </SubmitButton>
                            </FormAcao>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <FaixaResumo
            id="parametros"
            titulo="Percentuais médios dos modelos"
            ajuda={
              <HelpTip title="Percentuais médios dos modelos" className="h-6 w-6">
                <p>A <b>média</b> dos percentuais guardados nos modelos ativos. Modelo sem o percentual fica fora da conta.</p>
              </HelpTip>
            }
            itens={parametrosPadrao.map((item) => [item.label, item.valor])}
          />
          <FaixaResumo
            id="importados"
            titulo="Importados do app antigo"
            ajuda={
              <HelpTip title="Importados do app antigo" className="h-6 w-6">
                <p>Itens trazidos do sistema anterior de orçamento, por rubrica. A origem fica registrada para <b>auditoria</b>; no dia a dia, use o <b>catálogo institucional</b>.</p>
              </HelpTip>
            }
            itens={rubricas.map((rubrica) => [
              rubrica,
              catalogo
                .filter((item) => item.origem === "orcamento_projetos_antigo" && item.rubrica === rubrica)
                .length.toLocaleString("pt-BR"),
            ])}
          />
        </div>

        <section id="catalogo" aria-labelledby="catalogo-titulo" className="mt-4 scroll-mt-8 rounded-lg border border-border bg-card shadow-sm">
          <Cabecalho
            id="catalogo-titulo"
            titulo="Catálogo institucional de custos"
            subtitulo="Valores de referência dos orçamentos de projeto. Cada item (rubrica + descrição + unidade) tem um valor só: a conclusão de cada revisão de custos atualiza o catálogo e aqui também se cria e edita. Nada é apagado: o valor antigo fica no histórico e o item fora de uso é arquivado."
            semBorda
            extra={
              <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
                {valoresVelhos > 0 && (
                  <Link
                    href={hrefModelos({ ...filtros, velho: "1", historico: undefined })}
                    className="text-xs font-medium text-warning-strong hover:underline"
                  >
                    {valoresVelhos} {valoresVelhos === 1 ? "valor" : "valores"} com mais de {MESES_VALOR_VELHO} meses
                  </Link>
                )}
                <DownloadButton href="/orcamento/modelos/planilha" fileName="catalogo-custos-projeto.xlsx" size="sm">
                  Exportar
                </DownloadButton>
                {podeEditarCatalogo && <ImportarPlanilhaDialog action={importarPlanilhaCatalogo} />}
                {podeEditarCatalogo && (
                  <ItemCatalogoDialog
                    rubricaPadrao={filtros.rubrica ?? "MC"}
                    podeVerPessoal={podeVerPessoal}
                    action={salvarItemCatalogo}
                  />
                )}
              </div>
            }
          />
          {itemHistorico && (
            <div className="border-t border-border bg-muted/30 px-3 py-2" aria-labelledby="historico-titulo">
              <div className="flex items-center justify-between gap-2">
                <h3 id="historico-titulo" className="text-sm font-semibold">
                  Histórico de valores · {itemHistorico.id} — {itemHistorico.descricao} ({itemHistorico.unidade ?? "un"})
                </h3>
                <Link href={hrefHistorico(filtros, undefined)} scroll={false} className={CLASSE_BOTAO_ICONE}>
                  <IconeAcao icone={X} rotulo="Fechar o histórico" />
                </Link>
              </div>
              {historico.length === 0 ? (
                <p className="py-1 text-xs text-muted-foreground">Sem registros de valor.</p>
              ) : (
                <Table densidade="compacta" rente className="mt-1 text-xs">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Quando</TableHead>
                      <TableHead>O que</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead className="text-right">Antes</TableHead>
                      <TableHead>Origem</TableHead>
                      <TableHead>Quem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historico.map((linha, indice) => (
                      <TableRow key={`${linha.registrado_em}-${indice}`}>
                        <TableCell className="whitespace-nowrap tabular-nums">{formatDateTime(linha.registrado_em)}</TableCell>
                        <TableCell>
                          {ROTULO_EVENTO_CATALOGO[linha.evento] ?? linha.evento}
                          {!linha.aplicado && <span className="ml-1 text-warning-strong">(aguardando)</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {linha.preco_unitario == null ? VALOR_MASCARADO : brl(Number(linha.preco_unitario))}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                          {linha.preco_anterior == null ? "—" : brl(Number(linha.preco_anterior))}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {linha.demanda_titulo ? `Proposta “${linha.demanda_titulo}”` : linha.observacao ?? "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{linha.usuario ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          )}
          {pendencias.length > 0 && <PendenciasPessoal pendencias={pendencias} />}
          {/* Subabas por rubrica (como a visão interna da proposta): só as que têm itens. */}
          <nav aria-label="Rubricas do catálogo" className="flex gap-1 overflow-x-auto border-b border-border px-1.5 [scrollbar-width:none]">
            <AbaRubrica href={hrefRubrica(filtros, undefined)} ativa={!filtros.rubrica} rotulo="Todas" total={catalogoSemRubrica.length} />
            {abasRubrica.map((aba) => (
              <AbaRubrica
                key={aba.id}
                href={hrefRubrica(filtros, aba.id)}
                ativa={filtros.rubrica === aba.id}
                rotulo={aba.rotulo}
                total={aba.total}
              />
            ))}
          </nav>
          <div tabIndex={0} aria-label="Itens do catálogo institucional" className="overflow-x-auto">
            <Table densidade="compacta" className="table-fixed md:min-w-[66rem]">
              <colgroup className="max-md:hidden">
                <col className="w-[5.5rem]" />
                {mostrarRubrica && <col className="w-[4.25rem]" />}
                <col className="w-[12%]" />
                <col />
                <col className="w-[5.5rem]" />
                <col className="w-[7.5rem]" />
                <col className="w-[6rem]" />
                <col className="w-[7.5rem]" />
                <col className="w-[10.5rem]" />
              </colgroup>
              {/* no celular cada item vira um cartão: descrição e custo em cima, ações na linha de baixo */}
              <TableHeader className={cn(cabecalhoTabela, soNoComputador)}>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Código</TableHead>
                  {mostrarRubrica && <TableHead>Rubrica</TableHead>}
                  <TableHead>Grupo</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Unidade</TableHead>
                  <TableHead className="text-right">Custo padrão</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Atualizado</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-md:block">
                {catalogoFiltrado.map((item) => (
                  <TableRow
                    key={item.id}
                    className={cn("max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto]", item.id === itemHistorico?.id && "bg-muted/40")}
                  >
                    <TableCell className={cn("truncate font-medium", soNoComputador)} title={item.id}>{item.id}</TableCell>
                    {mostrarRubrica && <TableCell className={soNoComputador}><Badge>{item.rubrica}</Badge></TableCell>}
                    <TableCell className={cn("truncate text-muted-foreground", soNoComputador)} title={item.categoria ?? undefined}>{item.categoria ?? "—"}</TableCell>
                    <TableCell className="max-md:break-words max-md:whitespace-normal md:truncate" title={item.descricao}>
                      {item.descricao}
                      <span className="block text-xs text-muted-foreground md:hidden">
                        {[item.id, item.categoria].filter(Boolean).join(" · ")}
                      </span>
                      {item.substituido_por && (
                        <span className="block text-[11px] text-muted-foreground">Unificado em {item.substituido_por}</span>
                      )}
                      {vinculos.get(item.id) && (
                        <span
                          className="block truncate text-[11px] text-brand-700 dark:text-brand-300"
                          title={descreverVinculo(vinculos.get(item.id)!)}
                        >
                          {seloCadastro(vinculos.get(item.id))}: {descreverVinculo(vinculos.get(item.id)!)}
                          {avisoSemCusto(vinculos.get(item.id)) && (
                            <span className="block text-warning-strong">{avisoSemCusto(vinculos.get(item.id))}</span>
                          )}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={cn("truncate text-muted-foreground", soNoComputador)} title={item.unidade ?? "un"}>{item.unidade ?? "un"}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {precoCatalogoMascarado(item) ? (
                        <span title={NOTA_VALOR_MASCARADO}>
                          {VALOR_MASCARADO}
                          <span className="sr-only"> — {NOTA_VALOR_MASCARADO}</span>
                        </span>
                      ) : (
                        brl(Number(item.preco_unitario ?? 0))
                      )}
                      <span className="block truncate text-xs text-muted-foreground md:hidden">por {item.unidade ?? "un"}</span>
                    </TableCell>
                    <TableCell className={soNoComputador}><Origem origem={item.origem} /></TableCell>
                    <TableCell
                      className={cn("whitespace-nowrap tabular-nums text-muted-foreground", soNoComputador)}
                      title={`Valor de ${formatDate(dataDoValor(item))} — ${origemDoValor(item)}`}
                    >
                      {formatDate(dataDoValor(item))}
                      {item.ativo && valorDesatualizado(dataDoValor(item)) && (
                        <span className="ml-1 rounded-full bg-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-warning-strong">
                          +{MESES_VALOR_VELHO} meses
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right max-md:col-span-2 max-md:pt-0">
                      <div className="flex items-center justify-end gap-0.5">
                        {podeEditarCatalogo && !item.substituido_por && (
                          <ItemCatalogoDialog
                            item={{
                              id: item.id,
                              rubrica: item.rubrica,
                              descricao: item.descricao,
                              unidade: item.unidade,
                              categoria: item.categoria,
                              preco_unitario: item.preco_unitario,
                              preco_mascarado: precoCatalogoMascarado(item),
                            }}
                            podeVerPessoal={podeVerPessoal}
                            cadastro={nomeCadastro(vinculos.get(item.id))}
                            action={salvarItemCatalogo}
                          />
                        )}
                        {podeEditarCatalogo && !item.substituido_por && podeLigar(item) && (
                          <VincularCadastroDialog
                            item={item}
                            tipo={cadastroDaRubrica(item.rubrica)!}
                            vinculo={vinculos.get(item.id) ?? null}
                            opcoes={item.rubrica === "PE" ? opcoesTecnico : opcoesInsumo}
                            action={vincularItemCatalogo}
                          />
                        )}
                        <Link href={hrefHistorico(filtros, item.id)} scroll={false} className={CLASSE_BOTAO_ICONE}>
                          <IconeAcao icone={History} rotulo={`Histórico de valores de ${item.descricao}`} />
                        </Link>
                        {podeEditarCatalogo && item.ativo && !item.substituido_por && opcoesUnificar(item).length > 0 && (
                          <UnificarItemDialog item={item} opcoes={opcoesUnificar(item)} action={unificarItensCatalogo} />
                        )}
                        {podeEditarCatalogo && !item.substituido_por && (item.ativo ? (
                          <ConfirmActionButton
                            action={definirAtivoItemCatalogo}
                            fields={{ catalogo_item_id: item.id, ativo: "0" }}
                            trigger={<IconeAcao icone={Archive} rotulo={`Arquivar ${item.descricao}`} />}
                            titulo="Arquivar item do catálogo"
                            mensagem={`Arquivar ${item.descricao}? O item deixa de ser sugerido para novos orçamentos, sem apagar histórico.`}
                            confirmLabel="Arquivar"
                            triggerClassName={CLASSE_BOTAO_ICONE_PERIGO}
                          />
                        ) : (
                          <ConfirmActionButton
                            action={definirAtivoItemCatalogo}
                            fields={{ catalogo_item_id: item.id, ativo: "1" }}
                            trigger={<IconeAcao icone={ArchiveRestore} rotulo={`Reativar ${item.descricao}`} />}
                            titulo="Reativar item do catálogo"
                            mensagem={`Reativar ${item.descricao}? O item volta a ser sugerido nos orçamentos de projeto.`}
                            confirmLabel="Reativar"
                            destrutivo={false}
                            triggerClassName={CLASSE_BOTAO_ICONE}
                          />
                        ))}
                        {!item.ativo && !podeEditarCatalogo && <Badge tom="zinc">Arquivado</Badge>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {catalogoFiltrado.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={mostrarRubrica ? 9 : 8} className="text-muted-foreground/80">Nenhum item de catálogo encontrado.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </main>
    </div>
  );
}

/** Coluna que no celular vira a segunda linha da descrição (o histórico do item traz a origem e a data). */
const soNoComputador = "max-md:hidden";

const campoCls = "h-9 rounded-md border border-input bg-card px-3 text-sm";

const inputCls =
  "mt-1 w-full rounded-md border border-input bg-card px-2 py-2 text-sm";

const cabecalhoTabela = "whitespace-nowrap bg-muted/60";

/** Endereço da página com os filtros dados (vazios ficam de fora). */
function hrefModelos(filtros: SearchParams) {
  const params = new URLSearchParams(
    Object.entries(filtros).filter((entrada): entrada is [string, string] => Boolean(entrada[1])),
  );
  const consulta = params.toString();
  return consulta ? `/orcamento/modelos?${consulta}` : "/orcamento/modelos";
}

/** Mesmo endereço, com a rubrica trocada e os demais filtros preservados (fecha o histórico). */
function hrefRubrica(filtros: SearchParams, rubrica: string | undefined) {
  return hrefModelos({ ...filtros, rubrica, historico: undefined });
}

/** Abre (ou fecha, com `undefined`) o painel de histórico de um item, preservando os filtros. */
function hrefHistorico(filtros: SearchParams, id: string | undefined) {
  return `${hrefModelos({ ...filtros, historico: id })}#catalogo`;
}

/** "cx · embalagem R$ 90,00 · unidade R$ 0,90" ou "sem custo no cadastro" (custo do insumo é aberto). */
function detalheInsumo(insumo: {
  unidade: string | null;
  custo_total_embalagem: number | null;
  custo_unitario: number | null;
}) {
  const embalagem = Number(insumo.custo_total_embalagem ?? 0);
  const unidade = Number(insumo.custo_unitario ?? 0);
  const partes = [insumo.unidade ?? "un"];
  if (embalagem > 0) partes.push(`embalagem ${brl(embalagem)}`);
  if (unidade > 0) partes.push(`unidade ${brl(unidade)}`);
  if (embalagem <= 0 && unidade <= 0) partes.push("sem custo no cadastro");
  return partes.join(" · ");
}

/** Data do valor atual: a da última atualização (0137) ou a da carga. */
function dataDoValor(item: CatalogoItem) {
  return item.valor_atualizado_em ?? item.valid_from;
}

function filtrarTemplates(templates: TemplateProjeto[], filtros: SearchParams) {
  return templates.filter((template) => {
    return (
      contemBuscaEm([template.nome, template.descricao], filtros.busca) &&
      (!filtros.origem || template.origem === filtros.origem) &&
      (!filtros.status ||
        (filtros.status === "arquivado" ? isArquivado(template) : filtros.status === "ativo" ? !isArquivado(template) : true))
    );
  });
}

function filtrarCatalogo(catalogo: CatalogoItem[], filtros: SearchParams) {
  return catalogo.filter((item) => {
    return (
      contemBuscaEm([item.id, item.descricao, item.categoria], filtros.busca) &&
      (!filtros.rubrica || item.rubrica === filtros.rubrica) &&
      (!filtros.origem || item.origem === filtros.origem) &&
      (!filtros.status ||
        (filtros.status === "ativo" ? item.ativo : filtros.status === "inativo" || filtros.status === "arquivado" ? !item.ativo : true)) &&
      (!filtros.velho || (item.ativo && valorDesatualizado(dataDoValor(item))))
    );
  });
}

function isArquivado(template: TemplateProjeto) {
  return template.nome.startsWith("[ARQUIVADO]") || Boolean(template.descricao?.includes("Arquivado em "));
}

function nomeVisivel(nome: string) {
  return nome.replace(/^\[ARQUIVADO\]\s*/i, "");
}

function contarItens(itens: Json) {
  return Array.isArray(itens) ? itens.length : 0;
}

function resumoParametros(parametros: Json) {
  if (!parametros || typeof parametros !== "object" || Array.isArray(parametros)) return "sem parâmetros";
  const record = parametros as Record<string, unknown>;
  const pares = [
    ["meses", record.project_months],
    ["impostos", record.impostos_legacy],
    ["incubação", record.incubacao],
    ["reserva", record.reserva],
    ["invest.", record.investimentos],
    ["lucro", record.lucro],
  ].filter(([, value]) => value !== undefined && value !== null);
  return pares.length ? pares.map(([label, value]) => `${label}: ${String(value)}`).join(" · ") : "sem parâmetros";
}

function resumirParametrosPadrao(templates: TemplateProjeto[]) {
  const ativos = templates.filter((template) => !isArquivado(template));
  const media = (key: string) => {
    const valores = ativos
      .map((template) => jsonRecord(template.parametros))
      .map((parametros) => parametros?.[key])
      .filter((valor) => valor !== undefined && valor !== null && valor !== "")
      .map(Number);
    if (!valores.length) return "—";
    return (valores.reduce((total, valor) => total + valor, 0) / valores.length).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  };
  return [
    { label: "Meses", valor: media("project_months") },
    { label: "Impostos", valor: percentual(media("impostos_legacy")) },
    { label: "Incubação", valor: percentual(media("incubacao")) },
    { label: "Reserva", valor: percentual(media("reserva")) },
    { label: "Investimentos", valor: percentual(media("investimentos")) },
    { label: "Lucro", valor: percentual(media("lucro")) },
  ];
}

/** Sem modelos ativos a média é "—": o símbolo de % só acompanha número. */
function percentual(valor: string) {
  return valor === "—" ? valor : `${valor}%`;
}

function jsonRecord(value: Json): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function Numero({ valor }: { valor: number }) {
  return <b className="font-semibold tabular-nums text-foreground">{valor.toLocaleString("pt-BR")}</b>;
}

/** Cabeçalho de bloco em uma linha: título, explicação curta e extras ao lado. */
function Cabecalho({
  id,
  titulo,
  subtitulo,
  extra,
  semBorda = false,
}: {
  id: string;
  titulo: string;
  subtitulo?: string;
  extra?: ReactNode;
  semBorda?: boolean;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2 ${semBorda ? "" : "border-b border-border"}`}>
      <div className="flex items-center gap-0.5">
        <h2 id={id} className="text-sm font-semibold">{titulo}</h2>
        {subtitulo && <HelpTip title={titulo}><p>{subtitulo}</p></HelpTip>}
      </div>
      {extra}
    </div>
  );
}

/** Bloco-resumo numa faixa: título à esquerda e os valores em linha. */
function FaixaResumo({
  id,
  titulo,
  ajuda,
  itens,
}: {
  id: string;
  titulo: string;
  ajuda: ReactNode;
  itens: Array<[string, string]>;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="flex scroll-mt-8 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-card px-3 py-2 shadow-sm"
    >
      <div className="flex items-center gap-0.5">
        <h2 id={`${id}-titulo`} className="text-sm font-semibold">{titulo}</h2>
        {ajuda}
      </div>
      <dl className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
        {itens.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex items-baseline gap-1">
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="font-semibold tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AbaRubrica({ href, ativa, rotulo, total }: { href: string; ativa: boolean; rotulo: string; total: number }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={ativa ? "page" : undefined}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-1.5 text-sm transition-colors ${
        ativa
          ? "border-brand-600 font-medium text-brand-800 dark:border-brand-400 dark:text-brand-200"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {rotulo}
      <span className="text-xs tabular-nums text-muted-foreground">{total.toLocaleString("pt-BR")}</span>
    </Link>
  );
}

function CampoFiltro({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  );
}

function Origem({ origem }: { origem: string | null }) {
  if (origem === "orcamento_projetos_antigo") return <Badge tom="amber">Importada</Badge>;
  if (origem === "revisao_custos") return <Badge tom="brand">Orçamento</Badge>;
  if (origem === "cadastro_catalogo") return <Badge tom="brand">Cadastro</Badge>;
  return <Badge tom="brand">Kontrol</Badge>;
}

function Badge({ children, tom = "zinc" }: { children: React.ReactNode; tom?: "brand" | "amber" | "zinc" }) {
  const cls =
    tom === "brand"
      ? "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300"
      : tom === "amber"
        ? "bg-warning-soft text-warning-strong"
        : "bg-muted text-muted-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

/**
 * Valores de pessoal que chegaram na conclusão de revisões feitas por quem não tinha a permissão
 * de pessoal (0137/0139). Aplicar grava no catálogo (com histórico); descartar mantém o catálogo.
 */
function PendenciasPessoal({ pendencias }: { pendencias: PendenciaPessoal[] }) {
  return (
    <div className="border-t border-border bg-warning-soft/40 px-3 py-2" aria-labelledby="pendencias-titulo">
      <div className="flex items-center gap-1">
        <h3 id="pendencias-titulo" className="text-sm font-semibold">
          Valores de pessoal aguardando decisão ({pendencias.length})
        </h3>
        <HelpTip title="Valores de pessoal aguardando decisão">
          <p>
            Foram informados em revisões concluídas por quem não tem a permissão de pessoal. <b>Aplicar</b> atualiza o
            catálogo; <b>descartar</b> mantém o valor atual.
          </p>
          <p>O orçamento de origem não muda em nenhum caso.</p>
        </HelpTip>
      </div>
      <Table densidade="compacta" rente className="mt-1 text-xs">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Item</TableHead>
            <TableHead className="text-right">Informado</TableHead>
            <TableHead className="text-right">Catálogo hoje</TableHead>
            <TableHead>Proposta</TableHead>
            <TableHead>Quem / quando</TableHead>
            <TableHead className="text-right">Decisão</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pendencias.map((p) => (
            <TableRow key={p.pendencia_id}>
              <TableCell>
                {p.descricao} ({p.unidade ?? "un"})
                <span className="ml-1 text-muted-foreground">{p.catalogo_item_id ?? "item novo"}</span>
              </TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {p.preco_unitario == null ? "—" : brl(Number(p.preco_unitario))}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                {p.preco_atual == null ? "—" : brl(Number(p.preco_atual))}
              </TableCell>
              <TableCell className="text-muted-foreground">{p.demanda_titulo ?? "—"}</TableCell>
              <TableCell className="text-muted-foreground">
                {p.usuario ?? "—"} · {formatDateTime(p.registrado_em)}
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-0.5">
                  <FormAcao action={resolverPendenciaCatalogo} aria-label={`Aplicar valor de ${p.descricao}`}>
                    <input type="hidden" name="pendencia_id" value={p.pendencia_id} />
                    <input type="hidden" name="aplicar" value="1" />
                    <button type="submit" className={CLASSE_BOTAO_ICONE}>
                      <IconeAcao icone={Check} rotulo={`Aplicar ao catálogo o valor de ${p.descricao}`} />
                    </button>
                  </FormAcao>
                  <FormAcao action={resolverPendenciaCatalogo} aria-label={`Descartar valor de ${p.descricao}`}>
                    <input type="hidden" name="pendencia_id" value={p.pendencia_id} />
                    <input type="hidden" name="aplicar" value="0" />
                    <button type="submit" className={CLASSE_BOTAO_ICONE_PERIGO}>
                      <IconeAcao icone={X} rotulo={`Descartar o valor de ${p.descricao}`} />
                    </button>
                  </FormAcao>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
