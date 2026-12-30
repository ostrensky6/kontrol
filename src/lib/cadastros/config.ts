/**
 * Configuração declarativa dos cadastros (elementos de custo).
 * Dados serializáveis — compartilhados entre Server Components (páginas) e
 * Client Components (formulário/drawer). Sem imports de servidor aqui.
 *
 * Cada categoria lista os campos da tabela, agrupados por seção. Campos sem
 * uso demonstrado ficam fora do formulário (`oculto`), mas continuam na
 * planilha; ao salvar, o app revalida o que depende (custeio, orçamentos,
 * estoque…).
 */
import { APELIDOS_CATEGORIA_CURTA, CATEGORIAS_CURTAS } from "@/lib/cadastros/categorias-curtas";
import { OPCOES_TIPO_EMBALAGEM } from "@/lib/estoque/tipo-embalagem";

export type CampoTipo =
  | "text"
  | "textarea"
  | "number"
  | "currency"
  | "percent"
  | "date"
  | "select"
  | "checkbox";

export type Campo = {
  name: string;
  label: string;
  tipo: CampoTipo;
  obrigatorio?: boolean;
  step?: string;
  min?: number;
  max?: number;
  /**
   * `inativo`: registro desativado (fornecedor, cliente, tipo técnico). Só
   * aparece no seletor quando já é o valor atual do registro editado.
   */
  opcoes?: { value: string; label: string; inativo?: boolean }[];
  /** preenche as opções dinamicamente no servidor (ex.: lista de fornecedores) */
  opcoesDe?: "fornecedores" | "clientes" | "projetos" | "tipo_insumos" | "locais" | "perfis" | "coordenacoes_area";
  /**
   * Campos de usuário (`opcoesDe: "perfis"`): função que o formulário sugere ao
   * cadastrar uma pessoa nova ali mesmo. Sem isso, a sugestão é Coordenador.
   */
  novaPessoaPapel?: "laboratorio" | "administrativo" | "coordenador" | "coordenador_area";
  /**
   * Campos de usuário: outro campo do registro com um nome escrito à mão (ex.:
   * "Responsável técnico" do projeto). Com o campo de usuário vazio, o
   * formulário oferece indicar quem tem esse nome ou cadastrá-lo já preenchido.
   */
  nomeSugeridoDe?: string;
  /**
   * fora do formulário (sem uso demonstrado), mas mantido na planilha de
   * exportação/importação; a edição pelo formulário não altera o valor gravado.
   */
  oculto?: boolean;
  /** exibido no formulário, mas calculado: não é editável nem enviado */
  somenteLeitura?: boolean;
  /**
   * "estoque_inicial": dado do primeiro lote. Aparece só ao criar o registro,
   * no bloco "Estoque inicial"; na edição, lotes são mantidos em Estoque.
   */
  bloco?: "estoque_inicial";
  /** rótulos de versões anteriores, aceitos no cabeçalho da planilha importada */
  rotulosAntigos?: string[];
  /** texto curto sempre visível sob o campo (consequência que não pode ficar escondida no "?") */
  aviso?: string;
  /** explicação curta exibida no "?" ao lado do rótulo */
  ajuda?: string;
  /**
   * Dica acrescentada ao aviso da importação quando a planilha traz um valor
   * fora da lista do campo (ex.: o que vai em outra coluna).
   */
  dicaImportacao?: string;
  /**
   * Lista fixa: outras grafias aceitas na planilha (sem acento, em minúsculas)
   * e a opção a que cada uma corresponde. Ex.: "plasticos" → "Plástico".
   */
  apelidosOpcoes?: [string, string][];
  /**
   * Campo sem rótulo próprio, desenhado dentro da caixa do campo indicado
   * (ex.: a linha "fornecedor fora da lista" sob o seletor de fornecedor).
   * O `label` vira o nome acessível e o título da coluna na planilha.
   */
  juntoDe?: string;
  /** exemplo curto exibido junto da ajuda */
  exemplo?: string;
  colSpan?: 1 | 2;
  placeholder?: string;
  /** título de seção; o primeiro campo de cada seção carrega o rótulo */
  grupo?: string;
  /** checkbox marcado por padrão ao criar um novo registro */
  padraoLigado?: boolean;
  /** valor inicial ao criar um novo registro */
  valorPadrao?: string | number;
  /** inclui o campo nas planilhas XLSX */
  exportar?: boolean;
  /**
   * valor sigiloso sem permissão (definido no servidor): o formulário mostra
   * "XXX" desabilitado e não envia o campo — o valor atual é preservado.
   */
  mascarado?: boolean;
};

export type Coluna = {
  key: string;
  label: string;
  tipo?: CampoTipo;
  alinhar?: "left" | "right";
  largura?: "xs" | "sm" | "md" | "lg";
  /** coluna calculada (somente leitura, destacada) */
  calculada?: boolean;
};

export type CadastroConfig = {
  slug: string;
  tabela: string;
  titulo: string;
  singular: string;
  /** rótulo do botão de criar, quando "Novo {singular}" não concorda (ex.: "Nova fonte de pagamento") */
  novo?: string;
  /** uma linha curta para o cartão de Cadastros; a explicação completa fica em `subtitulo` (ajuda) */
  resumo: string;
  subtitulo: string;
  /** coluna usada como rótulo nas confirmações */
  rotulo: string;
  colunas: Coluna[];
  colunasXlsx?: Coluna[];
  campos: Campo[];
  /** linhas fixas criadas pela migration: a tela só edita (sem Novo nem Excluir) */
  apenasEditar?: boolean;
};

export const CADASTROS: Record<string, CadastroConfig> = {
  clientes: {
    slug: "clientes",
    tabela: "clientes",
    titulo: "Clientes",
    singular: "cliente",
    resumo: "Quem contrata o laboratório.",
    subtitulo:
      "Quem contrata o laboratório. Cada cliente se liga às **propostas** e, pelos projetos, aos planejamentos e compras.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Cliente" },
      { key: "cnpj", label: "CNPJ" },
      { key: "contato", label: "Contato" },
      { key: "email", label: "E-mail" },
      { key: "telefone", label: "Telefone" },
      { key: "ativo", label: "Ativo", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Razão social / nome", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "cnpj", label: "CNPJ / CPF", tipo: "text", placeholder: "00.000.000/0000-00" },
      { name: "ativo", label: "Ativo", tipo: "checkbox", padraoLigado: true },

      { name: "contato", label: "Responsável / comprador", tipo: "text", colSpan: 2, grupo: "Contato" },
      { name: "email", label: "E-mail", tipo: "text" },
      { name: "telefone", label: "Telefone", tipo: "text" },

      { name: "endereco", label: "Endereço", tipo: "text", colSpan: 2, grupo: "Endereço" },

      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2, grupo: "Observações" },
    ],
  },

  projetos: {
    slug: "projetos",
    tabela: "projetos",
    titulo: "Projetos",
    singular: "projeto",
    resumo: "Cliente, coordenador e vínculos de cada projeto.",
    subtitulo:
      "Trabalhos do laboratório. Cada projeto pertence a um **cliente** e reúne orçamentos, planejamentos e compras.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Projeto" },
      { key: "cliente_nome", label: "Cliente" },
      { key: "coordenador_usuario", label: "Coordenador" },
      { key: "data_inicio", label: "Início", tipo: "date" },
      { key: "data_fim", label: "Fim", tipo: "date" },
      { key: "status", label: "Situação" },
    ],
    campos: [
      { name: "nome", label: "Nome do projeto", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "cliente_id", label: "Cliente", tipo: "select", opcoesDe: "clientes" },
      {
        name: "coordenador_id",
        label: "Coordenador do projeto",
        tipo: "select",
        opcoesDe: "perfis",
        nomeSugeridoDe: "responsavel",
        ajuda: "Usuário que aprova os pedidos do projeto. Sem coordenador, o pedido não segue. Pessoa que não está na lista: use “Cadastrar nova pessoa”, logo abaixo do campo.",
      },
      {
        name: "responsavel",
        label: "Responsável técnico (opcional)",
        tipo: "text",
        ajuda: "Nome livre, só informativo. Quem aprova é o coordenador.",
      },
      {
        name: "status",
        label: "Situação",
        rotulosAntigos: ["Status"],
        tipo: "select",
        opcoes: [
          { value: "proposto", label: "Proposto" },
          { value: "ativo", label: "Ativo" },
          { value: "concluido", label: "Concluído" },
          { value: "cancelado", label: "Cancelado" },
        ],
      },

      { name: "data_inicio", label: "Data de início", tipo: "date", grupo: "Prazos" },
      { name: "data_fim", label: "Data de término", tipo: "date", ajuda: "Não pode ser anterior à data de início." },

      { name: "descricao", label: "Descrição / escopo", tipo: "textarea", colSpan: 2, grupo: "Descrição" },
    ],
  },

  coordenacoes: {
    slug: "coordenacoes",
    tabela: "coordenacoes_area",
    titulo: "Laboratórios e áreas",
    singular: "laboratório ou área",
    resumo: "Quem coordena cada laboratório ou área.",
    subtitulo:
      "Quem coordena cada laboratório ou o campo. Na ordem das aprovações de 27/11/2026, a coordenação **aprova primeiro todo pedido** do laboratório ou do campo; depois vêm o financeiro e o coordenador do projeto. Sem coordenação indicada, o pedido não segue.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Laboratório ou área" },
      { key: "coordenador_nome", label: "Coordenação" },
      { key: "substituto_nome", label: "Substituto" },
      { key: "ativo", label: "Ativo", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Laboratório ou área", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "ativo", label: "Ativo", tipo: "checkbox", padraoLigado: true },
      {
        name: "coordenador_id",
        label: "Coordenação (usuário)",
        tipo: "select",
        opcoesDe: "perfis",
        // 0196: quem coordena um laboratório ou o campo entra nessa função.
        novaPessoaPapel: "coordenador_area",
        grupo: "Quem aprova",
        ajuda: "Recebe o aviso e dá a primeira aprovação dos pedidos deste laboratório ou do campo. Pessoa que não está na lista: use “Cadastrar nova pessoa”, logo abaixo do campo.",
      },
      {
        name: "substituto_id",
        label: "Substituto (usuário)",
        tipo: "select",
        opcoesDe: "perfis",
        novaPessoaPapel: "coordenador_area",
        ajuda: "Aprova na ausência da coordenação (férias, afastamento). O Administrador também pode aprovar como substituto.",
      },
      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2, grupo: "Observações" },
    ],
  },

  responsaveis: {
    slug: "responsaveis",
    tabela: "responsaveis_compras",
    titulo: "Responsáveis por etapa",
    singular: "responsável",
    resumo: "Quem autoriza a compra e quem paga.",
    subtitulo:
      "Quem **autoriza a compra** (fonte e rubrica, cotações, aprovação final) e quem **paga**. Essas pessoas recebem os avisos e os e-mails de cada passagem do pedido nessas etapas e veem os pedidos em \"Aguardando você\". Sem responsável, vale quem tem a função **Administrativo**; sem ninguém nela, o Administrador.",
    rotulo: "etapa_nome",
    apenasEditar: true,
    colunas: [
      { key: "etapa_nome", label: "Etapa" },
      { key: "usuario_nome", label: "Responsável" },
      { key: "substituto_nome", label: "Substituto" },
    ],
    campos: [
      { name: "etapa_nome", label: "Etapa", tipo: "text", somenteLeitura: true, colSpan: 2, grupo: "Etapa" },
      {
        name: "usuario_id",
        label: "Responsável (usuário)",
        tipo: "select",
        opcoesDe: "perfis",
        grupo: "Quem recebe os avisos",
        novaPessoaPapel: "administrativo",
        ajuda: "Recebe o aviso e o e-mail de cada pedido que chega a esta etapa. Em branco, vale quem tem a função Administrativo.",
      },
      {
        name: "substituto_id",
        label: "Substituto (usuário)",
        tipo: "select",
        opcoesDe: "perfis",
        novaPessoaPapel: "administrativo",
        ajuda: "Recebe os avisos quando o responsável está suspenso ou não foi indicado.",
      },
      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2, grupo: "Observações" },
    ],
  },

  previsao_equipamentos: {
    slug: "previsao_equipamentos",
    tabela: "previsao_equipamentos",
    titulo: "Previsão de equipamentos",
    singular: "equipamento previsto",
    resumo: "O que a equipe pretende comprar, por prioridade.",
    subtitulo:
      "Equipamentos que a equipe vai precisar (aba EQ da planilha), com **prioridade de 1 a 3**. Quando a compra começar, abra um pedido de equipamento e informe o número aqui: a situação acompanha o pedido (concluído vira comprado; cancelado volta a previsto).",
    rotulo: "nome",
    colunas: [
      { key: "prioridade_nome", label: "Prioridade", largura: "sm" },
      { key: "nome", label: "Equipamento", largura: "lg" },
      { key: "laboratorio_nome", label: "Laboratório", largura: "sm" },
      { key: "quantidade", label: "Qtd", tipo: "number", alinhar: "right", largura: "xs" },
      { key: "valor_estimado", label: "Valor estimado", tipo: "currency", alinhar: "right", largura: "sm" },
      { key: "situacao_nome", label: "Situação", largura: "sm" },
      { key: "pedido_interno_id", label: "Pedido nº", tipo: "number", alinhar: "right", largura: "xs" },
    ],
    campos: [
      { name: "nome", label: "Equipamento", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação", placeholder: "Termociclador, freezer −80 °C…" },
      {
        name: "prioridade",
        label: "Prioridade",
        tipo: "select",
        obrigatorio: true,
        valorPadrao: "2",
        opcoes: [
          { value: "1", label: "1 · Alta" },
          { value: "2", label: "2 · Média" },
          { value: "3", label: "3 · Baixa" },
        ],
      },
      { name: "laboratorio_id", label: "Laboratório", tipo: "select", opcoesDe: "coordenacoes_area" },
      { name: "quantidade", label: "Quantidade", tipo: "number", min: 1, step: "1", valorPadrao: 1, grupo: "Compra" },
      { name: "valor_estimado", label: "Valor estimado (R$)", tipo: "currency", min: 0 },
      {
        name: "patrimonio_de",
        label: "Patrimônio de",
        tipo: "text",
        placeholder: "Biratã, Antonio, Márcio ou ATGC",
        ajuda: "Em nome de quem o equipamento vai entrar no patrimônio.",
      },
      {
        name: "situacao",
        label: "Situação",
        tipo: "select",
        valorPadrao: "previsto",
        opcoes: [
          { value: "previsto", label: "Previsto" },
          { value: "pedido", label: "Pedido aberto" },
          { value: "comprado", label: "Comprado" },
          { value: "descartado", label: "Descartado" },
        ],
      },
      {
        name: "pedido_interno_id",
        label: "Nº do pedido",
        rotulosAntigos: ["Nº do pedido interno"],
        tipo: "number",
        min: 1,
        step: "1",
        ajuda: "Número do pedido de equipamento aberto em Pedido (fluxo único da compra). Ao informar, a situação passa a Pedido aberto.",
      },
      { name: "justificativa", label: "Justificativa", tipo: "textarea", colSpan: 2, grupo: "Justificativa" },
      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2 },
    ],
  },

  equipamentos: {
    slug: "equipamentos",
    tabela: "equipamentos",
    titulo: "Equipamentos",
    singular: "equipamento",
    resumo: "Equipamentos do laboratório e o custo por dia.",
    subtitulo:
      "Equipamentos do laboratório. O **custo/dia** soma a depreciação pela vida útil e a manutenção, dividido pelos dias úteis do ano.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Equipamento" },
      { key: "quantidade", label: "Qtd", tipo: "number", alinhar: "right" },
      // 15/12/2026: números do patrimônio das unidades (equipamento_unidades), um por unidade
      { key: "patrimonios_texto", label: "Patrimônio", calculada: true },
      { key: "custo_unitario", label: "Custo un.", tipo: "currency", alinhar: "right" },
      { key: "vida_util_anos", label: "Vida útil (anos)", tipo: "number", alinhar: "right" },
      { key: "data_validade", label: "Validade", tipo: "date" },
      { key: "tempo_para_validade", label: "Tempo restante", calculada: true },
      { key: "custo_dia", label: "Custo/dia", tipo: "currency", alinhar: "right", calculada: true },
    ],
    campos: [
      { name: "nome", label: "Nome", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "possui", label: "Possui no laboratório", tipo: "checkbox" },

      { name: "quantidade", label: "Quantidade", tipo: "number", obrigatorio: true, min: 0, step: "1", grupo: "Aquisição e valor" },
      { name: "custo_unitario", label: "Custo unitário (R$)", tipo: "currency", obrigatorio: true, min: 0 },
      { name: "data_aquisicao", label: "Data de aquisição", tipo: "date" },
      { name: "vida_util_anos", label: "Vida útil (anos)", tipo: "number", min: 0, step: "0.5", ajuda: "Anos até o equipamento ser totalmente **depreciado**; o valor é dividido igualmente entre eles.", exemplo: "Equipamento de R$ 100.000 com vida útil de 10 anos → R$ 10.000 por ano." },
      {
        name: "data_validade",
        label: "Data de validade / fim da vida útil",
        tipo: "date",
        somenteLeitura: true,
        ajuda: "Calculada somando a **vida útil** à data de aquisição. Para mudar, altere uma das duas.",
      },

      {
        name: "percentual_manutencao_anual",
        label: "Manutenção anual (fração)",
        tipo: "number",
        min: 0,
        max: 1,
        step: "0.01",
        ajuda: "Parte do valor do equipamento gasta com manutenção por ano, em fração: **0,05 = 5%**. Em branco vale 0.",
        exemplo: "Equipamento de R$ 100.000 com 0,05 → R$ 5.000 por ano de manutenção.",
        grupo: "Manutenção",
      },
      {
        name: "manutencao_anual_fixa",
        label: "Manutenção anual fixa (R$)",
        tipo: "currency",
        min: 0,
        ajuda: "Valor anual de um contrato de manutenção. Quando preenchido, **substitui** a fração acima.",
      },
      {
        name: "custo_parceiro_por_amostra",
        label: "Custo do parceiro por amostra (R$)",
        tipo: "currency",
        min: 0,
        grupo: "Equipamento de parceiro",
        ajuda: "Para equipamento de **outra instituição** que cobra por amostra. Entra no custo de equipamento da análise (valor × peso), além da depreciação e manutenção, se houver.",
        exemplo: "Sequenciador de parceiro a R$ 35 por amostra com peso 1 → R$ 35 por amostra no custo da análise.",
      },
      { name: "custo_parceiro_estimado", label: "Valor do parceiro é estimativa", tipo: "checkbox" },
      { name: "custo_parceiro_fonte", label: "De onde veio o valor", tipo: "text", colSpan: 2, ajuda: "Proposta, e-mail ou tabela do parceiro, com data." },
    ],
  },

  insumos: {
    slug: "insumos",
    tabela: "insumos",
    titulo: "Insumos",
    singular: "insumo",
    resumo: "Reagentes e consumíveis, com embalagem e reposição.",
    subtitulo:
      "Catálogo de reagentes e consumíveis, com embalagem, fornecedor, reposição e armazenamento. O **custo unitário** é o valor da embalagem dividido pela quantidade.",
    rotulo: "especificacao",
    colunas: [
      { key: "especificacao", label: "Item", largura: "lg" },
      { key: "fabricante", label: "Marca / fabricante", largura: "sm" },
      { key: "codigo_fabricante", label: "Código do fabricante", largura: "sm" },
      { key: "unidade", label: "Unidade", largura: "xs" },
      { key: "quantidade", label: "Quantidade", tipo: "number", alinhar: "right", largura: "sm", calculada: true },
      { key: "custo_unitario", label: "Custo un.", tipo: "currency", alinhar: "right", largura: "sm", calculada: true },
      { key: "validade_lotes", label: "Validade", tipo: "date", largura: "sm", calculada: true },
      { key: "ponto_reposicao", label: "Mínimo", tipo: "number", alinhar: "right", largura: "xs" },
      { key: "laboratorio_nome", label: "Laboratório", largura: "sm", calculada: true },
      { key: "ativo", label: "Ativo", tipo: "checkbox", largura: "xs" },
    ],
    colunasXlsx: [
      { key: "especificacao", label: "Item" },
      { key: "fabricante", label: "Marca / fabricante" },
      { key: "codigo_fabricante", label: "Código do fabricante" },
      { key: "unidade", label: "Unidade da embalagem" },
      // Só vale para itens novos na importação (estoque inicial); para itens
      // existentes é informativa — entradas e baixas passam pelo Estoque.
      { key: "quantidade", label: "Quantidade (embalagens fechadas)", tipo: "number" },
      // códigos de barras do fabricante (identificadores); na importação só acrescenta
      { key: "codigos_barras", label: "Códigos de barras" },
    ],
    campos: [
      {
        name: "tipo_insumo_id",
        label: "Tipo técnico",
        tipo: "select",
        opcoesDe: "tipo_insumos",
        grupo: "Identificação",
        ajuda: "Nome padronizado que **agrupa itens equivalentes** (outra marca ou embalagem) nos cálculos e relatórios.",
        exportar: false,
      },
      // nomes da planilha de solicitação de compras (Antonio, 27/11/2026: "pode trocar o nome")
      // 15/12/2026 (relatório da Rafaela): lista fixa, sem texto livre; é a única
      // categoria do insumo e é por ela que a compra filtra
      {
        name: "nome_item",
        label: "Natureza/Rubrica",
        tipo: "select",
        opcoes: CATEGORIAS_CURTAS.map((categoria) => ({ value: categoria, label: categoria })),
        apelidosOpcoes: APELIDOS_CATEGORIA_CURTA,
        rotulosAntigos: ["Categoria curta", "Categoria"],
        ajuda: "Categoria do material, escolhida na lista. É por ela que o insumo é encontrado no pedido e nos filtros do estoque.",
        dicaImportacao: "use uma das categorias da lista",
      },
      { name: "especificacao", label: "Item", tipo: "text", obrigatorio: true, colSpan: 2, rotulosAntigos: ["Item específico / SKU", "Itens", "Especificação", "Insumo", "Produto", "Reagente", "Descrição", "Descrição do item"], ajuda: "Nome do insumo, exato (marca e apresentação). É ele que aparece no pedido, na compra, no estoque e nos **lotes**." },
      { name: "fabricante", label: "Marca / fabricante", tipo: "text", placeholder: "Qiagen, Illumina, KASVI…", rotulosAntigos: ["Marcas/código (Preferencia) para pedir no orçamento", "Marcas/código"], ajuda: "Marca de preferência para pedir no orçamento." },
      { name: "codigo_fabricante", label: "Código do fabricante", tipo: "text", placeholder: "Catálogo / part number" },
      {
        name: "sinonimos",
        label: "Sinônimos (nomes equivalentes)",
        tipo: "text",
        colSpan: 2,
        placeholder: "ponteira; tip; pipette tip",
        ajuda: "Outros nomes pelos quais a equipe procura este item, separados por ponto e vírgula. Ajudam a achar o item no pedido e evitam cadastro duplicado.",
        exportar: false,
      },
      // Sem uso demonstrado (auditoria 26/09 §3): fora do formulário; o valor gravado é preservado.
      { name: "codigo_interno", label: "Código interno", tipo: "text", oculto: true, exportar: false },

      {
        name: "custo_total_embalagem",
        label: "Valor da embalagem (R$)",
        tipo: "currency",
        obrigatorio: true,
        min: 0,
        grupo: "Embalagem e custo",
        ajuda: "Preço de uma embalagem fechada. O **custo unitário** é este valor dividido pela quantidade na embalagem. Com R$ 0, o insumo entra **sem custo** nas análises.",
        exemplo: "R$ 500 por frasco de 100 mL → R$ 5,00 por mL.",
      },
      {
        name: "quantidade_embalagem",
        label: "Quantidade na embalagem",
        tipo: "number",
        obrigatorio: true,
        min: 0.000001,
        step: "any",
        ajuda: "Quanto vem em 1 embalagem fechada, na unidade da embalagem.",
        exemplo: "Frasco de 500 mL → 500.",
      },
      // 0192 (relatório de 14/12/2026): a compra, o estoque e o termo saíam sempre como "frasco"
      {
        name: "tipo_embalagem",
        label: "Tipo de embalagem",
        tipo: "select",
        opcoes: OPCOES_TIPO_EMBALAGEM,
        ajuda: "Como a embalagem fechada é chamada: pacote, caixa, kit, frasco… Aparece no pedido, no estoque e na coluna **Unid.** do termo de referência. Sem escolher, o Kontrol escreve só \"embalagem\".",
        exemplo: "Pacote com 200 microtubos → Tipo de embalagem: Pacote; o estoque mostra \"6 pacote(s) de 200 Un\".",
        dicaImportacao: "use um dos tipos da lista",
      },
      {
        name: "unidade",
        label: "Unidade da embalagem",
        tipo: "text",
        obrigatorio: true,
        placeholder: "mL, un, reações…",
        ajuda: "Unidade em que a embalagem é vendida (mL, un, reações). A de consumo pode ser outra; o fator converte.",
      },
      {
        name: "unidade_consumo",
        label: "Unidade de consumo",
        tipo: "text",
        placeholder: "µL, reações, un, mL…",
        ajuda: "Unidade usada nas **receitas** das análises e no consumo do estoque. Se ficar vazia, vale a unidade da embalagem.",
        exemplo: "Embalagem em mL, receita em µL → unidade de consumo: µL.",
      },
      {
        name: "fator_conversao",
        label: "Fator de conversão",
        tipo: "number",
        obrigatorio: true,
        min: 0.000001,
        step: "0.000001",
        valorPadrao: 1,
        ajuda: "Quantas unidades de consumo cabem em **1 unidade da embalagem**. Use 1 quando as unidades forem iguais.",
        exemplo: "Embalagem em mL e consumo em µL → 1 mL = 1000 µL → fator **1000**.",
      },

      // 15/12/2026: um campo só de fornecedor. A lista dos cadastrados e, na mesma
      // caixa, a linha para quem ainda não é cadastrado (antes eram dois campos).
      {
        name: "fornecedor_id",
        label: "Fornecedor",
        tipo: "select",
        opcoesDe: "fornecedores",
        colSpan: 2,
        grupo: "Compra e fornecedor",
        rotulosAntigos: ["Fornecedor principal"],
        ajuda: "Escolha o fornecedor na lista. Se ele ainda não é cadastrado, escreva a empresa e o contato na linha de baixo: é a quem pedir orçamento.",
      },
      {
        name: "fornecedores_sugeridos",
        label: "Fornecedor fora da lista (empresa e contato)",
        tipo: "textarea",
        juntoDe: "fornecedor_id",
        placeholder: "Não está na lista? Empresa (e-mail ou telefone); outra empresa…",
        rotulosAntigos: ["Sugestão de fornecedores/contato", "Sugestão de Fornecedores/contato para pedir orçamento"],
      },
      { name: "fornecedor_alt_id", label: "Fornecedor alternativo", tipo: "select", opcoesDe: "fornecedores", oculto: true },
      // "Categoria de compra" (crítico, operacional, eventual) saiu do formulário,
      // dos filtros e da planilha em 15/12/2026; o que estava gravado fica no banco.
      {
        name: "controlado",
        label: "Produto controlado (só pela FUNPAR)",
        tipo: "checkbox",
        ajuda: "A ATGC não tem licença para produtos controlados (clorofórmio, acetona...). Marcado, o pedido precisa de projeto, a fonte tem que ser a FUNPAR e a compra é encaminhada à FUNPAR, nunca direta.",
      },
      {
        name: "quantidade_minima_compra",
        label: "Quantidade mínima de compra",
        tipo: "number",
        min: 0,
        ajuda: "Em embalagens fechadas.",
        exemplo: "Fornecedor só vende caixas de 5 → 5.",
      },
      {
        name: "prazo_entrega_max_dias",
        label: "Prazo de entrega máx. (dias)",
        tipo: "number",
        min: 0,
        step: "1",
        ajuda: "Prazo aceito no contrato. A previsão de reposição usa o **Prazo de entrega do fornecedor**.",
      },

      {
        name: "descricao_detalhada",
        label: "Descrição detalhada do produto",
        tipo: "textarea",
        colSpan: 2,
        grupo: "Solicitação de compras e termo de referência",
        rotulosAntigos: ["Descrição detalhada"],
        ajuda: "Vai na **Solicitação de Compras** (Ineo) e no **termo de referência** (Funpar), na especificação do material.",
      },
      {
        name: "justificativa_tr",
        label: "Justificativa (termo de referência)",
        tipo: "textarea",
        colSpan: 2,
        rotulosAntigos: ["Justificativa - Termo de Referencia", "Justificativa"],
        ajuda: "Para que o material serve. Vai na justificativa da Solicitação de Compras e na seção 2 do termo de referência.",
      },
      {
        name: "especificacoes_tr",
        label: "Quantitativo, especificações técnicas e valores referenciais de mercado",
        tipo: "textarea",
        colSpan: 2,
        rotulosAntigos: ["QUANTITATIVO / ESPECIFICAÇÕES TÉCNICAS / VALORES REFERENCIAIS DE MERCADO", "Quantitativo / especificações técnicas"],
        ajuda: "Texto da seção 3 do termo de referência. A quantidade e os valores de cada pedido vêm do próprio pedido e dos orçamentos.",
      },
      {
        name: "criterio_aceitabilidade",
        label: "Critério de aceitabilidade",
        tipo: "textarea",
        colSpan: 2,
        placeholder: "1) Prazo de entrega de até 15 dias…",
        rotulosAntigos: ["Critérios de aceitabilidade"],
        ajuda: "O que precisa ser conferido para aceitar o material (seção 7 do termo de referência).",
      },
      {
        name: "observacoes_internas",
        label: "Observações internas",
        tipo: "textarea",
        colSpan: 2,
        rotulosAntigos: ["OBSERVAÇÕES INTERNAS!"],
        ajuda: "Só para a equipe: não vai para o fornecedor nem para a instituição.",
      },

      { name: "ponto_reposicao", label: "Mínimo", tipo: "number", min: 0, rotulosAntigos: ["Ponto de reposição", "Repos."], ajuda: "Mínimo que você quer manter. Se o **disponível** mais o que já está a caminho ficar abaixo dele (ou abaixo das saídas previstas no prazo da compra), o insumo aparece como Repor e entra nas sugestões de compra.", exemplo: "Mínimo 5, disponível 2 e nada a caminho: o sistema sugere pedir 3.", grupo: "Estoque e reposição" },
      {
        name: "estoque_seguranca",
        label: "Estoque de segurança",
        tipo: "number",
        min: 0,
        ajuda: "Em embalagens fechadas. Margem para imprevistos (atraso, consumo maior). Entra no **ponto sugerido** junto com as saídas previstas durante o prazo total da compra.",
        exemplo: "Saem 0,1 frasco/dia, prazo total de 80 dias (60 de tramitação + 20 de entrega) e segurança 1 → ponto sugerido 9.",
      },
      { name: "lead_time_dias", label: "Prazo de entrega do fornecedor (dias)", tipo: "number", min: 0, step: "1", ajuda: "Dias entre o pedido chegar ao fornecedor e o material chegar ao almoxarifado. A previsão soma a **tramitação na universidade** (em Parâmetros) para **antecipar a compra**. Vazio ou zero: vale o prazo médio do fornecedor." },

      {
        name: "condicao_armazenamento",
        label: "Condição de armazenamento",
        tipo: "text",
        colSpan: 2,
        placeholder: "−20 °C, 2–8 °C, temperatura ambiente…",
        grupo: "Armazenamento",
        oculto: true,
      },
      {
        name: "laboratorio_id",
        label: "Laboratório dono",
        tipo: "select",
        opcoesDe: "coordenacoes_area",
        grupo: "Armazenamento",
        ajuda: "A que laboratório o insumo pertence (o estoque é um só). Onde cada lote está guardado fica no próprio lote (laboratório, almoxarifado geral ou almoxarifado do LGA).",
      },
      {
        name: "validade_apos_abertura_dias",
        label: "Validade após abertura (dias)",
        tipo: "number",
        min: 0,
        step: "1",
        grupo: "Armazenamento",
        ajuda: "Prazo de uso depois que a embalagem é aberta. Vale a data que **vencer primeiro**: a do lote ou a da abertura.",
        exemplo: "Aberto em 10/09 com 30 dias → usar até 10/10, mesmo que o lote vença depois.",
      },
      { name: "sds_url", label: "Ficha de segurança (URL do SDS)", tipo: "text", colSpan: 2, oculto: true },

      // Dados do primeiro lote (auditoria 26/09 §3: validade, fabricação e
      // aquisição são do lote, não do produto). Só aparecem ao criar o insumo.
      { name: "data_aquisicao", label: "Data de aquisição", tipo: "date", bloco: "estoque_inicial", rotulosAntigos: ["Data da última compra"] },
      { name: "data_fabricacao", label: "Data de fabricação", tipo: "date", bloco: "estoque_inicial" },
      {
        name: "validade_dias",
        label: "Validade após fabricação/aquisição (dias)",
        tipo: "number",
        min: 0,
        step: "1",
        bloco: "estoque_inicial",
        ajuda: "Se a data de validade ficar vazia, ela é **calculada** somando estes dias à fabricação (ou à aquisição).",
        exemplo: "Fabricado em 01/09/2026 + 180 dias → validade 28/02/2027.",
      },
      {
        name: "data_validade",
        label: "Data de validade",
        tipo: "date",
        bloco: "estoque_inicial",
        ajuda: "Data **impressa na embalagem**. Se ficar vazia, é calculada pela validade em dias.",
      },
    ],
  },

  tipo_insumos: {
    slug: "tipo_insumos",
    tabela: "tipo_insumos",
    titulo: "Tipos técnicos",
    singular: "tipo técnico",
    resumo: "Nomes padronizados que agrupam itens equivalentes.",
    subtitulo:
      "Nomes padronizados usados nos cálculos e relatórios. Cada tipo técnico **agrupa itens equivalentes** do catálogo de insumos (marcas ou embalagens diferentes).",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Tipo técnico" },
      { key: "classe", label: "Classe" },
      { key: "unidade_referencia", label: "Unidade ref." },
      { key: "finalidade", label: "Finalidade" },
      { key: "ativo", label: "Ativo", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Nome técnico", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      {
        name: "classe",
        label: "Classe",
        tipo: "select",
        opcoes: [
          { value: "reagente", label: "Reagente" },
          { value: "consumivel", label: "Consumível" },
          { value: "material", label: "Material" },
          { value: "equipamento_consumivel", label: "Consumível de equipamento" },
          { value: "servico", label: "Serviço" },
          { value: "insumo", label: "Insumo" },
        ],
      },
      { name: "ativo", label: "Ativo", tipo: "checkbox", padraoLigado: true },
      { name: "unidade_referencia", label: "Unidade de referência", tipo: "text", placeholder: "uL, mL, un, reação…" },
      { name: "finalidade", label: "Finalidade técnica", tipo: "text", colSpan: 2 },
      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2, grupo: "Governança" },
    ],
  },

  tecnicos: {
    slug: "tecnicos",
    tabela: "tecnicos",
    titulo: "Técnicos",
    singular: "técnico",
    resumo: "Equipe do laboratório e dedicação.",
    subtitulo:
      "Equipe do laboratório e sua dedicação. O **valor HH** (custo da hora × % dedicado) entra no custo das análises.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Nome" },
      { key: "processo", label: "Processo" },
      { key: "valor_mes", label: "Valor/mês", tipo: "currency", alinhar: "right" },
      { key: "horas_mes_base", label: "Horas/mês", tipo: "number", alinhar: "right" },
      { key: "percentual_dedicado", label: "% dedicado", tipo: "percent", alinhar: "right" },
      { key: "custo_hora", label: "Custo/hora", tipo: "currency", alinhar: "right", calculada: true },
      { key: "valor_hh", label: "Valor HH", tipo: "currency", alinhar: "right", calculada: true },
      { key: "ativo", label: "Ativo", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Nome", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      {
        name: "processo",
        label: "Processo",
        tipo: "select",
        opcoes: [
          { value: "Laboratório", label: "Laboratório" },
          { value: "Bioinformática", label: "Bioinformática" },
        ],
      },
      {
        name: "ativo",
        label: "Ativo",
        tipo: "checkbox",
        padraoLigado: true,
        ajuda: "Desmarque quando o técnico sair da equipe: ele deixa de entrar no **custo da hora de pessoal** das análises, e o histórico fica preservado.",
      },

      { name: "valor_mes", label: "Valor mensal (R$)", tipo: "currency", obrigatorio: true, min: 0, grupo: "Custo e dedicação" },
      { name: "horas_mes_base", label: "Horas/mês base", tipo: "number", obrigatorio: true, min: 1, ajuda: "Horas de trabalho por mês usadas para calcular o **custo da hora**.", exemplo: "44 h por semana ≈ 176 h/mês." },
      {
        name: "percentual_dedicado",
        label: "% dedicado ao laboratório",
        tipo: "percent",
        obrigatorio: true,
        min: 0,
        max: 100,
        ajuda: "Parte do tempo do técnico dedicada ao laboratório. O **valor HH** é o custo da hora multiplicado por este percentual.",
        exemplo: "R$ 8.800/mês ÷ 176 h = R$ 50/h; com 50% dedicado → valor HH de R$ 25.",
      },
    ],
  },

  // 0188: fontes de pagamento em lista (Antonio, 27/11/2026); o financeiro escolhe uma ao aprovar
  fontes_pagamento: {
    slug: "fontes_pagamento",
    tabela: "fontes_recurso",
    titulo: "Fontes de pagamento",
    singular: "fonte de pagamento",
    novo: "Nova fonte de pagamento",
    resumo: "Ineo, Funpar, ATGC, CNPq e outras.",
    subtitulo:
      "De onde sai o dinheiro de cada compra. O **financeiro escolhe a fonte ao aprovar** o pedido. A fonte diz também o modelo do documento: Ineo (projeto Piraupiá) sai na **Solicitação de Compras**; Funpar (projetos Petrobras) no **Termo de Referência**. Fonte que não se usa mais: desmarque “Ativa” em vez de excluir.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Fonte" },
      { key: "descricao", label: "Descrição", largura: "lg" },
      { key: "modelo_documento_nome", label: "Documento" },
      { key: "ativo", label: "Ativa", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Nome da fonte", tipo: "text", obrigatorio: true, grupo: "Identificação", placeholder: "Ex.: Ineo" },
      { name: "ativo", label: "Ativa", tipo: "checkbox", padraoLigado: true },
      { name: "descricao", label: "Descrição", tipo: "text", colSpan: 2, placeholder: "Instituição ou projeto que paga" },
      {
        name: "modelo_documento",
        label: "Modelo do documento",
        tipo: "select",
        grupo: "Documento da compra",
        opcoes: [
          { value: "solicitacao_compras", label: "Solicitação de Compras (Ineo)" },
          { value: "termo_referencia", label: "Termo de Referência (Funpar)" },
        ],
        ajuda: "O documento que o Kontrol gera no fim da aprovação. Sem modelo, por enquanto não há documento (ATGC e CNPq).",
      },
      { name: "ordem", label: "Ordem na lista", tipo: "number", min: 0, step: "1", valorPadrao: 100 },
    ],
  },

  fornecedores: {
    slug: "fornecedores",
    tabela: "fornecedores",
    titulo: "Fornecedores",
    singular: "fornecedor",
    resumo: "Empresas que vendem ao laboratório.",
    subtitulo:
      "Empresas que vendem ao laboratório, com dados fiscais, contato e prazos. Usados nos insumos, nas compras e no prazo para **repor**.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Fornecedor" },
      { key: "cnpj", label: "CNPJ" },
      { key: "email", label: "E-mail" },
      { key: "telefone", label: "Telefone" },
      { key: "prazo_medio_dias", label: "Prazo médio (dias)", tipo: "number", alinhar: "right" },
      { key: "ativo", label: "Ativo", tipo: "checkbox" },
    ],
    campos: [
      { name: "nome", label: "Razão social / nome", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "cnpj", label: "CNPJ", tipo: "text", placeholder: "00.000.000/0000-00" },
      { name: "ativo", label: "Ativo", tipo: "checkbox", padraoLigado: true },

      { name: "contato", label: "Vendedor / representante", tipo: "text", colSpan: 2, grupo: "Contato" },
      { name: "email", label: "E-mail", tipo: "text" },
      { name: "telefone", label: "Telefone", tipo: "text" },
      { name: "site", label: "Site", tipo: "text", colSpan: 2, oculto: true },

      { name: "endereco", label: "Endereço", tipo: "text", colSpan: 2, grupo: "Endereço" },

      { name: "catalogo_padrao", label: "Catálogo padrão", tipo: "text", grupo: "Compras e prazos", oculto: true },
      { name: "prazo_medio_dias", label: "Prazo médio (dias)", tipo: "number", min: 0, ajuda: "Tempo usual entre o pedido e a entrega. Vale para os insumos deste fornecedor sem prazo próprio. A previsão soma a tramitação na universidade." },
      { name: "prazo_max_dias", label: "Prazo máximo (dias)", tipo: "number", min: 0, oculto: true },

      { name: "observacoes", label: "Observações", tipo: "textarea", colSpan: 2, grupo: "Observações" },
    ],
  },

  locais: {
    slug: "locais",
    tabela: "locais",
    titulo: "Locais",
    singular: "local",
    resumo: "Onde o material fica guardado.",
    subtitulo:
      "Onde o material fica guardado: prédio, sala, freezer, geladeira, gaveta, caixa ou posição. Usados no **inventário** e na localização dos lotes.",
    rotulo: "nome",
    colunas: [
      { key: "nome", label: "Local" },
      { key: "tipo", label: "Tipo" },
      { key: "parent_nome", label: "Dentro de" },
      { key: "condicao_armazenamento", label: "Condição" },
    ],
    campos: [
      { name: "nome", label: "Nome do local", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      {
        name: "tipo",
        label: "Tipo",
        tipo: "select",
        opcoes: [
          { value: "predio", label: "Prédio" },
          { value: "laboratorio", label: "Laboratório" },
          { value: "almoxarifado", label: "Almoxarifado" },
          { value: "sala", label: "Sala" },
          { value: "freezer", label: "Freezer" },
          { value: "geladeira", label: "Geladeira" },
          { value: "armario", label: "Armário" },
          { value: "gaveta", label: "Gaveta" },
          { value: "caixa", label: "Caixa" },
          { value: "rack", label: "Rack" },
          { value: "posicao", label: "Posição" },
        ],
      },
      {
        name: "condicao_armazenamento",
        label: "Condição de armazenamento",
        tipo: "text",
        placeholder: "−20 °C, 2–8 °C, ambiente…",
      },
      {
        name: "parent_id",
        label: "Fica dentro de",
        tipo: "select",
        opcoesDe: "locais",
        ajuda: "Local maior que contém este (ex.: a gaveta fica dentro do armário). Deixe vazio para um local de primeiro nível.",
      },
    ],
  },

  overhead: {
    slug: "overhead",
    tabela: "overhead",
    titulo: "Overhead",
    singular: "item de overhead",
    resumo: "Custos fixos mensais do laboratório.",
    subtitulo:
      "Custos fixos mensais (aluguel, energia, incubação UFPR…) rateados por **hora de bancada**. A taxa de incubação em % da proposta fica em Parâmetros de custeio.",
    rotulo: "item",
    colunas: [
      { key: "item", label: "Item" },
      { key: "custo_mensal", label: "Custo/mês", tipo: "currency", alinhar: "right" },
      { key: "percentual_compensada", label: "% compensada", tipo: "percent", alinhar: "right" },
      { key: "horas_bancada_mes", label: "Horas bancada/mês", tipo: "number", alinhar: "right" },
      { key: "custo_hora_bancada", label: "Custo/hora", tipo: "currency", alinhar: "right", calculada: true },
    ],
    campos: [
      { name: "item", label: "Item", tipo: "text", obrigatorio: true, colSpan: 2, grupo: "Identificação" },
      { name: "custo_mensal", label: "Custo mensal (R$)", tipo: "currency", obrigatorio: true, min: 0, grupo: "Rateio" },
      {
        name: "percentual_compensada",
        label: "% compensada",
        tipo: "percent",
        obrigatorio: true,
        min: 0,
        max: 100,
        ajuda: "Parte deste custo que é **repassada às análises**. O restante não entra no preço.",
        exemplo: "Aluguel de R$ 5.000 com 50% → R$ 2.500 entram no rateio.",
      },
      {
        name: "horas_bancada_mes",
        label: "Horas de bancada/mês",
        tipo: "number",
        obrigatorio: true,
        min: 1,
        ajuda: "Horas de uso da bancada por mês. A parte compensada é **dividida por estas horas** para dar o custo/hora.",
        exemplo: "R$ 2.500 ÷ 450 h ≈ R$ 5,56 por hora de bancada.",
      },
    ],
  },
};

export const ORDEM_CADASTROS = [
  "projetos",
  "coordenacoes",
  "responsaveis",
  "clientes",
  "tipo_insumos",
  "insumos",
  "equipamentos",
  "previsao_equipamentos",
  "fornecedores",
  "fontes_pagamento",
  "tecnicos",
  "locais",
  "overhead",
] as const;

/**
 * Ordem da importação por planilha: cada aba vem depois das que ela referencia
 * (fornecedor e tipo técnico antes de insumo; cliente antes de projeto), para
 * que registros novos da mesma planilha já existam quando forem citados.
 */
export const ORDEM_IMPORTACAO = [
  "clientes",
  "fornecedores",
  "tipo_insumos",
  "locais",
  "projetos",
  "insumos",
  "equipamentos",
  "tecnicos",
  "overhead",
] as const;

export function getCadastrosParaImportacao(): CadastroConfig[] {
  const vistos = new Set<string>(ORDEM_IMPORTACAO);
  return [
    ...ORDEM_IMPORTACAO.map((slug) => CADASTROS[slug]).filter(Boolean),
    // linhas fixas (apenasEditar) não entram pela planilha
    ...Object.values(CADASTROS).filter((cadastro) => !vistos.has(cadastro.slug) && !cadastro.apenasEditar),
  ];
}

export function getCadastrosOrdenados(): CadastroConfig[] {
  const slugsOrdenados = new Set<string>(ORDEM_CADASTROS);
  const cadastrosOrdenados = ORDEM_CADASTROS.map((slug) => CADASTROS[slug]).filter(
    Boolean,
  );
  const cadastrosRestantes = Object.values(CADASTROS).filter(
    (cadastro) => !slugsOrdenados.has(cadastro.slug),
  );

  return [...cadastrosOrdenados, ...cadastrosRestantes];
}
