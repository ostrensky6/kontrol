/**
 * As funções (decisão do dono em 15/12/2026, migration 0196): Solicitante
 * (chave "laboratorio"), Administrativo, Coordenador de projeto (chave
 * "coordenador"), Coordenador de campo / laboratório, Supervisor e
 * Administrador. Compra, Cadastro e Gestor saíram na 0196: as pessoas foram
 * para Administrativo e Supervisor mantendo as caixinhas que tinham. O nível
 * só importa onde ainda há "papel mínimo"; o que cada função faz é a caixinha
 * (Governança → Privilégios).
 */
export const PAPEIS = [
  { value: "laboratorio", label: "Solicitante", nivel: 0 },
  // 0180: organização, planejamento geral, compras e financeiro. Não é o
  // Administrador do sistema (não mexe em usuários, privilégios nem backups).
  { value: "administrativo", label: "Administrativo", nivel: 0 },
  { value: "coordenador", label: "Coordenador de projeto", nivel: 1 },
  // 0196: coordena a operação do campo ou do laboratório. A aprovação da etapa
  // da área continua pela lista de coordenadores por área (Cadastros).
  { value: "coordenador_area", label: "Coordenador de campo / laboratório", nivel: 1 },
  // 0160: Supervisor acima dos coordenadores, abaixo do Administrador.
  { value: "supervisor", label: "Supervisor", nivel: 3 },
  { value: "admin", label: "Administrador", nivel: 4 },
] as const;

/**
 * Chaves que saíram (0146 e 0196) com o nível que ainda valem em registros
 * antigos, como avisos para "Gestor ou acima" (mesma regra de
 * kontrol_private.nivel_papel).
 */
const NIVEL_PAPEL_ANTIGO: Record<string, number> = { tecnico: 0, compra: 0, cadastro: 0, gestor: 2 };

/** Para onde foi quem estava numa função que saiu (0146 e 0196). */
const PAPEL_SUCESSOR: Record<string, PapelUsuario> = {
  tecnico: "laboratorio",
  compra: "administrativo",
  cadastro: "administrativo",
  gestor: "supervisor",
};

export type PapelUsuario = (typeof PAPEIS)[number]["value"];

/** Função de quem não tem uma reconhecida (perfil novo, valor antigo). */
export const PAPEL_PADRAO: PapelUsuario = "laboratorio";

export const LABEL_PAPEL: Record<PapelUsuario, string> = Object.fromEntries(
  PAPEIS.map((papel) => [papel.value, papel.label]),
) as Record<PapelUsuario, string>;

export function isPapelUsuario(papel: unknown): papel is PapelUsuario {
  return PAPEIS.some((item) => item.value === papel);
}

/**
 * Nível na hierarquia (mesma regra de kontrol_private.nivel_papel, 0146).
 * As chaves que saíram seguem com o nível que tinham (registros antigos).
 * Desconhecido: -1 (não passa em nenhum papel mínimo).
 */
export function nivelPapel(papel: string | null | undefined): number {
  if (papel && Object.hasOwn(NIVEL_PAPEL_ANTIGO, papel)) return NIVEL_PAPEL_ANTIGO[papel];
  return PAPEIS.find((item) => item.value === papel)?.nivel ?? -1;
}

/** true se o papel alcança o mínimo exigido. */
export function papelAlcanca(papel: string | null | undefined, minimo: PapelUsuario | "tecnico" | "gestor"): boolean {
  const atual = nivelPapel(papel);
  return atual >= 0 && atual >= nivelPapel(minimo);
}

/**
 * Quem decide disputa de reserva entre planos (decisão do dono em 10/11/2026;
 * mesma regra de kontrol_private.pode_decidir_disputa_reserva, 0178). É uma
 * lista de funções, não um nível: o Gestor identifica a falta e pede a
 * reserva, mas não decide.
 */
export const PAPEIS_DECIDEM_DISPUTA_RESERVA: readonly PapelUsuario[] = ["coordenador", "supervisor", "admin"];

export function decideDisputaReserva(papel: string | null | undefined): boolean {
  return PAPEIS_DECIDEM_DISPUTA_RESERVA.some((item) => item === papel);
}
export type PermissaoUsuario =
  | "orcamentos.visualizar"
  | "orcamentos.criar_editar"
  | "orcamentos.emitir"
  | "orcamentos.cancelar"
  | "compras.solicitar"
  | "compras.aprovar"
  | "estoque.movimentar"
  | "estoque.descartar_bloquear"
  | "cadastros.editar"
  | "usuarios.gerenciar"
  | "auditoria.visualizar"
  | "analises.ver"
  | "analises.editar"
  | "insumos.ver"
  | "insumos.editar"
  | "custeio.ver"
  | "estoque.ver"
  | "estoque.lote.aceitar"
  | "estoque.lote.gerir"
  | "planejamento.ver"
  | "planejamento.editar"
  | "pedido.ver"
  | "pedido.criar"
  | "pedido.aprovar"
  | "pedido.urgencia"
  | "compras.ver"
  | "compras.receber"
  | "compras.cancelar"
  | "compras.conduzir"
  | "recebimento.ver"
  | "recebimento.registrar"
  | "orcamento.parametros.editar"
  | "projetos.ver"
  | "projetos.editar"
  | "cadastros.ver"
  | "tecnicos.salario.ver"
  | "backups.gerenciar"
  | "privilegios.gerenciar"
  | "configuracoes.ver"
  | "planejamento.executar"
  | "orcamentos.fundos"
  | "orcamentos.modelos"
  | "orcamentos.pessoal"
  | "ia.usar";

export const HISTORICAL_ROLE_RECONCILIATION = [
  {
    historico: "usuário",
    atual: "laboratorio",
    observacao: "Perfil operacional basico; capacidades historicas de consulta foram recuperadas como permissoes granulares.",
  },
  {
    historico: "coordenador",
    atual: "coordenador",
    observacao: "Equivalencia nominal mantida com permissoes operacionais e de aprovacao.",
  },
  {
    historico: "administrativo",
    atual: "administrativo",
    observacao: "Recriado como funcao propria na 0180 (organizacao, planejamento geral, compras e financeiro).",
  },
  {
    historico: "gerente",
    atual: "supervisor",
    observacao: "O gerente historico virou Gestor; o Gestor saiu na 0196 e quem estava nele passou a Supervisor.",
  },
  {
    historico: "administrador",
    atual: "admin",
    observacao: "Administrador segue como superconjunto; no UI todas as permissoes ficam habilitadas.",
  },
] as const;

export const PERMISSOES: Array<{
  key: PermissaoUsuario;
  modulo: string;
  label: string;
  descricao: string;
}> = [
  // ---- Projetos (o Planejamento fica com Projetos desde a organização de 11/11/2026) ----
  { key: "projetos.ver", modulo: "Projetos", label: "Acessar Projetos", descricao: "Ver a visão por projeto." },
  { key: "projetos.editar", modulo: "Projetos", label: "Editar projetos", descricao: "Criar e editar projetos." },
  { key: "planejamento.ver", modulo: "Projetos", label: "Acessar Planejamento", descricao: "Ver planos, reservas e faltas." },
  { key: "planejamento.editar", modulo: "Projetos", label: "Montar planejamento", descricao: "Criar e editar planos; liberar, cancelar e excluir." },
  { key: "planejamento.executar", modulo: "Projetos", label: "Executar planejamento", descricao: "Reservar insumos e equipamentos, retirar e concluir análises." },
  // ---- Compras: do pedido ao recebimento (antes, parte de "Suprimentos") ----
  { key: "pedido.ver", modulo: "Compras", label: "Acessar Pedidos", descricao: "Ver a visão geral de Compras, os pedidos e suas etapas." },
  { key: "pedido.criar", modulo: "Compras", label: "Criar pedidos", descricao: "Abrir pedidos, anexar documentos e enviar para aprovação." },
  { key: "pedido.aprovar", modulo: "Compras", label: "Aprovar pedidos", descricao: "Formalizar, autorizar, registrar orçamentos, dar a aprovação final e conduzir as etapas de compra. A aprovação do coordenador é de quem coordena o projeto (o Administrador e quem tem “Conduzir a compra inteira” substituem), e quem pediu não dá a aprovação final do próprio pedido." },
  { key: "pedido.urgencia", modulo: "Compras", label: "Definir urgência do pedido", descricao: "Dizer se o pedido é urgente. A urgência fura o ciclo de compras do dia 10; quem pede não a define." },
  { key: "compras.ver", modulo: "Compras", label: "Acessar Compras", descricao: "Ver as compras com fornecedor e os prazos de compra." },
  { key: "compras.solicitar", modulo: "Compras", label: "Solicitar compras", descricao: "Criar compras, incluir itens e gerar reposição." },
  { key: "compras.aprovar", modulo: "Compras", label: "Aprovar compras", descricao: "Aprovar, enviar ao fornecedor e encerrar compras com pendência." },
  { key: "compras.receber", modulo: "Compras", label: "Registrar chegada de compras", descricao: "Registrar a chegada dos itens de uma compra." },
  { key: "compras.cancelar", modulo: "Compras", label: "Cancelar compras e pedidos", descricao: "Cancelar compras e pedidos." },
  // 0184 (Antonio, 24/11/2026): quem conduz a compra não para em nenhuma etapa.
  { key: "compras.conduzir", modulo: "Compras", label: "Conduzir a compra inteira", descricao: "Fazer todas as etapas do pedido e da compra sem parar: aprovar no lugar do coordenador do projeto e da coordenação do laboratório, dar a aprovação final do próprio pedido e seguir para compras antes do ciclo do dia 10 abrir. Cada passo fica registrado, com quem fez." },
  { key: "recebimento.ver", modulo: "Compras", label: "Acessar Recebimento", descricao: "Ver o que falta chegar." },
  { key: "recebimento.registrar", modulo: "Compras", label: "Confirmar entrega de pedidos", descricao: "Confirmar que o material chegou ou o serviço foi feito, antes do pagamento. A chegada de cada item é registrada pela compra (“Registrar chegada de compras”)." },
  // ---- Estoque (antes, parte de "Suprimentos") ----
  { key: "estoque.ver", modulo: "Estoque", label: "Acessar Estoque", descricao: "Ver saldos, lotes, inventário, etiquetas e equipamentos." },
  { key: "estoque.movimentar", modulo: "Estoque", label: "Dar baixa e registrar entradas", descricao: "Retirar material, abrir embalagens, dar baixa e lançar entradas manuais." },
  { key: "estoque.lote.aceitar", modulo: "Estoque", label: "Aceitar lotes", descricao: "Sem uso desde 27/09/2026: o lote entra disponível ao registrar a chegada, sem quarentena." },
  { key: "estoque.lote.gerir", modulo: "Estoque", label: "Corrigir estoque", descricao: "Ajustar saldos, inventário, estornar recebimentos e excluir lotes lançados por engano." },
  { key: "estoque.descartar_bloquear", modulo: "Estoque", label: "Bloquear e descartar lotes", descricao: "Bloquear, desbloquear e descartar lotes." },
  // ---- Análises e custeio (antes "Operação") ----
  { key: "analises.ver", modulo: "Análises e custeio", label: "Acessar Análises", descricao: "Ver o catálogo de análises, etapas e receitas." },
  { key: "analises.editar", modulo: "Análises e custeio", label: "Editar análises", descricao: "Criar, duplicar, editar e excluir análises e receitas." },
  { key: "insumos.ver", modulo: "Análises e custeio", label: "Acessar Insumos por análise", descricao: "Ver os insumos de cada análise." },
  { key: "insumos.editar", modulo: "Análises e custeio", label: "Editar insumos", descricao: "Criar, editar e excluir insumos do cadastro, inclusive junto com o histórico (lotes e movimentações)." },
  { key: "custeio.ver", modulo: "Análises e custeio", label: "Acessar Custeio", descricao: "Ver o custo técnico das análises." },
  { key: "configuracoes.ver", modulo: "Análises e custeio", label: "Acessar Parâmetros de custeio", descricao: "Ver os parâmetros de custeio (horas, rateios, percentuais)." },
  // ---- Orçamentos ----
  { key: "orcamentos.visualizar", modulo: "Orçamentos", label: "Acessar Orçamentos", descricao: "Ver orçamentos, propostas e valores." },
  { key: "orcamentos.criar_editar", modulo: "Orçamentos", label: "Criar e editar orçamentos", descricao: "Criar orçamentos e preencher análises e custos." },
  { key: "orcamentos.emitir", modulo: "Orçamentos", label: "Revisar e emitir propostas", descricao: "Revisar, recalcular, emitir, classificar e duplicar propostas." },
  { key: "orcamentos.cancelar", modulo: "Orçamentos", label: "Cancelar orçamentos", descricao: "Cancelar orçamentos, módulos e propostas." },
  { key: "orcamento.parametros.editar", modulo: "Orçamentos", label: "Editar parâmetros econômicos", descricao: "Alterar margem, impostos, fundos e parâmetros globais." },
  { key: "orcamentos.fundos", modulo: "Orçamentos", label: "Fundos e taxas", descricao: "Registrar recebimentos, impostos pagos e execução de fundos." },
  { key: "orcamentos.modelos", modulo: "Orçamentos", label: "Modelos e catálogos", descricao: "Manter modelos e o catálogo de custos de projeto." },
  {
    // Padrão: coordenador, gestor e admin (quem faz orçamento); técnico não (decisão do dono, 28/09).
    // O banco aplica a mesma regra (kontrol_private.pode_ver_pessoal_orcamento, migration 0137).
    key: "orcamentos.pessoal",
    modulo: "Orçamentos",
    label: "Valores de pessoal no orçamento",
    descricao:
      "Ver e lançar os valores de pessoal (PE) no orçamento de projeto e no catálogo de custos. Sem ela, o valor aparece como XXX.",
  },
  // ---- Cadastros ----
  { key: "cadastros.ver", modulo: "Cadastros", label: "Acessar Cadastros", descricao: "Ver o módulo Cadastros (clientes, fornecedores, equipamentos, locais…)." },
  { key: "cadastros.editar", modulo: "Cadastros", label: "Editar cadastros", descricao: "Criar, editar e excluir registros dos cadastros." },
  {
    // Padrão: somente admin. O banco aplica a mesma regra (migration 0112).
    key: "tecnicos.salario.ver",
    modulo: "Cadastros",
    label: "Ver salário dos técnicos",
    descricao:
      "Ver e alterar o salário dos técnicos. Também mostra os valores de pessoal (PE) do catálogo de custos. Sem ela, o salário aparece como XXX.",
  },
  // ---- Governança ----
  { key: "auditoria.visualizar", modulo: "Governança", label: "Ver auditoria", descricao: "Ver a trilha de auditoria e as regras do orçamento." },
  {
    // 0197: nenhuma função nasce com ela; o administrador marca quem usa.
    key: "ia.usar",
    modulo: "Governança",
    label: "Usar inteligência artificial",
    descricao:
      "Pedir à inteligência artificial que preencha formulários (ler orçamento, cadastrar insumo e outras funções ligadas em Configurações). A pessoa confere e salva com os privilégios que já tem.",
  },
];

const LABORATORIO: PermissaoUsuario[] = [
  "cadastros.ver",
  "analises.ver",
  "insumos.ver",
  "custeio.ver",
  "estoque.ver",
  "planejamento.ver",
  "pedido.ver",
  "compras.ver",
  "recebimento.ver",
  "orcamentos.visualizar",
  "projetos.ver",
  "orcamentos.criar_editar",
  "compras.solicitar",
  "pedido.criar",
  "recebimento.registrar",
  // 0127: o técnico registra a chegada da compra; o aceite do lote segue com o coordenador.
  "compras.receber",
  "estoque.movimentar",
  "planejamento.executar",
];

/**
 * Administrativo (0180): organização, planejamento geral, compras (todas as
 * etapas, inclusive a autorização administrativa e o pagamento) e financeiro.
 * Mesma lista da migration 0180, mais "Definir urgência do pedido" (0183).
 */
const ADMINISTRATIVO: PermissaoUsuario[] = [
  "cadastros.ver",
  "cadastros.editar",
  "projetos.ver",
  "projetos.editar",
  "planejamento.ver",
  "planejamento.editar",
  "insumos.ver",
  "estoque.ver",
  "analises.ver",
  "pedido.ver",
  "pedido.criar",
  "pedido.aprovar",
  "pedido.urgencia",
  "compras.ver",
  "compras.solicitar",
  "compras.aprovar",
  "compras.receber",
  "compras.cancelar",
  "recebimento.ver",
  "recebimento.registrar",
  "custeio.ver",
  "orcamentos.visualizar",
  "orcamentos.criar_editar",
  "orcamentos.emitir",
  "orcamentos.cancelar",
  "orcamentos.fundos",
  "orcamentos.pessoal",
  "tecnicos.salario.ver",
  "auditoria.visualizar",
  "configuracoes.ver",
];

const COORDENADOR: PermissaoUsuario[] = [
  ...LABORATORIO,
  "analises.editar",
  "insumos.editar",
  "projetos.editar",
  "cadastros.editar",
  "orcamentos.emitir",
  "orcamentos.cancelar",
  // 0137: quem faz orçamento vê e lança valores de pessoal (técnico não faz orçamento).
  "orcamentos.pessoal",
  "compras.aprovar",
  "compras.cancelar",
  "pedido.aprovar",
  "estoque.lote.aceitar",
  "estoque.lote.gerir",
  // D5 (0136): sem gestor, o coordenador bloqueia e descarta lotes.
  "estoque.descartar_bloquear",
  "planejamento.editar",
];

/**
 * Coordenador de campo / laboratório (0196): o que o Coordenador de projeto
 * faz na operação (pedido interno, planejamento, lotes, análises e insumos),
 * sem emitir, cancelar ou ver pessoal de orçamentos, sem editar projetos e sem
 * aprovar ou cancelar compras.
 */
const FORA_DO_COORDENADOR_AREA = new Set<PermissaoUsuario>([
  "projetos.editar",
  "orcamentos.emitir",
  "orcamentos.cancelar",
  "orcamentos.pessoal",
  "compras.aprovar",
  "compras.cancelar",
]);
const COORDENADOR_AREA: PermissaoUsuario[] = COORDENADOR.filter((chave) => !FORA_DO_COORDENADOR_AREA.has(chave));

/** Supervisor (0160): nasceu com as caixinhas do antigo Gestor. */
const SUPERVISOR: PermissaoUsuario[] = [
  ...COORDENADOR,
  "orcamento.parametros.editar",
  "orcamentos.fundos",
  "orcamentos.modelos",
  "auditoria.visualizar",
  "configuracoes.ver",
];

/**
 * Marcação inicial de cada papel. Reproduz o que cada papel fazia antes da
 * migration 0124 (quando só o papel valia); desde então a caixinha manda e o
 * administrador ajusta por categoria ou por pessoa. Usuários, privilégios e
 * backups ficam só com o admin (não são delegáveis).
 */
const DEFAULT_PERMISSIONS_BY_ROLE: Record<PapelUsuario, PermissaoUsuario[]> = {
  laboratorio: LABORATORIO,
  administrativo: ADMINISTRATIVO,
  coordenador: COORDENADOR,
  coordenador_area: COORDENADOR_AREA,
  supervisor: SUPERVISOR,
  admin: PERMISSOES.map((permissao) => permissao.key),
};

export function defaultPermissionsForRole(papel: string): PermissaoUsuario[] {
  // Chave que saiu (0146, 0196): vale a função para onde as pessoas foram.
  const chave = Object.hasOwn(PAPEL_SUCESSOR, papel) ? PAPEL_SUCESSOR[papel] : papel;
  return DEFAULT_PERMISSIONS_BY_ROLE[chave as PapelUsuario] ?? DEFAULT_PERMISSIONS_BY_ROLE[PAPEL_PADRAO];
}

export function normalizePermissions(papel: string, permissoes: unknown): Record<PermissaoUsuario, boolean> {
  const defaults = new Set(defaultPermissionsForRole(papel));
  const raw = typeof permissoes === "object" && permissoes !== null ? (permissoes as Record<string, unknown>) : {};
  return Object.fromEntries(
    PERMISSOES.map((permissao) => [
      permissao.key,
      typeof raw[permissao.key] === "boolean" ? Boolean(raw[permissao.key]) : defaults.has(permissao.key),
    ]),
  ) as Record<PermissaoUsuario, boolean>;
}

export function selectedPermissionsFromForm(formData: FormData, papel: string) {
  const submitted = formData.getAll("permissoes").map(String);
  const explicitamentePresentes = formData.get("permissoes_presentes") === "1";
  const selected = new Set(
    submitted.length > 0 || explicitamentePresentes
      ? submitted
      : defaultPermissionsForRole(papel),
  );
  return Object.fromEntries(
    PERMISSOES.map((permissao) => [
      permissao.key,
      selected.has(permissao.key) || papel === "admin",
    ]),
  );
}
