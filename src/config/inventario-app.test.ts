import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { APP_MODULES, getCommandGroups, getSidebarGroups, moduleIsActive, type AppModuleId } from "./modules";

/**
 * Inventário do app (documento "Organização do app, análise refeita", seção 2,
 * aprovado por Antonio em 11/11/2026). A regra dele: nenhuma tela, quadro,
 * ação ou campo sai do app sem estar listado e sem o sim dele. Este teste
 * confere, linha por linha, que cada item do inventário continua alcançável:
 * por um item da barra do módulo, pela busca (Ctrl K) ou dentro de uma tela.
 *
 * Para tirar ou esconder um item, primeiro é preciso o sim de Antonio; depois,
 * a linha sai daqui no mesmo PR, com a justificativa.
 */

const SRC = path.resolve(__dirname, "..");
const APP_DIR = path.join(SRC, "app");

/** Com quebra de linha sempre igual: no Windows o arquivo pode vir com CRLF. */
const lerCodigo = (arquivo: string) => readFileSync(arquivo, "utf8").replaceAll("\r\n", "\n");

type Onde =
  | { tipo: "barra"; modulo: AppModuleId; href: string; rotulo: string }
  | { tipo: "busca"; href: string }
  | { tipo: "tela"; arquivo: string; contem: string };

type ItemDoInventario = { area: string; item: string; onde: Onde[] };

const barra = (modulo: AppModuleId, href: string, rotulo: string): Onde => ({ tipo: "barra", modulo, href, rotulo });
const busca = (href: string): Onde => ({ tipo: "busca", href });
const tela = (arquivo: string, contem: string): Onde => ({ tipo: "tela", arquivo, contem });

const INVENTARIO: ItemDoInventario[] = [
  // ── Início ──
  { area: "Início", item: "Aguardando você", onde: [barra("inicio", "/", "Início"), tela("app/page.tsx", "<AguardandoVoce")] },
  // os três números do estoque saem da mesma regra do topo da Situação do estoque (numerosDoEstoque)
  { area: "Início", item: "Número Sem estoque", onde: [tela("app/page.tsx", "numerosDoEstoque(sinaisEstoque)"), tela("app/page.tsx", '"sem_disponivel", "vencido_vencendo", "reposicao"'), tela("lib/estoque/controle-estoque.ts", '"Sem estoque",')] },
  { area: "Início", item: "Número Vencidos ou vencendo", onde: [tela("app/page.tsx", '"sem_disponivel", "vencido_vencendo", "reposicao"'), tela("lib/estoque/controle-estoque.ts", '"Vencidos ou vencendo",')] },
  { area: "Início", item: "Número Repor", onde: [tela("app/page.tsx", '"sem_disponivel", "vencido_vencendo", "reposicao"'), tela("lib/estoque/controle-estoque.ts", '"Repor",')] },
  { area: "Início", item: "Número Compras abertas", onde: [tela("app/page.tsx", 'label: "Compras abertas"')] },
  { area: "Início", item: "Número Propostas com o cliente", onde: [tela("app/page.tsx", 'label: "Propostas com o cliente"')] },
  { area: "Início", item: "Precisa de atenção hoje", onde: [tela("app/page.tsx", "Precisa de atenção hoje"), tela("app/page.tsx", "<TabelaAtencaoHoje")] },
  // as quatro listas da 1.8.1 viraram as quatro origens da tabela (etapa 4 da organização de 11/11)
  { area: "Início", item: "Tabela: prioridade de compra (origem Estoque)", onde: [tela("app/page.tsx", "linhasDoEstoque(situacaoEstoque.linhas)"), tela("app/page.tsx", "linhasDeSugestao(comprarAgora)")] },
  { area: "Início", item: "Tabela: validade e uso (origem Validade)", onde: [tela("lib/inicio/atencao-hoje.ts", '"vencidos", "vencendo", "fora-de-ordem", "varios-abertos"')] },
  { area: "Início", item: "Tabela: compras em andamento (origem Compras)", onde: [tela("app/page.tsx", "linhasDeCompras(")] },
  { area: "Início", item: "Tabela: propostas perto de vencer (origem Propostas)", onde: [tela("app/page.tsx", "linhasDePropostas(")] },
  { area: "Início", item: "Tabela: avisos não lidos (origem Aviso)", onde: [tela("app/page.tsx", "linhasDeAvisos("), tela("app/page.tsx", '{ rotulo: "Notificações", href: "/notificacoes" }')] },
  { area: "Início", item: "Tabela: colunas Origem, Item, Situação, Prazo e Ação", onde: [tela("components/dashboard/TabelaAtencaoHoje.tsx", "Origem\n"), tela("components/dashboard/TabelaAtencaoHoje.tsx", "Prazo\n"), tela("components/dashboard/TabelaAtencaoHoje.tsx", "Ação\n")] },
  { area: "Início", item: "Tabela: Ver todos", onde: [tela("components/dashboard/TabelaAtencaoHoje.tsx", "Ver todos (")] },
  { area: "Início", item: "Indicadores, antes Dashboard executivo (gastos por mês e funil)", onde: [tela("app/page.tsx", "<ExecutiveCharts")] },
  { area: "Início", item: "Notificações", onde: [busca("/notificacoes"), tela("components/layout/SinoAvisos.tsx", 'href="/notificacoes"')] },
  // ── Barra do topo ──
  { area: "Barra", item: "Busca (Ctrl K)", onde: [tela("components/layout/BarraSuperior.tsx", "abrirPaletaComandos")] },
  { area: "Barra", item: "Ajuda desta tela", onde: [tela("components/layout/BarraSuperior.tsx", "abrirAjudaContextual")] },
  { area: "Barra", item: "Sino de avisos", onde: [tela("components/layout/BarraSuperior.tsx", "<SinoAvisos")] },
  // ── Projetos ──
  { area: "Projetos", item: "Lista de projetos", onde: [barra("projetos", "/projetos", "Projetos")] },
  { area: "Projetos", item: "Ficha do projeto", onde: [tela("app/projetos/[id]/page.tsx", "export default")] },
  { area: "Projetos", item: "Planejamento", onde: [barra("projetos", "/planejamento", "Planejamento")] },
  {
    area: "Projetos",
    item: "Disputas de reserva",
    onde: [busca("/planejamento/disputas"), tela("components/planejamento/PlanejamentoSubnav.tsx", 'href: "/planejamento/disputas"')],
  },
  // ── Compras: do pedido ao recebimento ──
  { area: "Compras", item: "Visão geral", onde: [barra("compras", "/suprimentos", "Visão geral")] },
  { area: "Compras", item: "Visão geral: quadro Aguardando você", onde: [tela("app/suprimentos/page.tsx", "<AguardandoVoce")] },
  { area: "Compras", item: "Visão geral: andamento dos pedidos nas 6 etapas", onde: [tela("app/suprimentos/page.tsx", "<AndamentoPedidos")] },
  { area: "Compras", item: "Pedidos", onde: [barra("compras", "/pedido", "Pedidos")] },
  { area: "Compras", item: "Pedidos: quadro Aguardando você", onde: [tela("app/pedido/page.tsx", "<AguardandoVoce\n")] },
  { area: "Compras", item: "Novo pedido", onde: [tela("app/suprimentos/page.tsx", 'href="/pedido?novo=1"')] },
  // relatório de ajustes de Compras (Antonio, 17/11/2026 13:51 UTC): itens no formulário e envio direto (ajuste 4)
  { area: "Compras", item: "Novo pedido: itens no próprio formulário (Adicionar item, Editar, Remover)", onde: [tela("components/pedido/NovoPedidoDialog.tsx", "<NovoPedidoItensLista"), tela("components/pedido/NovoPedidoDialog.tsx", "Adicionar item"), tela("components/pedido/NovoPedidoItensLista.tsx", "aoRemover")] },
  { area: "Compras", item: "Novo pedido: Enviar para aprovação e Guardar rascunho", onde: [tela("components/pedido/NovoPedidoDialog.tsx", 'value="enviar"'), tela("components/pedido/NovoPedidoDialog.tsx", 'value="rascunho"')] },
  { area: "Compras", item: "Novo pedido: fechar com algo preenchido pede confirmação", onde: [tela("components/pedido/NovoPedidoDialog.tsx", 'data-testid="novo-pedido-descartar"')] },
  // ajuste 2: a urgência saiu das mãos de quem pede e ficou com quem tem a permissão (0183)
  { area: "Compras", item: "Pedido: Definir urgência (permissão Definir urgência do pedido)", onde: [tela("components/pedido/detalhe/PedidoCabecalho.tsx", "<PedidoUrgenciaDefinir"), tela("components/pedido/PedidoUrgenciaDefinir.tsx", "action={definirUrgenciaPedido}")] },
  { area: "Compras", item: "Compras com fornecedor", onde: [barra("compras", "/compras", "Compras com fornecedor")] },
  // "Nova compra" (compra sem pedido) e o campo "Projeto ou campanha" dela saíram com o sim de Antonio em
  // 11/11/2026 17:26 UTC: toda compra nasce de um pedido aprovado. As compras avulsas já feitas continuam na lista.
  { area: "Compras", item: "Novo pedido a partir de Compras com fornecedor", onde: [tela("app/compras/page.tsx", 'href="/pedido?novo=1"')] },
  // compra única na tela (proposta 2 do item 10 da auditoria de 16/11, aprovada em 17/11/2026):
  // o que saiu da tela da compra nascida de pedido tem de continuar alcançável no pedido
  { area: "Compras", item: "Pedido: quadro Compra (fornecedor, situação, previsão e chegada)", onde: [tela("app/pedido/[id]/page.tsx", "<PedidoCompraPainel"), tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "Previsão de entrega")] },
  { area: "Compras", item: "Pedido: definir o fornecedor da compra", onde: [tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "action={definirFornecedorCompra}")] },
  { area: "Compras", item: "Pedido: aprovar a compra que ficou solicitada", onde: [tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "<AprovarCompra"), tela("components/compras/PedidoAcoes.tsx", "action={aprovarPedido} label=\"Aprovar compra\"")] },
  { area: "Compras", item: "Pedido: Instituição enviou ao fornecedor", onde: [tela("components/pedido/detalhe/PedidoCompraPainel.tsx", '"Instituição enviou ao fornecedor"'), tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "<MarcarCompraEnviada")] },
  { area: "Compras", item: "Pedido: Encerrar com pendência", onde: [tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "<EncerrarComPendencia")] },
  { area: "Compras", item: "Pedido: Imprimir / PDF da compra", onde: [tela("components/pedido/detalhe/PedidoCompraPainel.tsx", "/imprimir`")] },
  { area: "Compras", item: "Pedido: Registrar compra feita (direto com o fornecedor ou pela instituição), só do financeiro", onde: [tela("components/pedido/PedidoInternoAcoes.tsx", 'label="Registrar compra feita"'), tela("lib/pedido/compra-feita.ts", "Pela fundação")] },
  // a compra sem pedido (pendência de outra compra) segue na própria tela, com os botões dela
  { area: "Compras", item: "Compra sem pedido: Aprovar, Marcar enviado e Encerrar com pendência", onde: [tela("components/compras/PedidoAcoes.tsx", 'label="Aprovar"'), tela("components/compras/PedidoAcoes.tsx", 'label="Marcar enviado"'), tela("components/compras/PedidoAcoes.tsx", "<EncerrarComPendencia pedidoId={pedidoId} />"), tela("app/compras/[id]/page.tsx", "<PedidoAcoes")] },
  { area: "Compras", item: "Compra sem pedido: Definir fornecedor", onde: [tela("app/compras/[id]/page.tsx", "action={definirFornecedorCompra}")] },
  { area: "Compras", item: "Cancelar compra (na tela da compra, com ou sem pedido)", onde: [tela("components/compras/PedidoAcoes.tsx", "<BotaoCancelarCompra pedidoId={pedidoId} />"), tela("components/compras/PedidoAcoes.tsx", 'label="Cancelar compra"')] },
  { area: "Compras", item: "Compra: Imprimir / PDF e Registrar chegada na tela da compra", onde: [tela("app/compras/[id]/page.tsx", "/imprimir`"), tela("app/compras/[id]/page.tsx", "<ScannerRecebimentoCompra")] },
  // apagar o histórico de compras, tudo ou um período (Antonio, 29/12/2026); só o administrador
  { area: "Compras", item: "Apagar histórico de compras (lixeira em Pedidos e em Compras com fornecedor)", onde: [tela("app/pedido/page.tsx", "<BotaoApagarHistorico />"), tela("app/compras/page.tsx", "<BotaoApagarHistorico />"), tela("app/compras/apagar-historico/page.tsx", "<ApagarHistorico")] },
  { area: "Compras", item: "Recebimento", onde: [barra("compras", "/recebimento", "Recebimento")] },
  { area: "Compras", item: "Prazos de compra", onde: [barra("compras", "/suprimentos/prazos", "Prazos de compra")] },
  // ── Estoque ──
  { area: "Estoque", item: "Saldo e lotes", onde: [barra("estoque", "/estoque", "Saldo e lotes")] },
  {
    area: "Estoque",
    item: "Saldo: coluna Validade mais próxima (era da visão geral de Suprimentos)",
    onde: [tela("components/suprimentos/EstoqueDisponivelTable.tsx", 'header: "Validade mais próxima"')],
  },
  { area: "Estoque", item: "Dar baixa no saldo e nos lotes", onde: [tela("components/estoque/EstoqueTables.tsx", "<DarBaixaDialog")] },
  { area: "Estoque", item: "Situação do estoque (painel de alertas)", onde: [barra("estoque", "/estoque/situacao", "Situação do estoque")] },
  { area: "Estoque", item: "Gerar pedidos de reposição", onde: [tela("app/estoque/situacao/page.tsx", "<GerarPedidoReposicaoButton")] },
  { area: "Estoque", item: "A caminho: compras ainda não recebidas", onde: [tela("app/estoque/situacao/page.tsx", "<ACaminhoInsumos")] },
  // o que era do Controle de Estoque e voltou para dentro da Situação (etapa 3 da organização de 11/11)
  { area: "Estoque", item: "Situação: visões por insumo, por lote e gráficos", onde: [tela("app/estoque/situacao/page.tsx", "<VisoesSituacao"), tela("lib/estoque/controle-estoque.ts", '{ id: "lote", rotulo: "Por lote" }')] },
  { area: "Estoque", item: "Situação: números Sem estoque, Repor, Vencidos ou vencendo e Compra atrasada", onde: [tela("app/estoque/situacao/page.tsx", "<IndicadoresEstoque"), tela("components/estoque/IndicadoresEstoque.tsx", "numerosDoEstoque(resumo)"), tela("lib/estoque/controle-estoque.ts", '"Compra atrasada",')] },
  { area: "Estoque", item: "Situação: saúde do estoque", onde: [tela("components/estoque/IndicadoresEstoque.tsx", 'label="Saúde do estoque"'), tela("components/estoque/ResumoGraficoEstoque.tsx", 'data-testid="taxa-de-saude"')] },
  { area: "Estoque", item: "Situação: quadros de alerta", onde: [tela("app/estoque/situacao/page.tsx", 'mostrar="quadros"')] },
  { area: "Estoque", item: "Situação: tratar por insumo, com os sinais de cada um", onde: [tela("app/estoque/situacao/page.tsx", "<ControlePorInsumo")] },
  { area: "Estoque", item: "Situação: filtro de avisos pendentes, tratados e sem aviso", onde: [tela("components/estoque/ControleEstoque.tsx", "FILTROS_AVISO.map")] },
  { area: "Estoque", item: "Situação: Tratar alerta (marca o aviso como lido)", onde: [tela("components/estoque/ControleEstoque.tsx", "executar(marcarNotificacaoLida)")] },
  { area: "Estoque", item: "Situação: Arquivar o aviso", onde: [tela("components/estoque/ControleEstoque.tsx", "executar(arquivarNotificacao)")] },
  { area: "Estoque", item: "Situação: Dar baixa em cada insumo", onde: [tela("components/estoque/ControleEstoque.tsx", "<DarBaixaDialog")] },
  { area: "Estoque", item: "Situação: Pedir reposição em cada insumo", onde: [tela("components/estoque/ControleEstoque.tsx", "<GerarPedidoInsumoButton")] },
  { area: "Estoque", item: "Situação: lotes pela validade, com as ações do lote", onde: [tela("app/estoque/situacao/page.tsx", "<ControlePorLote"), tela("components/estoque/ControleEstoque.tsx", "<LotesTable")] },
  { area: "Estoque", item: "Situação: gráficos de cobertura, categoria, valor e movimentos", onde: [tela("app/estoque/situacao/page.tsx", 'mostrar="graficos"')] },
  { area: "Estoque", item: "Situação: gráfico Insumos por situação e notas de controle", onde: [tela("app/estoque/situacao/page.tsx", "<ResumoGraficoEstoque"), tela("components/estoque/ResumoGraficoEstoque.tsx", "Notas de controle")] },
  { area: "Estoque", item: "Entrada e saída por leitura", onde: [barra("estoque", "/estoque/leitura", "Entrada e saída por leitura")] },
  {
    area: "Estoque",
    item: "Códigos não reconhecidos",
    onde: [busca("/scanner/triagem"), tela("app/estoque/leitura/page.tsx", 'href="/scanner/triagem"')],
  },
  { area: "Estoque", item: "Inventário", onde: [barra("estoque", "/estoque/inventario", "Inventário")] },
  { area: "Estoque", item: "Etiquetas", onde: [barra("estoque", "/etiquetas", "Etiquetas")] },
  { area: "Estoque", item: "Custo do estoque", onde: [barra("estoque", "/estoque/custos", "Custo do estoque")] },
  { area: "Estoque", item: "Equipamentos", onde: [barra("estoque", "/estoque/equipamentos", "Equipamentos")] },
  // Equipamentos é uma tela só, em Estoque, com três abas (decisão de Antonio, 11/11/2026 17:26 UTC)
  { area: "Estoque", item: "Equipamentos: aba Unidades", onde: [tela("components/estoque/AbasEquipamentos.tsx", 'href: "/estoque/equipamentos"')] },
  { area: "Estoque", item: "Equipamentos: cadastrar e editar um bem", onde: [tela("app/estoque/equipamentos/page.tsx", "<CadastrarBemBotao"), tela("components/estoque/ListaBens.tsx", "<EditarBemBotao")] },
  { area: "Estoque", item: "Equipamentos: modelo, importação e exportação dos bens", onde: [tela("app/estoque/equipamentos/page.tsx", "<BotoesPlanilhaBens")] },
  { area: "Estoque", item: "Equipamentos: filtros da base patrimonial", onde: [tela("app/estoque/equipamentos/page.tsx", "<FiltrosDosBens")] },
  { area: "Estoque", item: "Equipamentos: manutenção, plano e histórico de uma unidade", onde: [tela("app/estoque/equipamentos/page.tsx", "<OperacaoUnidade"), tela("components/estoque/OperacaoUnidade.tsx", "Registrar manutenção ou calibração")] },
  { area: "Projetos", item: "Bens em uso no projeto", onde: [tela("app/projetos/[id]/page.tsx", 'id="projeto-bens"')] },
  { area: "Estoque", item: "Equipamentos: aba Tipos e custo (cadastro de equipamentos)", onde: [tela("components/estoque/AbasEquipamentos.tsx", 'href: "/estoque/equipamentos/tipos"')] },
  { area: "Estoque", item: "Equipamentos: aba Previsão de compra", onde: [tela("components/estoque/AbasEquipamentos.tsx", 'href: "/estoque/equipamentos/previsao"')] },
  {
    area: "Estoque",
    item: "Ficha do insumo",
    onde: [tela("app/estoque/insumos/[id]/page.tsx", "export default"), tela("components/suprimentos/EstoqueDisponivelTable.tsx", "hrefFichaInsumo(")],
  },
  { area: "Estoque", item: "Página do lote", onde: [tela("app/estoque/lotes/[id]/page.tsx", "export default")] },
  // ── Análises e custeio ──
  { area: "Análises e custeio", item: "Análises", onde: [barra("operacao", "/analises", "Análises")] },
  { area: "Análises e custeio", item: "Insumos por análise", onde: [barra("operacao", "/insumos", "Insumos por análise")] },
  { area: "Análises e custeio", item: "Custeio", onde: [barra("operacao", "/custeio", "Custeio")] },
  { area: "Análises e custeio", item: "Parâmetros de custeio", onde: [busca("/parametros")] },
  // ── Orçamentos (ao cliente; depende do custo das análises) ──
  { area: "Orçamentos", item: "Orçamentos", onde: [barra("orcamentos", "/orcamento/demandas", "Orçamentos")] },
  { area: "Orçamentos", item: "Novo orçamento", onde: [busca("/orcamento/demandas/nova")] },
  { area: "Orçamentos", item: "Histórico de orçamentos", onde: [barra("orcamentos", "/orcamento/historico", "Histórico de orçamentos")] },
  { area: "Orçamentos", item: "Fundos e taxas", onde: [barra("orcamentos", "/orcamento/fundos", "Fundos e taxas")] },
  { area: "Orçamentos", item: "Configurações", onde: [barra("orcamentos", "/orcamento/configuracoes", "Configurações")] },
  { area: "Orçamentos", item: "Parâmetros econômicos", onde: [busca("/orcamento/parametros")] },
  { area: "Orçamentos", item: "Documento da proposta", onde: [busca("/orcamento/documento-proposta")] },
  { area: "Orçamentos", item: "Modelos e catálogo", onde: [busca("/orcamento/modelos")] },
  // decisão 5 de 11/11 (0179): ligar item do catálogo a Insumos ou Técnicos, e desfazer
  { area: "Orçamentos", item: "Catálogo: Ligar ao cadastro", onde: [tela("app/orcamento/modelos/page.tsx", "<VincularCadastroDialog"), tela("components/orcamento/catalogo/VincularCadastroDialog.tsx", "Desfazer vínculo")] },
  { area: "Orçamentos", item: "Custos do projeto: selo Do cadastro", onde: [tela("components/orcamento/projeto/AdicionarItemProjeto.tsx", "seloCadastro(escolhido.cadastro)")] },
  // ── Cadastros ──
  { area: "Cadastros", item: "Visão geral", onde: [barra("cadastros", "/cadastros", "Visão geral")] },
  { area: "Cadastros", item: "Grupo Materiais", onde: [barra("cadastros", "/cadastros/grupo/materiais", "Materiais")] },
  { area: "Cadastros", item: "Grupo Pessoas e áreas", onde: [barra("cadastros", "/cadastros/grupo/pessoas", "Pessoas e áreas")] },
  { area: "Cadastros", item: "Grupo Comercial", onde: [barra("cadastros", "/cadastros/grupo/comercial", "Comercial")] },
  { area: "Cadastros", item: "Grupo Custos", onde: [barra("cadastros", "/cadastros/grupo/custos", "Custos")] },
  { area: "Cadastros", item: "Qualidade dos cadastros", onde: [tela("app/cadastros/page.tsx", 'href="/cadastros/qualidade"')] },
  { area: "Cadastros", item: "Cadastrar nova pessoa no campo de coordenador", onde: [tela("components/cadastros/crud/CampoInput.tsx", "Cadastrar nova pessoa")] },
  { area: "Cadastros", item: "Pré-aprovados no campo de coordenador", onde: [tela("components/cadastros/crud/CampoInput.tsx", "Pré-aprovados, ainda sem conta")] },
  { area: "Cadastros", item: "Motivo do Somente consulta", onde: [tela("app/cadastros/[slug]/CadastroPagina.tsx", "motivo-somente-consulta")] },
  { area: "Cadastros", item: "Indicar ou cadastrar o nome escrito no projeto", onde: [tela("components/cadastros/crud/CampoInput.tsx", "sugestao-")] },
  // ── Governança ──
  { area: "Governança", item: "Auditoria", onde: [barra("governanca", "/auditoria", "Auditoria")] },
  { area: "Governança", item: "Incidentes", onde: [barra("governanca", "/governanca/incidentes", "Incidentes")] },
  { area: "Governança", item: "Backups", onde: [barra("governanca", "/governanca/backups", "Backups")] },
  { area: "Governança", item: "Erros do app", onde: [barra("governanca", "/governanca/erros", "Erros do app")] },
  { area: "Governança", item: "Usuários", onde: [barra("governanca", "/usuarios", "Usuários")] },
  { area: "Governança", item: "Usuários: editar pré-aprovado", onde: [tela("components/usuarios/UsuarioAcoes.tsx", "Editar pré-aprovado")] },
  // 0180 (13/11): trocar a função na lista e remover quem saiu da equipe guardando o histórico
  { area: "Governança", item: "Usuários: trocar função na lista", onde: [tela("components/usuarios/UsuariosTable.tsx", "<FuncaoNaLista"), tela("components/usuarios/FuncaoNaLista.tsx", "Trocar a função")] },
  { area: "Governança", item: "Usuários: remover (lixeira)", onde: [tela("components/usuarios/UsuarioAcoes.tsx", "Remover usuário"), tela("app/usuarios/page.tsx", "Mostrar removidos")] },
  { area: "Governança", item: "Privilégios", onde: [barra("governanca", "/governanca/privilegios", "Privilégios")] },
  { area: "Governança", item: "Configurações", onde: [barra("governanca", "/governanca/configuracoes", "Configurações")] },
  { area: "Governança", item: "Configurações: motor, chave e teste da IA", onde: [tela("components/governanca/ConfiguracaoIa.tsx", "Testar"), tela("components/governanca/ConfiguracaoIa.tsx", "Trocar chave")] },
  { area: "Governança", item: "Configurações: uso e gasto da IA", onde: [tela("app/governanca/configuracoes/page.tsx", "Uso e gasto")] },
  { area: "Governança", item: "Regras do orçamento", onde: [barra("governanca", "/governanca/regras", "Regras do orçamento")] },
  // ── Ajuda ──
  { area: "Ajuda", item: "Central de Ajuda", onde: [barra("ajuda", "/ajuda", "Central de Ajuda")] },
];

const admin = { papel: "admin", permissoes: { admin: true, permissoes: {} } };

function paginaExiste(href: string) {
  const segmentos = href.split("?")[0].split("/").filter(Boolean);
  return existsSync(path.join(APP_DIR, ...segmentos, "page.tsx"));
}

/**
 * Retirados COM o sim de Antonio (11/11 e 17/11/2026). A regra vale nos dois sentidos:
 * o que ele mandou tirar também não volta sem um novo sim dele. Cada linha diz
 * onde o item não pode reaparecer.
 */
type Retirado = { item: string; sim: string; arquivo: string; naoContem: string };

const RETIRADOS: Retirado[] = [
  { item: "Início: Jornadas", sim: "decisão 1, 11/11/2026 17:26 UTC (a barra lateral já segue a ordem do processo)", arquivo: "app/page.tsx", naoContem: "Jornadas" },
  { item: "Início: Base de controle", sim: "decisão 2, 11/11/2026 17:26 UTC (os mesmos links já estão na barra)", arquivo: "app/page.tsx", naoContem: "Base de controle" },
  { item: "Compras: compra sem pedido (Nova compra)", sim: "decisão 3, 11/11/2026 17:26 UTC (toda compra nasce de um pedido aprovado)", arquivo: "lib/actions/compras.ts", naoContem: "export async function criarPedido" },
  { item: "Compras: formulário de compra sem pedido", sim: "decisão 3, 11/11/2026 17:26 UTC", arquivo: "app/compras/page.tsx", naoContem: "criarPedido" },
  { item: "Novo pedido: campo Urgência preenchido por quem pede", sim: "relatório de ajustes de Compras, ajuste 2, 17/11/2026 13:51 UTC (a urgência fura o ciclo; quem define é o administrativo)", arquivo: "components/pedido/NovoPedidoDialog.tsx", naoContem: 'name="urgencia' },
  { item: "Editar pedido: campo Urgência preenchido por quem pede", sim: "relatório de ajustes de Compras, ajuste 2, 17/11/2026 13:51 UTC", arquivo: "components/pedido/PedidoInternoCabecalhoAcoes.tsx", naoContem: 'name="urgencia' },
  { item: "Novo pedido: campo Fonte sugerida", sim: "relatório de ajustes de Compras, ajuste 3, 17/11/2026 13:51 UTC (fonte e rubrica são do administrativo)", arquivo: "components/pedido/NovoPedidoDialog.tsx", naoContem: "fonte_recurso" },
  { item: "Editar pedido: campo Fonte sugerida", sim: "relatório de ajustes de Compras, ajuste 3, 17/11/2026 13:51 UTC", arquivo: "components/pedido/PedidoInternoCabecalhoAcoes.tsx", naoContem: "fonte_recurso" },
  { item: "Pedido e Recebimento: formulário antigo de chegada pelo item, sem compra", sim: "auditoria de 16/11, item 10, proposta 1, cartão de 17/11/2026 12:48 UTC; contagem em produção às 15:13 UTC sem nenhum pedido aprovado sem compra; autorização de 17/11/2026 15:17 UTC (a chegada é registrada pela compra)", arquivo: "components/pedido/ItemRecebimentoCell.tsx", naoContem: "ReceberItemPedidoInterno" },
  // Relatório de ajustes de 14/12/2026 (Rafaela), item "Categoria de compra"; resposta de Antonio em 15/12/2026 12:30 UTC:
  // sai das telas, dos filtros e da importação; o que está gravado no banco fica.
  { item: "Insumo: campo Categoria de compra", sim: "relatório de ajustes de 14/12/2026 e resposta de 15/12/2026 12:30 UTC (só a categoria curta classifica o insumo)", arquivo: "lib/cadastros/config.ts", naoContem: 'name: "categoria_compra"' },
  { item: "Situação do estoque: filtro Categoria de compra", sim: "relatório de ajustes de 14/12/2026 e resposta de 15/12/2026 12:30 UTC", arquivo: "components/estoque/PainelSituacaoEstoque.tsx", naoContem: "Categoria de compra" },
  { item: "Situação do estoque: filtro de criticidade (era a Categoria de compra do cadastro)", sim: "relatório de ajustes de 14/12/2026 e resposta de 15/12/2026 12:30 UTC", arquivo: "components/estoque/ControleEstoque.tsx", naoContem: "Criticidade" },
  { item: "Ação de chegada pelo item do pedido, sem compra", sim: "auditoria de 16/11, item 10, proposta 1, cartão de 17/11/2026 12:48 UTC; autorização de 17/11/2026 15:17 UTC (a função continua no banco)", arquivo: "lib/actions/pedidos-internos.ts", naoContem: "export async function receberItemPedidoInterno" },
];

/** Por que o item retirado voltou; null quando continua fora. */
function voltou(retirado: Retirado): string | null {
  const arquivo = path.join(SRC, retirado.arquivo);
  if (!existsSync(arquivo)) return null;
  return lerCodigo(arquivo).includes(retirado.naoContem)
    ? `${retirado.arquivo} voltou a ter ${retirado.naoContem}`
    : null;
}

/** Por que o item não é alcançável; null quando é. */
function falha(onde: Onde): string | null {
  if (onde.tipo === "tela") {
    const arquivo = path.join(SRC, onde.arquivo);
    if (!existsSync(arquivo)) return `arquivo ${onde.arquivo} não existe`;
    return lerCodigo(arquivo).includes(onde.contem) ? null : `${onde.arquivo} não tem ${onde.contem}`;
  }
  if (!onde.href.startsWith("/cadastros/grupo/") && !paginaExiste(onde.href)) return `a página ${onde.href} não existe`;
  if (onde.tipo === "busca") {
    const naBusca = getCommandGroups(admin).flatMap((g) => g.links.map((l) => l.href));
    return naBusca.includes(onde.href) ? null : `${onde.href} não está na busca`;
  }
  const modulo = APP_MODULES.find((m) => m.id === onde.modulo);
  const filho = modulo?.children.find((c) => c.href === onde.href);
  if (!filho) return `${onde.href} não está no módulo ${onde.modulo}`;
  if (filho.showInTopNav === false) return `${onde.href} está escondido da barra de ${onde.modulo}`;
  return filho.label === onde.rotulo ? null : `${onde.href} mudou de nome: "${filho.label}" (o inventário diz "${onde.rotulo}")`;
}

describe("inventário do app: tudo o que estava na seção 2 continua alcançável", () => {
  for (const { area, item, onde } of INVENTARIO) {
    it(`${area}: ${item}`, () => {
      expect(onde.map(falha).filter(Boolean)).toEqual([]);
    });
  }

  for (const retirado of RETIRADOS) {
    it(`retirado com o sim de Antonio e que não volta: ${retirado.item}`, () => {
      expect(voltou(retirado), retirado.sim).toBeNull();
    });
  }

  it("a barra lateral segue a ordem pedida por Antonio (19/11/2026, Projetos abaixo de Início desde 29/11)", () => {
    expect(getSidebarGroups(admin).map((g) => g.title)).toEqual([
      "Início",
      "Projetos",
      "Cadastros",
      "Estoque",
      "Compras",
      "Análises e custeio",
      "Orçamentos",
      "Governança",
      "Ajuda",
    ]);
  });

  it("toda tela de trabalho marca um módulo, e um só, na barra lateral", () => {
    // telas que não são de módulo: entrada, senha, textos legais, links de e-mail e de etiqueta
    const foraDosModulos = ["/login", "/trocar-senha", "/sem-acesso", "/privacidade", "/termos", "/suporte", "/aprovar", "/s"];
    const rotas = INVENTARIO.flatMap((i) => i.onde)
      .filter((o): o is Extract<Onde, { href: string }> => o.tipo !== "tela")
      .map((o) => o.href);
    for (const rota of rotas) {
      expect(APP_MODULES.filter((m) => moduleIsActive(m, rota)).map((m) => m.id), rota).toHaveLength(1);
    }
    for (const rota of foraDosModulos) {
      expect(APP_MODULES.filter((m) => moduleIsActive(m, rota)), rota).toHaveLength(0);
    }
  });

  it("prova negativa: o teste acusa item fora da barra, escondido, renomeado ou tirado da tela", () => {
    expect(falha(barra("compras", "/estoque", "Saldo e lotes"))).toBe("/estoque não está no módulo compras");
    expect(falha(barra("estoque", "/scanner/triagem", "Códigos não reconhecidos"))).toBe(
      "/scanner/triagem está escondido da barra de estoque",
    );
    expect(falha(barra("compras", "/compras", "Compras"))).toBe(
      '/compras mudou de nome: "Compras com fornecedor" (o inventário diz "Compras")',
    );
    expect(falha(busca("/orcamento/configuracoes"))).toBe("/orcamento/configuracoes não está na busca");
    expect(falha(tela("app/compras/page.tsx", 'rotulo="Campanha (texto livre)"'))).toBe(
      'app/compras/page.tsx não tem rotulo="Campanha (texto livre)"',
    );
    expect(falha(barra("estoque", "/estoque/controle-que-nao-existe", "Controle"))).toBe(
      "a página /estoque/controle-que-nao-existe não existe",
    );
    // o que foi retirado volta a ser acusado quando reaparece na tela
    expect(voltou({ item: "x", sim: "x", arquivo: "app/compras/page.tsx", naoContem: "Novo pedido" })).toBe(
      "app/compras/page.tsx voltou a ter Novo pedido",
    );
  });
});
