import { createHash } from "node:crypto";
import { decideDisputaReserva, defaultPermissionsForRole, papelAlcanca } from "@/lib/auth/permissions";

type Row = Record<string, unknown>;
type Store = Record<string, Row[]>;

const HISTORICAL_ANALISES: Row[] = [
  {
    codigo: "Eletrof_vir_hem",
    nome: "Eletroforese hemolinfa",
    nome_simplificado: "Eletroforese hemolinfa",
    descricao: "Gel para hemolinfa",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "Eletrof_vir_tec",
    nome: "Eletroforese tecido",
    nome_simplificado: "Eletroforese tecido",
    descricao: "Gel para tecido",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "Illumina_16S_AC",
    nome: "16S alta cobertura",
    nome_simplificado: "16S alta cobertura",
    descricao: "Sequenciamento focado em microbioma, com alta cobertura",
    status: "Ativo - oferecivel; manter alta cobertura",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "Illumina_Sh",
    nome: "Shotgun",
    nome_simplificado: "Shotgun",
    descricao: "Sequenciamento shotgun, com qualquer marcador",
    status: "Ativo - TODO tecnico: revisar quantificacao de insumos",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "Illumina_Sh_qPCR",
    nome: "Shotgun com qPCR",
    nome_simplificado: "Shotgun com qPCR",
    descricao: "Shotgun substituindo algumas etapas por qPCR para otimizacao de tempo e custo",
    status: "Experimental - em avaliacao; nao oferecer em orcamentos",
    ativo: false,
    ofertavel: false,
  },
  {
    codigo: "RTqPCR_RNA_virus_H",
    nome: "RT-qPCR virus hemolinfa",
    nome_simplificado: "RT-qPCR virus hemolinfa",
    descricao: "PCR em tempo real de virus 1",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "RTqPCR_RNA_virus_T",
    nome: "RT-qPCR virus tecidos",
    nome_simplificado: "RT-qPCR virus tecidos",
    descricao: "PCR em tempo real de virus 2",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "Sanger",
    nome: "Sanger",
    nome_simplificado: "Sanger",
    descricao: "Sequenciamento Sanger",
    status: "Ativo - ainda pode ser oferecido",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "qPCR_F",
    nome: "qPCR com filtracao",
    nome_simplificado: "qPCR com filtracao",
    descricao: "PCR em tempo real com filtracao",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
  {
    codigo: "qPCR_SF",
    nome: "qPCR sem filtracao",
    nome_simplificado: "qPCR sem filtracao",
    descricao: "PCR em tempo real sem filtracao",
    status: "Ativo - ainda e feito",
    ativo: true,
    ofertavel: true,
  },
];

const HISTORICAL_ANALISE_CODES = HISTORICAL_ANALISES.map((analise) => String(analise.codigo));

const MOCK_PERMISSOES_CATEGORIAS = [
  {
    papel: "laboratorio",
    permissoes: {
      "orcamentos.visualizar": true,
      "orcamentos.criar_editar": true,
      "compras.solicitar": true,
      "estoque.movimentar": true,
      "analises.ver": true,
      "insumos.ver": true,
      "custeio.ver": true,
      "estoque.ver": true,
      "planejamento.ver": true,
      "pedido.ver": true,
      "pedido.criar": true,
      "compras.ver": true,
      "recebimento.ver": true,
      "projetos.ver": true,
      "cadastros.ver": true,
      "tecnicos.salario.ver": false,
      // 0137: Laboratório (antigo técnico) não faz orçamento; não vê valores de pessoal.
      "orcamentos.pessoal": false,
    },
  },
  {
    papel: "coordenador",
    permissoes: {
      "orcamentos.visualizar": true,
      "orcamentos.criar_editar": true,
      "orcamentos.emitir": true,
      "compras.solicitar": true,
      "compras.aprovar": true,
      "estoque.movimentar": true,
      "cadastros.editar": true,
      "analises.ver": true,
      "analises.editar": true,
      "insumos.ver": true,
      "insumos.editar": true,
      "custeio.ver": true,
      "estoque.ver": true,
      "estoque.lote.aceitar": true,
      "planejamento.ver": true,
      "planejamento.editar": true,
      "pedido.ver": true,
      "pedido.criar": true,
      "pedido.aprovar": true,
      "compras.ver": true,
      "compras.receber": true,
      "recebimento.ver": true,
      "recebimento.registrar": true,
      "projetos.ver": true,
      "projetos.editar": true,
      "cadastros.ver": true,
      "tecnicos.salario.ver": false,
      // 0137: quem faz orçamento vê e lança valores de pessoal.
      "orcamentos.pessoal": true,
    },
  },
  {
    papel: "supervisor",
    permissoes: {
      "orcamentos.visualizar": true,
      "orcamentos.criar_editar": true,
      "orcamentos.emitir": true,
      "orcamentos.cancelar": true,
      "compras.solicitar": true,
      "compras.aprovar": true,
      "estoque.movimentar": true,
      "estoque.descartar_bloquear": true,
      "cadastros.editar": true,
      "auditoria.visualizar": true,
      "analises.ver": true,
      "analises.editar": true,
      "insumos.ver": true,
      "insumos.editar": true,
      "custeio.ver": true,
      "estoque.ver": true,
      "estoque.lote.aceitar": true,
      "estoque.lote.gerir": true,
      "planejamento.ver": true,
      "planejamento.editar": true,
      "pedido.ver": true,
      "pedido.criar": true,
      "pedido.aprovar": true,
      "compras.ver": true,
      "compras.receber": true,
      "compras.cancelar": true,
      "recebimento.ver": true,
      "recebimento.registrar": true,
      "orcamento.parametros.editar": true,
      // padrão real do Supervisor (antigo Gestor) (permissions.ts): mantém modelos e o catálogo de custos
      "orcamentos.modelos": true,
      "projetos.ver": true,
      "projetos.editar": true,
      "cadastros.ver": true,
      "tecnicos.salario.ver": false,
      "orcamentos.pessoal": true,
      "configuracoes.ver": true,
    },
  },
  {
    papel: "admin",
    permissoes: {
      "orcamentos.visualizar": true,
      "orcamentos.criar_editar": true,
      "orcamentos.emitir": true,
      "orcamentos.cancelar": true,
      "compras.solicitar": true,
      "compras.aprovar": true,
      "estoque.movimentar": true,
      "estoque.descartar_bloquear": true,
      "cadastros.editar": true,
      "usuarios.gerenciar": true,
      "auditoria.visualizar": true,
      "analises.ver": true,
      "analises.editar": true,
      "insumos.ver": true,
      "insumos.editar": true,
      "custeio.ver": true,
      "estoque.ver": true,
      "estoque.lote.aceitar": true,
      "estoque.lote.gerir": true,
      "planejamento.ver": true,
      "planejamento.editar": true,
      "pedido.ver": true,
      "pedido.criar": true,
      "pedido.aprovar": true,
      "compras.ver": true,
      "compras.receber": true,
      "compras.cancelar": true,
      "recebimento.ver": true,
      "recebimento.registrar": true,
      "orcamento.parametros.editar": true,
      "projetos.ver": true,
      "projetos.editar": true,
      "cadastros.ver": true,
      "tecnicos.salario.ver": true,
      "backups.gerenciar": true,
      "privilegios.gerenciar": true,
      "configuracoes.ver": true,
    },
  },
  // 0180: Administrativo nasce com a mesma marcação da migration
  {
    papel: "administrativo",
    permissoes: Object.fromEntries(defaultPermissionsForRole("administrativo").map((chave) => [chave, true])),
  },
];

const baseStore = (): Store => {
  const insumos = HISTORICAL_ANALISE_CODES.map((codigo, index) => ({
    id: index + 1,
    especificacao: `Insumo mock ${codigo}`,
    custo_unitario: 20 + index,
    unidade: "un",
    unidade_consumo: "un",
    fator_conversao: 1,
    ativo: true,
  }));
  const custosEstoque = insumos.map((insumo) => ({
    insumo_id: insumo.id,
    custo_padrao: insumo.custo_unitario,
    custo_medio_ponderado: null,
    unidade_estoque: insumo.unidade,
    unidade_consumo: insumo.unidade_consumo,
    fator_conversao: insumo.fator_conversao,
    custo_origem: insumo.custo_unitario,
    custo_normalizado: insumo.custo_unitario / insumo.fator_conversao,
    fonte_custo: "custo_padrao",
    referencia_custo: `insumos:${insumo.id}`,
  }));
  const seed: Store = {
  orcamentos: [
    {
      id: 1,
      tipo: "analises",
      cliente_nome: "Cliente Demo",
      cliente_id: null,
      cliente_cnpj: null,
      cliente_endereco: null,
      cliente_contato: null,
      data_orcamento: "2026-06-14",
      validade_dias: 30,
      responsavel: "Kontrol",
      observacoes: null,
      status: "rascunho",
      projeto_id: null,
      criado_em: "2026-06-14T10:00:00.000Z",
    },
  ],
  orcamento_itens: [
    {
      id: 1,
      orcamento_id: 1,
      codigo_analise: "Illumina_16S_AC",
      n_amostras: 12,
      custo_unitario: 45,
      preco_unitario: 90,
    },
  ],
  orcamento_projetos: [],
  orcamento_final_versoes: [],
  orcamento_respostas_cliente: [],
  eventos_status: [],
  orcamento_projeto_analises: [],
  orcamento_projeto_custos: [],
  orcamento_projeto_catalogo: [],
  demanda_analises: [],
  demanda_grupos_amostras: [],
  projetos: [
    // 2.5.1: datas para a linha do tempo do painel de Projetos
    { id: 1, nome: "Projeto E2E", status: "ativo", data_inicio: "2026-03-01", data_fim: "2027-02-28" },
    // 1.7.2: projeto com coordenador ativo, para o pedido que espera aprovação
    { id: 2, nome: "Projeto com coordenação E2E", coordenador_id: "00000000-0000-4000-8000-0000000000c1", coordenador_nome: "Coordenação E2E", status: "proposto", data_inicio: "2026-11-01", data_fim: "2027-06-30" },
    // 2.0.2: sem coordenador, com o nome de uma pessoa pré-aprovada escrito em Responsável técnico
    { id: 3, nome: "Projeto com nome escrito E2E", responsavel: "Pré-aprovada E2E", status: "ativo" },
  ],
  // 2.5.1: proposta aprovada em vigor do Projeto E2E (custo previsto do painel)
  v_proposta_aprovada_vigente: [
    { versao_id: 9001, projeto_id: 1, total_final: 1800, total_laboratorio_custo: 300, total_projeto_custo: 250 },
  ],
  // 0176: pedido validado depois do prazo do dia 10, no ciclo seguinte (travado)
  pedidos_internos: [
    {
      id: 501,
      titulo: "Reagente do ciclo seguinte E2E",
      status: "validado",
      solicitante: "e2e@example.com",
      projeto_id: 1,
      natureza: "material_consumo_geral",
      objetivo: "projeto",
      tipo_demanda: "laboratorio",
      justificativa: "Reposição para as coletas do próximo mês.",
      urgencia: "normal",
      urgencia_justificativa: null,
      ciclo_pagamento: "2099-12-01",
      data_necessidade: null,
      modalidade_compra: null,
      area_id: null,
      aprovacao_area_em: null,
      pedido_compra_id: null,
      criado_em: "2026-11-12T13:00:00.000Z",
      atualizado_em: "2026-11-12T14:00:00.000Z",
      // quadro de aprovações (27/11/2026): a tabela embutida vem escrita na linha
      pedidos_internos_aprovacoes: [
        { etapa: "Lista de materiais", decisao: "registrado", responsavel: "e2e@example.com", comentario: null, status_origem: "rascunho", criado_em: "2026-11-12T13:10:00.000Z" },
        { etapa: "Validação das especificações técnicas", decisao: "aprovado", responsavel: "admin@example.com", comentario: "Informações de modelo, volume e quantidade confirmadas.", status_origem: "em_validacao", criado_em: "2026-11-12T14:00:00.000Z" },
      ],
    },
    // 1.7.2: pedido enviado, esperando a aprovação do coordenador do projeto
    {
      id: 502,
      titulo: "Primers para aprovar E2E",
      status: "em_validacao",
      solicitante: "e2e@example.com",
      projeto_id: 2,
      natureza: "material_consumo_geral",
      objetivo: "projeto",
      tipo_demanda: "laboratorio",
      justificativa: "Primers para as análises do projeto.",
      urgencia: "normal",
      urgencia_justificativa: null,
      ciclo_pagamento: null,
      data_necessidade: null,
      modalidade_compra: null,
      area_id: null,
      aprovacao_area_em: null,
      pedido_compra_id: null,
      criado_em: "2026-11-12T15:00:00.000Z",
      atualizado_em: "2026-11-12T15:30:00.000Z",
    },
    // 1.8.2: pedido concluído com item recebido, para a confirmação do estorno
    {
      id: 503,
      titulo: "Luvas já recebidas E2E",
      status: "compra_concluida",
      solicitante: "e2e@example.com",
      projeto_id: 1,
      natureza: "material_consumo_geral",
      objetivo: "projeto",
      tipo_demanda: "laboratorio_campo",
      justificativa: "Luvas para as coletas.",
      urgencia: "normal",
      urgencia_justificativa: null,
      ciclo_pagamento: null,
      data_necessidade: null,
      modalidade_compra: null,
      area_id: null,
      aprovacao_area_em: null,
      pedido_compra_id: null,
      criado_em: "2026-10-01T13:00:00.000Z",
      atualizado_em: "2026-10-20T14:00:00.000Z",
    },
    // 2.1.7: pedido aprovado que virou compra, já enviada ao fornecedor (chegada única)
    {
      id: 504,
      titulo: "Mix PCR da compra E2E",
      status: "aprovado_para_compra",
      solicitante: "e2e@example.com",
      projeto_id: 1,
      natureza: "material_consumo_geral",
      objetivo: "projeto",
      tipo_demanda: "laboratorio",
      justificativa: "Mix para as corridas do projeto.",
      urgencia: "normal",
      urgencia_justificativa: null,
      ciclo_pagamento: null,
      data_necessidade: null,
      modalidade_compra: null,
      area_id: null,
      aprovacao_area_em: null,
      pedido_compra_id: 9401,
      // o mock não resolve junções: a compra ligada vem junto
      pedidos_compra: {
        id: 9401,
        status: "enviado",
        fornecedor_id: 71,
        data_prevista_entrega: "2099-12-01",
        fornecedores: { nome: "Fornecedor E2E" },
      },
      criado_em: "2026-11-03T13:00:00.000Z",
      atualizado_em: "2026-11-14T14:00:00.000Z",
    },
    // 2.1.9: compra pela Fundação, aprovada junto com o pedido e ainda sem fornecedor
    // (o orçamento escolhido trouxe só o nome digitado); um item chegou em parte
    {
      id: 505,
      titulo: "Kit de extração pela Fundação E2E",
      status: "encaminhado_instituicao",
      solicitante: "e2e@example.com",
      projeto_id: 1,
      natureza: "material_consumo_geral",
      objetivo: "projeto",
      tipo_demanda: "laboratorio",
      justificativa: "Kits para as extrações do projeto.",
      urgencia: "normal",
      urgencia_justificativa: null,
      ciclo_pagamento: null,
      data_necessidade: null,
      modalidade_compra: "fundacao",
      instituicao_destino: "FUNPAR",
      area_id: null,
      aprovacao_area_em: null,
      pedido_compra_id: 9403,
      pedidos_compra: { id: 9403, status: "aprovado", fornecedor_id: null, data_prevista_entrega: null, fornecedores: null },
      criado_em: "2026-11-06T13:00:00.000Z",
      atualizado_em: "2026-11-15T14:00:00.000Z",
    },
  ],
  // 2.1.9: orçamentos do pedido 505; o escolhido tem só o nome digitado, igual ao de um fornecedor cadastrado
  pedidos_internos_cotacoes: [
    { id: 50501, pedido_interno_id: 505, fornecedor_id: null, fornecedor_nome: "fornecedor e2e", valor_total: 400, prazo_entrega_dias: 10, validade: null, condicoes: null, anexo_id: null, escolhida: true, escolhida_por: "admin@example.com", escolhida_em: "2026-11-10T13:00:00.000Z", justificativa_escolha: null, registrada_por: "admin@example.com", registrada_em: "2026-11-09T13:00:00.000Z" },
    { id: 50502, pedido_interno_id: 505, fornecedor_id: null, fornecedor_nome: "Distribuidora B E2E", valor_total: 450, prazo_entrega_dias: null, validade: null, condicoes: null, anexo_id: null, escolhida: false, escolhida_por: null, escolhida_em: null, justificativa_escolha: null, registrada_por: "admin@example.com", registrada_em: "2026-11-09T13:05:00.000Z" },
    { id: 50503, pedido_interno_id: 505, fornecedor_id: null, fornecedor_nome: "Distribuidora C E2E", valor_total: 500, prazo_entrega_dias: null, validade: null, condicoes: null, anexo_id: null, escolhida: false, escolhida_por: null, escolhida_em: null, justificativa_escolha: null, registrada_por: "admin@example.com", registrada_em: "2026-11-09T13:10:00.000Z" },
  ],
  fornecedores: [
    { id: 71, nome: "Fornecedor E2E", ativo: true, prazo_medio_dias: 15 },
    { id: 72, nome: "Fornecedor da pendência E2E", ativo: true, prazo_medio_dias: null },
  ],
  // item da compra 9401, que atende o item 5041 do pedido 504
  pedidos_compra_itens: [
    {
      id: 94011,
      pedido_id: 9401,
      pedido_interno_item_id: 5041,
      insumo_id: 1,
      quantidade: 3,
      quantidade_recebida: 0,
      quantidade_em: "unidade",
      conteudo_embalagem: null,
      custo_unitario_estimado: 22,
      lote_id: null,
      insumos: { especificacao: "Mix PCR", unidade: "uL", codigo_fabricante: null, custo_unitario: 20, quantidade_embalagem: 500 },
      pedidos_compra: { id: 9401, status: "enviado", fornecedores: { nome: "Fornecedor E2E" } },
      pedidos_internos_itens: { pedido_interno_id: 504, fornecedor_sugerido: null },
    },
    // 2.1.9: item da compra 9403 (pedido 505), recebido em parte
    {
      id: 94031,
      pedido_id: 9403,
      pedido_interno_item_id: 5051,
      insumo_id: 1,
      quantidade: 4,
      quantidade_recebida: 1,
      quantidade_em: "unidade",
      conteudo_embalagem: null,
      lote_id: null,
      insumos: { especificacao: "Mix PCR", unidade: "uL", codigo_fabricante: null, custo_unitario: 20, quantidade_embalagem: null },
      // 0205: a chegada desta parte mudou o preço do cadastro
      pedidos_compra_item_recebimentos: [
        {
          id: 940311, lote_id: 1, quantidade: 1, codigo_lote: "L-9403", validade: null, responsavel: "Admin E2E",
          recebido_em: "2026-11-11T13:00:00.000Z", estornado_em: null,
          preco_cadastro_anterior: { custo_unitario: 18, custo_total_embalagem: null },
          preco_cadastro_novo: { custo_unitario: 20, custo_total_embalagem: null },
        },
      ],
      pedidos_compra: { id: 9403, status: "aprovado", fornecedores: null },
      pedidos_internos_itens: { pedido_interno_id: 505, fornecedor_sugerido: null },
    },
    // 2.1.8: nova compra de uma pendência; não nasceu de pedido e entra na mesma fila de Recebimento
    {
      id: 94021,
      pedido_id: 9402,
      pedido_interno_item_id: null,
      insumo_id: 1,
      quantidade: 4,
      quantidade_recebida: 1,
      quantidade_em: "embalagem",
      conteudo_embalagem: 500,
      custo_unitario_estimado: 10000,
      lote_id: null,
      insumos: { especificacao: "Mix PCR", unidade: "uL", codigo_fabricante: null, custo_unitario: 20, quantidade_embalagem: 500 },
      pedidos_compra: {
        id: 9402,
        status: "aprovado",
        projeto: "Projeto E2E",
        compra_origem_id: 9400,
        fornecedores: { nome: "Fornecedor da pendência E2E" },
      },
    },
  ],
  pedidos_internos_itens: [
    // 2.1.7: item de pedido que virou compra já enviada; a chegada é registrada na própria linha
    {
      id: 5041,
      pedido_interno_id: 504,
      tipo: "material",
      especificacao: "Mix PCR",
      insumo_id: 1,
      insumos: { especificacao: "Mix PCR", unidade: "uL", controlado: false, codigo_fabricante: null },
      // o mock não resolve junções: o pedido vem junto para a fila de Chegadas
      pedidos_internos: {
        id: 504,
        titulo: "Mix PCR da compra E2E",
        status: "aprovado_para_compra",
        pedido_compra_id: 9401,
        projetos: { nome: "Projeto E2E" },
      },
      quantidade: 3,
      unidade: "uL",
      orcamento_previo: 50,
      recebido_em: null,
    },
    // 2.1.9: item do pedido 505 (compra pela Fundação), recebido em parte
    {
      id: 5051,
      pedido_interno_id: 505,
      tipo: "material",
      especificacao: "Kit de extração",
      insumo_id: 1,
      insumos: { especificacao: "Mix PCR", unidade: "uL", controlado: false, codigo_fabricante: null },
      pedidos_internos: {
        id: 505,
        titulo: "Kit de extração pela Fundação E2E",
        status: "encaminhado_instituicao",
        pedido_compra_id: 9403,
        projetos: { nome: "Projeto E2E" },
      },
      quantidade: 4,
      quantidade_recebida: 1,
      unidade: "uL",
      orcamento_previo: 100,
      recebido_em: null,
    },
    {
      id: 5011,
      pedido_interno_id: 501,
      tipo: "material",
      especificacao: "Etanol absoluto 1 L",
      // 1.8.9: item ligado a um insumo do cadastro, para a ficha do insumo mostrar o pedido (F5)
      insumo_id: 900,
      // o mock não resolve junções: o insumo ligado vem junto (código do fabricante)
      insumos: { especificacao: "Kit extração E2E", unidade: "kit", controlado: false, codigo_fabricante: "KX-900" },
      quantidade: 2,
      unidade: "un",
      orcamento_previo: 80,
      recebido_em: null,
    },
    {
      id: 5021,
      pedido_interno_id: 502,
      tipo: "material",
      especificacao: "Primer COI 25 nmol",
      quantidade: 4,
      unidade: "un",
      orcamento_previo: 120,
      recebido_em: null,
    },
    {
      id: 5031,
      pedido_interno_id: 503,
      tipo: "material",
      especificacao: "Luva nitrílica M",
      quantidade: 10,
      unidade: "cx",
      orcamento_previo: 45,
      quantidade_recebida: 10,
      recebido_em: "2026-10-15T12:00:00.000Z",
      recebido_por: "Recebimento E2E",
    },
  ],
  clientes: [{ id: 1, nome: "Cliente Cadastrado", ativo: true }],
  // Documento da proposta (0135)
  empresas_emissoras: [
    { id: 1, codigo: "ATGC", nome_legal: "ATGC Genética Ambiental Ltda.", cnpj: null, endereco: null, telefone: null, email: null, site: null },
    { id: 2, codigo: "GIA", nome_legal: "Grupo Integrado de Aquicultura e Estudos Ambientais", cnpj: null, endereco: null, telefone: null, email: null, site: null },
  ],
  // 0204: quem assina a proposta
  proposta_signatarios: [
    { id: 1, nome: "Assinante E2E", cargo: "Responsável pelo laboratório", registro: "CRBio 00000/07-D", ordem: 1, ativo: true },
    { id: 2, nome: "Assinante sem cargo E2E", cargo: null, registro: null, ordem: 2, ativo: true },
    { id: 3, nome: "Assinante fora da lista E2E", cargo: null, registro: null, ordem: 3, ativo: false },
  ],
  proposta_secoes_padrao: ["ATGC", "GIA"].flatMap((empresa, i) => [
    { id: 10 + i * 2, empresa_codigo: empresa, chave: "prazos", titulo: "Prazos e entregas", ordem: 10, ativo: true,
      texto: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Relatório técnico no prazo técnico informado." }] }] } },
    { id: 11 + i * 2, empresa_codigo: empresa, chave: "condicoes", titulo: "Condições comerciais", ordem: 30, ativo: true,
      texto: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Pagamento conforme combinado." }] }] } },
  ]),
  analises: HISTORICAL_ANALISES,
  insumos: [
    ...insumos,
    {
      id: 900,
      especificacao: "Kit extração E2E",
      fabricante: "Fabricante E2E",
      codigo_fabricante: "KX-900",
      custo_unitario: 100,
      unidade: "kit",
      unidade_consumo: "kit",
      fator_conversao: 1,
      ativo: true,
    },
  ],
  etapas: HISTORICAL_ANALISE_CODES.map((codigo) => ({
    codigo_analise: codigo,
    nome_etapa: "Preparo",
    nome_atividade: codigo.includes("qPCR") ? "qPCR" : "Rotina laboratorial",
    execucoes_por_dia: 1,
    amostras_por_execucao: 12,
    tempo_maquina_h: 1,
    tempo_bancada_h: 2,
    escopo_operacional: "laboratorio",
  })),
  equipamentos: [{
    id: 1,
    nome: "Equipamento mock",
    quantidade: 1,
    custo_unitario: 30,
    vida_util_anos: 5,
    percentual_manutencao_anual: 0.05,
    manutencao_anual_fixa: 0,
    custo_hora: 30,
    ativo: true,
  }],
  equipamento_analise: HISTORICAL_ANALISE_CODES.map((codigo) => ({
    codigo_analise: codigo,
    equipamento_id: 1,
    peso_alocacao: 1,
    tempo_horas: 1,
    equipamentos: { custo_hora: 30 },
  })),
  tecnicos: [],
  // 0% compensado: aparece no cadastro sem mexer no custo das demais fixtures
  overhead: [
    { id: 1, item: "Aluguel E2E", custo_mensal: 4500, percentual_compensada: 0, horas_bancada_mes: 450 },
    { id: 2, item: "Energia E2E", custo_mensal: 450, percentual_compensada: 0, horas_bancada_mes: 450 },
  ],
  insumo_analise: [
    ...HISTORICAL_ANALISE_CODES.map((codigo, index) => ({
      id: 9001 + index,
      codigo_analise: codigo,
      nome_etapa: "Preparo",
      nome_atividade: codigo.includes("qPCR") ? "qPCR" : "Rotina laboratorial",
      especificacao_insumo: `Insumo mock ${codigo}`,
      unidade: "un",
      // Sanger tem uma alternativa mais barata (0159); a mais cara continua orçada.
      grupo_escolha: codigo === "Sanger" ? "kit_sanger" : null,
      alternativa_situacao: null,
      quantidade_por_amostra: 1,
      // o sequenciamento Shotgun gasta o kit por corrida: é onde a corrida incompleta pesa
      modo_cobranca: codigo === "Illumina_Sh" ? "por_execucao" : "por_amostra",
      insumo_id: insumos[index].id,
      insumos: { custo_unitario: insumos[index].custo_unitario },
    })),
    {
      id: 9100,
      codigo_analise: "Sanger",
      nome_etapa: "Preparo",
      nome_atividade: "Rotina laboratorial",
      especificacao_insumo: "Insumo mock Sanger alternativo",
      unidade: "un",
      grupo_escolha: "kit_sanger",
      alternativa_situacao: null,
      quantidade_por_amostra: 1,
      modo_cobranca: "por_amostra",
      insumo_id: null,
      insumos: { custo_unitario: 5 },
    },
    // quantidade zero: aparece em "Ligar receitas ao cadastro" sem mexer no custo das outras fixtures
    {
      id: 9101,
      codigo_analise: "qPCR_SF",
      nome_etapa: "Preparo",
      nome_atividade: "qPCR",
      especificacao_insumo: "INSUMO MOCK qPCR_SF",
      unidade: "Un.",
      grupo_escolha: null,
      alternativa_situacao: null,
      quantidade_por_amostra: 0,
      modo_cobranca: "por_amostra",
      insumo_id: null,
      insumos: null,
    },
  ],
  v_custo_estoque_vigente: custosEstoque,
  parametros: [
    { chave: "dias_uteis_ano", valor: 222 },
    { chave: "margem_lucro", valor: 100 },
    { chave: "impostos", valor: 0 },
    { chave: "taxas", valor: 0 },
    { chave: "fundo_reserva", valor: 0 },
    { chave: "fundo_investimento", valor: 0 },
  ],
  v_estoque_saldo: [
    {
      insumo_id: 1,
      especificacao: "Mix PCR",
      unidade: "uL",
      em_maos: 0,
      em_quarentena: 0,
      reservado: 0,
      disponivel: 0,
      ponto_reposicao: 10,
    },
    {
      // Insumo no modelo de embalagens fechadas (0109), com dois lotes
      // aceitos para exercitar a baixa por embalagens e a escolha FEFO.
      insumo_id: 900,
      especificacao: "Kit extração E2E",
      unidade: "kit",
      modelo_quantidade: "EMBALAGEM_FECHADA",
      em_maos: 60,
      em_quarentena: 0,
      reservado: 0,
      disponivel: 60,
      ponto_reposicao: 0,
    },
  ],
  // a mesma reposição do alerta abaixo, como a previsão de compra a mostra
  v_previsao_suprimentos: [
    { insumo_id: 1, ponto_reposicao_sugerido: 10, qtd_sugerida_compra: 10, qtd_pedida_aberta: 0, qtd_pedida_pendente: 0, qtd_compra_atrasada: 0, compra_atrasada_desde: null, consumo_medio_diario: 0, dias_cobertura: null, lead_time_dias: 15 },
  ],
  v_alertas_estoque: [
    {
      tipo: "reposicao",
      insumo_id: 1,
      especificacao: "Mix PCR",
      validade: null,
      valor: 0,
      referencia: 10,
    },
  ],
  // 2.1.9: as compras do roteiro de compra única. 9401 e 9403 nasceram de pedido (504 e 505);
  // 9402 é a nova compra de uma pendência e não tem pedido.
  pedidos_compra: [
    { id: 9401, status: "enviado", projeto: "Projeto E2E", projeto_id: 1, solicitante: "e2e@example.com", aprovador: "admin@example.com", data_solicitacao: "2026-11-05", data_aprovacao: "2026-11-10", data_prevista_entrega: "2099-12-01", criado_em: "2026-11-05T13:00:00.000Z", fornecedor_id: 71, compra_origem_id: null, fornecedores: { nome: "Fornecedor E2E" } },
    { id: 9402, status: "aprovado", projeto: "Projeto E2E", projeto_id: 1, solicitante: "e2e@example.com", aprovador: "admin@example.com", data_solicitacao: "2026-11-08", data_aprovacao: "2026-11-09", data_prevista_entrega: null, criado_em: "2026-11-08T13:00:00.000Z", fornecedor_id: 72, compra_origem_id: 9400, fornecedores: { nome: "Fornecedor da pendência E2E" } },
    { id: 9403, status: "aprovado", projeto: "Projeto E2E", projeto_id: 1, solicitante: "e2e@example.com", aprovador: "admin@example.com", data_solicitacao: "2026-11-06", data_aprovacao: "2026-11-12", data_prevista_entrega: null, criado_em: "2026-11-06T13:00:00.000Z", fornecedor_id: null, compra_origem_id: null, fornecedores: null },
  ],
  compras_limpezas: [],
  planejamento: [],
  planejamento_itens: [],
  demandas: [],
  compras: [],
  movimentacoes_estoque: [],
  lotes_estoque: [
    {
      // "Mix PCR" já foi recebido e acabou: zerado assim é "Sem estoque", não "Nunca recebido"
      id: 3,
      insumo_id: 1,
      codigo_lote: "MIX-E2E-ACABOU",
      validade: "2026-06-30",
      validade_apos_abertura: null,
      quantidade_inicial: 100,
      quantidade_atual: 0,
      custo_unitario: 1,
      status: "consumido",
      modelo_quantidade: "LEGADO",
    },
    {
      id: 1,
      insumo_id: 900,
      codigo_lote: "EMB-E2E-A",
      validade: "2099-06-30",
      validade_apos_abertura: null,
      quantidade_inicial: 40,
      quantidade_atual: 40,
      custo_unitario: 100,
      status: "aceito",
      modelo_quantidade: "EMBALAGEM_FECHADA",
    },
    {
      id: 2,
      insumo_id: 900,
      codigo_lote: "EMB-E2E-B",
      validade: "2099-12-31",
      validade_apos_abertura: null,
      quantidade_inicial: 20,
      quantidade_atual: 20,
      custo_unitario: 100,
      status: "aceito",
      modelo_quantidade: "EMBALAGEM_FECHADA",
    },
  ],
  estoque_movimentacoes: [],
  reservas_estoque: [],
  // código de barras do fabricante do "Kit extração E2E" (0143)
  identificadores: [
    {
      id: 1,
      tipo: "codigo_barras",
      valor: "7890000000900",
      codigo: "7890000000900",
      codigo_normalizado: "7890000000900",
      formato: "codigo_barras",
      entidade_tipo: "insumo",
      entidade_id: 900,
      origem: "fabricante",
      ativo: true,
      criado_em: "2026-01-01T00:00:00.000Z",
    },
  ],
  scan_eventos: [],
  // código lido sem cadastro: aparece em "Aguardando você" para quem pode cadastrar (F8)
  cadastros_triagem: [
    {
      id: 1,
      codigo: "7891000315507",
      codigo_normalizado: "7891000315507",
      formato: "EAN_13",
      tipo_sugerido: null,
      status: "pendente",
      criado_em: "2026-10-20T12:00:00.000Z",
    },
  ],
  perfis: [
    { id: "user-e2e", nome: "Admin E2E", email: "admin@example.com", papel: "admin" },
    // 0160: coordenador para a lista "Quem atua neste projeto".
    { id: "00000000-0000-4000-8000-0000000000c1", nome: "Coordenação E2E", email: "coord.e2e@example.com", papel: "coordenador", suspenso: false },
  ],
  projetos_vinculos: [],
  // 2.0.2: pessoa pré-aprovada que ainda não entrou (a conta não existe)
  usuarios_pre_aprovados: [
    { id: 1, nome: "Pré-aprovada E2E", email: "pre.aprovada.e2e@example.com", papel: "laboratorio", permissoes: {}, observacao: null },
  ],
  // 0169: laboratórios e áreas com a coordenação que aprova
  coordenacoes_area: [
    { id: 1, nome: "Genética", ativo: true, coordenador_id: "00000000-0000-4000-8000-0000000000c1", substituto_id: null, observacoes: null },
    { id: 2, nome: "LQA", ativo: true, coordenador_id: null, substituto_id: null, observacoes: "Coordenação a definir." },
  ],
  // 0188: fontes de pagamento (o financeiro escolhe uma ao aprovar)
  fontes_recurso: [
    { id: 1, nome: "Ineo", descricao: "Instituto Ineo (projeto Piraupiá). Documento: Solicitação de Compras.", modelo_documento: "solicitacao_compras", ativo: true, ordem: 10, criado_em: "2026-11-27T12:00:00Z" },
    { id: 2, nome: "Funpar", descricao: "Fundação da UFPR (projetos Petrobras). Documento: Termo de Referência.", modelo_documento: "termo_referencia", ativo: true, ordem: 20, criado_em: "2026-11-27T12:00:00Z" },
    { id: 3, nome: "ATGC", descricao: "Recurso próprio da ATGC.", modelo_documento: null, ativo: true, ordem: 30, criado_em: "2026-11-27T12:00:00Z" },
    { id: 4, nome: "CNPq", descricao: "Recurso do CNPq.", modelo_documento: null, ativo: true, ordem: 40, criado_em: "2026-11-27T12:00:00Z" },
  ],
  // 0174: previsão de equipamentos (aba EQ)
  previsao_equipamentos: [
    { id: 1, nome: "Termociclador em tempo real", laboratorio_id: 1, prioridade: 1, quantidade: 1, valor_estimado: 180000, justificativa: "qPCR da Genética", patrimonio_de: "ATGC", situacao: "previsto", pedido_interno_id: null, observacoes: null, criado_em: "2026-11-09T12:00:00Z", atualizado_em: "2026-11-09T12:00:00Z" },
  ],
  // 0173: linhas fixas; a tela só edita
  responsaveis_compras: [
    { id: 1, etapa: "administrativo", usuario_id: null, substituto_id: null, observacoes: "Autorização administrativa (fonte e rubrica).", atualizado_em: "2026-11-09T12:00:00Z" },
    { id: 2, etapa: "pagamento", usuario_id: null, substituto_id: null, observacoes: "Pagamento e nota fiscal.", atualizado_em: "2026-11-09T12:00:00Z" },
  ],
  permissoes_categorias: MOCK_PERMISSOES_CATEGORIAS,
  // 0197: nasce desligada e sem chave, como no banco
  ia_configuracao: [{ id: 1, ligada: false, provedor: "deepseek", cotacao_dolar: 5.65 }],
  ia_provedores: [
    { provedor: "deepseek", modelo: "deepseek-flash", chave_final: null, chave_trocada_em: null, chave_trocada_por: null },
    { provedor: "anthropic", modelo: "claude-opus-5-6", chave_final: null, chave_trocada_em: null, chave_trocada_por: null },
    { provedor: "openai", modelo: "gpt-6.2-sol", chave_final: null, chave_trocada_em: null, chave_trocada_por: null },
  ],
  ia_funcoes: [
    { funcao: "ler_orcamento", ligada: true, provedor: null },
    { funcao: "cadastrar_insumo", ligada: true, provedor: null },
    { funcao: "textos_termo", ligada: true, provedor: null },
    { funcao: "pedido_texto_livre", ligada: true, provedor: null },
    { funcao: "resumir_projeto", ligada: true, provedor: null },
    // 0199
    { funcao: "comparar_orcamentos", ligada: true, provedor: null },
    { funcao: "ler_rotulo", ligada: true, provedor: null },
    { funcao: "ler_nota_fiscal", ligada: false, provedor: null },
    { funcao: "insumos_duplicados", ligada: true, provedor: null },
    { funcao: "perguntas", ligada: true, provedor: null },
    { funcao: "texto_proposta", ligada: false, provedor: null },
    { funcao: "prioridade_reposicao", ligada: true, provedor: null },
  ],
  ia_uso: [],
  pedidos_internos_leituras: [],
  insumos_pares_distintos: [],
  notificacoes: [
    {
      id: 1,
      tipo: "falta_plano",
      titulo: "Falta de estoque no planejamento",
      corpo: "Mix PCR: falta 10 uL no planejamento #1.",
      entidade_tipo: "planejamento",
      entidade_id: 1,
      papel_destino: "coordenador",
      status: "nao_lida",
      canal: "in_app",
      dedupe_key: "e2e:falta-plano",
      criado_em: "2026-06-20T10:00:00.000Z",
      lida_em: null,
    },
  ],
  v_dashboard_executivo: [
    {
      valor_estoque_ativo: 0,
      valor_vencendo_horizonte: 0,
      lotes_vencendo_horizonte: 0,
      orcamentos_rascunho: 1,
      orcamentos_enviados: 0,
      orcamentos_aprovados: 0,
      orcamentos_perdidos: 0,
      margem_media_pct: 0,
      compras_abertas_valor: 0,
      gasto_por_projeto_mes: [],
    },
  ],
  };

  // Fixtures exclusivas do modo e2e (dev server com PLAYWRIGHT_MOCK_SUPABASE=1).
  // Unit tests NAO setam esse env, entao a store minima deles permanece intacta.
  // Monta uma demanda MISTA (laboratorio + projeto) para renderizar a etapa de
  // Parametros Economicos em /orcamento/demandas/1.
  if (process.env.PLAYWRIGHT_MOCK_SUPABASE === "1") {
    seed.demandas_propostas = [
      {
        id: 1,
        titulo: "Demanda Demo — Projeto + Análises",
        cliente_id: 1,
        cliente_nome: "Cliente Demo",
        modalidade: "projeto_analises_custos",
        // a empresa emissora é exigida para emitir (rodada de 30/12)
        instituicao: "GIA / UFPR",
        projeto_id: 1,
        descricao: "Demanda de demonstração para a etapa de parâmetros.",
        escopo_preliminar: "Escopo demonstrativo com laboratório e projeto.",
        matriz_amostra: "Solo",
        quantidade_amostras_estimada: 12,
        prazo_tecnico_dias: 30,
        criado_em: "2026-06-21T10:00:00.000Z",
      },
    ];
    const provenienciaDimensional = (codigo: string) => {
      const ficha = seed.insumo_analise.find((item) => item.codigo_analise === codigo);
      const custo = custosEstoque.find((item) => item.insumo_id === ficha?.insumo_id);
      if (!ficha || !custo) throw new Error(`Fixture dimensional ausente para ${codigo}.`);
      const fator = Number(custo.fator_conversao);
      const quantidade = Number(ficha.quantidade_por_amostra);
      return [{
        insumo_id: Number(ficha.insumo_id),
        unidade_estoque: custo.unidade_estoque,
        unidade_consumo: custo.unidade_consumo,
        fator_conversao: fator,
        fonte_custo: custo.fonte_custo,
        referencia_custo: custo.referencia_custo,
        custo_unitario_estoque: custo.custo_padrao,
        custo_unitario_consumo: Number(custo.custo_padrao) / fator,
        quantidade_consumo: quantidade,
        quantidade_estoque: quantidade / fator,
      }];
    };
    const provenienciaIllumina = provenienciaDimensional("Illumina_16S_AC");
    const provenienciaQpcr = provenienciaDimensional("qPCR_F");
    seed.orcamentos.push({
      id: 2,
      demanda_id: 1,
      tipo: "analises",
      cliente_nome: "Cliente Demo",
      status: "enviado",
      status_operacional: "revisado",
      fonte_custo_insumos: "custo_padrao",
      custo_snapshot: {
        fonte_custo_insumos: "custo_padrao",
        totais: { custo: 740, preco: 1480, amostras: 17 },
        linhas: [
          { codigo_analise: "Illumina_16S_AC", quantidade: 12, custo: 540, preco: 1080, proveniencia_dimensional: provenienciaIllumina },
          { codigo_analise: "qPCR_F", quantidade: 5, custo: 200, preco: 400, proveniencia_dimensional: provenienciaQpcr },
        ],
      },
      responsavel_tecnico: "Responsavel E2E",
      data_orcamento: "2026-06-21",
      criado_em: "2026-06-21T10:00:00.000Z",
    });
    seed.orcamento_itens.push({
      id: 2,
      orcamento_id: 2,
      codigo_analise: "Illumina_16S_AC",
      n_amostras: 12,
      custo_unitario: 45,
      preco_unitario: 90,
      valor_snapshot: { fonte_custo_insumos: "custo_padrao", proveniencia_dimensional: provenienciaIllumina },
    });
    seed.orcamento_itens.push({
      id: 3,
      orcamento_id: 2,
      codigo_analise: "qPCR_F",
      n_amostras: 5,
      custo_unitario: 40,
      preco_unitario: 80,
      valor_snapshot: { fonte_custo_insumos: "custo_padrao", proveniencia_dimensional: provenienciaQpcr },
    });
    seed.demanda_analises = [
      {
        id: 1,
        demanda_id: 1,
        codigo_analise: "Illumina_16S_AC",
        quantidade_amostras: 12,
        origem_quantidade: "padrao",
        status_custeio: "disponivel",
      },
      {
        id: 2,
        demanda_id: 1,
        codigo_analise: "qPCR_F",
        quantidade_amostras: 5,
        origem_quantidade: "manual",
        status_custeio: "disponivel",
      },
    ];
    seed.orcamento_projetos = [
      {
        id: 1,
        demanda_id: 1,
        titulo: "Projeto Demo",
        status: "enviado",
        data_orcamento: "2026-06-21",
        impostos: 0,
        margem_lucro: 0,
        impostos_legacy: 10,
        incubacao: 5,
        reserva: 5,
        investimentos: 5,
        lucro: 20,
        projeto_sem_custo_justificativa: null,
        criado_em: "2026-06-21T10:00:00.000Z",
      },
    ];
    seed.orcamento_projeto_custos = [
      {
        id: 1,
        orcamento_projeto_id: 1,
        rubrica: "MC",
        categoria: "materiais",
        descricao: "Material de coleta",
        quantidade: 1,
        custo_unitario: 500,
        preco_unitario: 500,
        meses_selecionados: [],
        origem: "manual",
      },
    ];
    // Salário sigiloso (migration 0112). Dedicação 0: o técnico não altera o
    // valor-hora de pessoal usado pelas demais fixtures de custeio/orçamento.
    seed.tecnicos = [
      {
        id: 1,
        nome: "Técnica E2E",
        processo: "Laboratório",
        valor_mes: 8123.45,
        horas_mes_base: 160,
        percentual_dedicado: 0,
      },
    ];

    // Proposta só de projeto com custos em edição (rascunho): usada pelo editor da
    // etapa "Custos do projeto" (e2e/orcamento-projeto-editor.spec.ts). A demanda 1
    // continua com o projeto revisado para a emissão.
    seed.demandas_propostas.push({
      id: 2,
      titulo: "Proposta Demo — Custos de projeto",
      cliente_id: 1,
      cliente_nome: "Cliente Demo",
      modalidade: "projeto",
      instituicao: "GIA / UFPR",
      projeto_id: 1,
      descricao: "Proposta de demonstração para o editor de custos de projeto.",
      escopo_preliminar: "Campanha de campo com equipe e viagens.",
      criado_em: "2026-06-22T10:00:00.000Z",
    });
    seed.orcamento_projetos.push({
      id: 2,
      demanda_id: 2,
      titulo: "Projeto de campo demo",
      status: "rascunho",
      data_orcamento: "2026-06-22",
      project_months: 18,
      impostos: 0,
      margem_lucro: 0,
      impostos_legacy: 10,
      incubacao: 5,
      reserva: 5,
      investimentos: 5,
      lucro: 20,
      travel_inputs: {},
      projeto_sem_custo_justificativa: null,
      criado_em: "2026-06-22T10:00:00.000Z",
    });
    seed.orcamento_projeto_custos.push({
      id: 2,
      orcamento_projeto_id: 2,
      rubrica: "PE",
      categoria: "mao_obra",
      descricao: "Pesquisador bolsista",
      unidade: "mês",
      quantidade: 1,
      custo_unitario: 3000,
      preco_unitario: 3000,
      meses_selecionados: [],
      origem: "manual",
      etapa: "Equipe",
    });
    // Recorte do catálogo importado do app antigo (migration 0012).
    seed.orcamento_projeto_catalogo = [
      { id: "PE-1", rubrica: "PE", descricao: "Pesquisador sênior", unidade: "mês", preco_unitario: 8000, categoria: "Equipe técnica", ativo: true },
      { id: "MC-12", rubrica: "MC", descricao: "Alcool", unidade: "L", preco_unitario: 380, categoria: "Geral (coleta)", ativo: true },
      { id: "MC-30", rubrica: "MC", descricao: "Luvas nitrílicas", unidade: "cx", preco_unitario: 45, categoria: "Geral (coleta)", ativo: true },
      { id: "MC-99", rubrica: "MC", descricao: "Item arquivado", unidade: "un", preco_unitario: 1, categoria: "Geral", ativo: false },
      { id: "VD-1", rubrica: "VD", descricao: "Alimentação", unidade: "refeições", preco_unitario: 130, categoria: "Alimentação", ativo: true },
      { id: "VD-2", rubrica: "VD", descricao: "Hospedagem", unidade: "diárias de hotel", preco_unitario: 250, categoria: "Hospedagem", ativo: true },
      { id: "VD-3", rubrica: "VD", descricao: "Combustível", unidade: "L", preco_unitario: 7.2, categoria: "Deslocamento", ativo: true },
      { id: "VD-4", rubrica: "VD", descricao: "Seguro viagem", unidade: "diárias", preco_unitario: 15, categoria: "Outros", ativo: true },
      { id: "VD-5", rubrica: "VD", descricao: "Aluguel de veículo + taxa de limpeza + seguro", unidade: "diárias", preco_unitario: 390, categoria: "Deslocamento", ativo: true },
      { id: "VD-6", rubrica: "VD", descricao: "Pedágio", unidade: "un", preco_unitario: 25, categoria: "Deslocamento", ativo: true },
      // Itens E2E do salário (0112): preço PE sigiloso.
      {
        id: "PE-E2E",
        rubrica: "PE",
        descricao: "Pessoa E2E - Pesquisadora",
        unidade: "mês",
        preco_unitario: 7654.32,
        categoria: "Doutora",
        ativo: true,
        valid_from: null,
        origem: "kontrol",
        criado_em: "2026-06-21T10:00:00.000Z",
        atualizado_em: "2026-06-21T10:00:00.000Z",
      },
      {
        id: "MC-E2E",
        rubrica: "MC",
        descricao: "Material E2E",
        unidade: "un",
        preco_unitario: 12.5,
        categoria: "Geral",
        ativo: true,
        valid_from: null,
        origem: "kontrol",
        criado_em: "2026-06-21T10:00:00.000Z",
        atualizado_em: "2026-06-21T10:00:00.000Z",
      },
    ];
    // Plano que já teve baixa de material: só pode ser cancelado (0111).
    seed.planejamento = [
      {
        id: 900,
        nome: "Plano com baixa E2E",
        projeto_id: 1,
        status_operacional: "em_execucao",
        reserva_desatualizada: false,
        prioridade: "normal",
        origem_planejamento: "manual",
        data_inicio_prevista: "2026-06-22",
        data_fim_prevista: "2026-06-30",
        data_alvo: "2026-06-30",
        criado_em: "2026-06-21T10:00:00.000Z",
      },
    ];
    seed.planejamento_itens = [
      { id: 900, planejamento_id: 900, codigo_analise: "qPCR_F", n_amostras: 5, n_controles: 0, repeticoes: 1, perda_percentual: 0 },
    ];
    // Disputa de reserva (0163): A segura o insumo, B ficou com falta.
    seed.planejamento.push(
      { id: 901, nome: "Plano A disputa E2E", projeto_id: 1, status_operacional: "reservado", reserva_desatualizada: false,
        prioridade: "normal", origem_planejamento: "manual", data_inicio_prevista: "2026-07-10", data_fim_prevista: "2026-07-20",
        data_alvo: "2026-07-20", criado_em: "2026-06-21T10:00:00.000Z" },
      { id: 902, nome: "Plano B disputa E2E", projeto_id: 1, status_operacional: "reservado", reserva_desatualizada: false,
        prioridade: "alta", origem_planejamento: "manual", data_inicio_prevista: "2026-07-01", data_fim_prevista: "2026-07-05",
        data_alvo: "2026-07-05", criado_em: "2026-06-21T10:00:00.000Z" },
    );
    seed.reservas_estoque = [
      { id: 900, planejamento_id: 900, insumo_id: 1, lote_id: null, quantidade: 5, quantidade_consumida: 5, status: "consumido" },
      { id: 901, planejamento_id: 901, insumo_id: 900, lote_id: 9901, quantidade: 10, quantidade_consumida: 0, status: "reservado" },
      { id: 902, planejamento_id: 902, insumo_id: 900, lote_id: null, quantidade: 4, quantidade_consumida: 0, status: "parcial" },
    ];
    seed.reservas_disputas = [];
  }

  return seed;
};

const store = (globalThis as typeof globalThis & { __kontrolMockStore?: Store }).__kontrolMockStore ?? baseStore();
(globalThis as typeof globalThis & { __kontrolMockStore?: Store }).__kontrolMockStore = store;

export function resetMockSupabaseStore() {
  const fresh = baseStore();
  for (const key of Object.keys(store)) delete store[key];
  Object.assign(store, fresh);
}

export function getMockSupabaseStore() {
  return store;
}

const nextId = (table: string) =>
  Math.max(0, ...((store[table] ?? []) as Row[]).map((row) => Number(row.id) || 0)) + 1;

function valoresIguais(a: unknown, b: unknown) {
  return a === b || String(a) === String(b);
}

/**
 * Como o PostgREST: `tabela.coluna` filtra pela tabela embutida (`!inner`).
 * No mock a tabela embutida vem escrita na própria linha.
 */
function valorDaColuna(row: Row, column: string): unknown {
  if (!column.includes(".")) return row[column];
  const [tabela, coluna] = column.split(".", 2);
  const embutida = row[tabela];
  return embutida && typeof embutida === "object" ? (embutida as Row)[coluna] : undefined;
}

function compararValores(a: unknown, b: unknown) {
  const numeroA = Number(a);
  const numeroB = Number(b);
  if (Number.isFinite(numeroA) && Number.isFinite(numeroB)) return numeroA - numeroB;
  return String(a).localeCompare(String(b));
}

function withRelations(table: string, row: Row): Row {
  if (table === "pedidos_internos") {
    // quadro de aprovações (27/11/2026): as decisões gravadas pela RPC do mock
    // entram junto com as que a semente já traz escritas na linha
    const gravadas = (store.pedidos_internos_aprovacoes ?? []).filter((item) => valoresIguais(item.pedido_interno_id, row.id));
    if (!gravadas.length) return row;
    const semente = Array.isArray(row.pedidos_internos_aprovacoes) ? (row.pedidos_internos_aprovacoes as Row[]) : [];
    return { ...row, pedidos_internos_aprovacoes: [...semente, ...gravadas] };
  }
  if (table === "demandas_propostas") {
    // copiar orçamento (29/12/2026) lê o serviço inteiro numa consulta só
    const daDemanda = (nome: string) => (store[nome] ?? []).filter((item) => valoresIguais(item.demanda_id, row.id));
    return {
      ...row,
      demanda_grupos_amostras: daDemanda("demanda_grupos_amostras"),
      demanda_analises: daDemanda("demanda_analises"),
      orcamentos: daDemanda("orcamentos").map((item) => withRelations("orcamentos", item)),
      orcamento_projetos: daDemanda("orcamento_projetos"),
    };
  }
  if (table === "orcamentos") {
    return {
      ...row,
      orcamento_itens: store.orcamento_itens.filter((item) => item.orcamento_id === row.id),
    };
  }
  if (table === "orcamento_projetos") {
    return {
      ...row,
      orcamento_projeto_analises: store.orcamento_projeto_analises.filter((item) => item.orcamento_projeto_id === row.id),
      orcamento_projeto_custos: store.orcamento_projeto_custos.filter((item) => item.orcamento_projeto_id === row.id),
    };
  }
  if (table === "planejamento") {
    return {
      ...row,
      reservas_estoque: (store.reservas_estoque ?? []).filter((item) => valoresIguais(item.planejamento_id, row.id)),
    };
  }
  if (table === "lotes_estoque") {
    const saldo = store.v_estoque_saldo.find((item) => item.insumo_id === row.insumo_id);
    const insumo = store.insumos.find((item) => item.id === row.insumo_id);
    return {
      ...row,
      insumos: {
        especificacao: saldo?.especificacao ?? "Mix PCR",
        unidade: saldo?.unidade ?? "uL",
        ativo: insumo?.ativo === true,
      },
    };
  }
  if (table === "equipamento_unidades") {
    return { ...row, equipamentos: store.equipamentos.find((item) => valoresIguais(item.id, row.equipamento_id)) ?? null };
  }
  if (table === "pedidos_internos_itens" && row.insumo_id != null && row.insumos === undefined) {
    // item ligado a um insumo depois de criado (ex.: item novo cadastrado pelo pedido)
    const insumo = store.insumos.find((item) => valoresIguais(item.id, row.insumo_id));
    return insumo
      ? {
          ...row,
          insumos: {
            especificacao: insumo.especificacao ?? null,
            unidade: insumo.unidade ?? null,
            controlado: insumo.controlado === true,
            codigo_fabricante: insumo.codigo_fabricante ?? null,
          },
        }
      : row;
  }
  return row;
}

type MockErro = { message: string; code?: string };
type MockResultado = { data: unknown; error: MockErro | null; count?: number | null };

/**
 * Sessão simulada. `papel` troca SOMENTE a avaliação de permissão granular
 * (tem_permissao / salário) — as checagens de papel do app continuam lendo o
 * perfil admin do mock. Usado pelo E2E via cookie `kontrol_e2e_papel`.
 */
export type SessaoMock = { papel?: string };

const MOCK_USER_ID = "user-e2e";

/** Colunas sem SELECT direto para authenticated (migration 0112). */
const COLUNAS_SIGILOSAS: Record<string, string[]> = {
  tecnicos: ["valor_mes"],
  orcamento_projeto_catalogo: ["preco_unitario"],
};

/** Mesma regra de kontrol_private.tem_permissao_efetiva (0112). */
function mockTemPermissao(chave: unknown, sessao: SessaoMock): boolean {
  if (typeof chave !== "string" || !/^[a-z_]+(\.[a-z_]+)+$/.test(chave)) return false;
  const perfil = (store.perfis ?? []).find((item) => item.id === MOCK_USER_ID);
  if (!perfil || perfil.suspenso === true) return false;
  const papel = String(sessao.papel ?? perfil.papel ?? "");
  if (papel === "admin") return true;
  if (!["laboratorio", "administrativo", "coordenador", "coordenador_area", "supervisor"].includes(papel)) return false;
  // Com papel simulado, vale só a categoria (perfil individual é do admin).
  const individuais = sessao.papel ? {} : ((perfil.permissoes ?? {}) as Row);
  const valor =
    chave in individuais
      ? individuais[chave]
      : ((store.permissoes_categorias ?? []).find((item) => item.papel === papel)?.permissoes as Row | undefined)?.[chave];
  return valor === true;
}

/** Mesma regra de public.minhas_permissoes (0124). */
function mockMinhasPermissoes(sessao: SessaoMock) {
  const perfil = (store.perfis ?? []).find((item) => item.id === MOCK_USER_ID);
  const papel = String(sessao.papel ?? perfil?.papel ?? "");
  if (!perfil || perfil.suspenso === true) return { admin: false, permissoes: {} };
  if (papel === "admin") return { admin: true, permissoes: {} };
  const categoria = ((store.permissoes_categorias ?? []).find((item) => item.papel === papel)?.permissoes ?? {}) as Row;
  const individuais = sessao.papel ? {} : ((perfil.permissoes ?? {}) as Row);
  return { admin: false, permissoes: { ...categoria, ...individuais } };
}

/** Mesma regra de kontrol_private.valor_cadastro_catalogo (0179). */
function valorCadastroCatalogoMock(item: Row): number | null {
  if (item.insumo_id != null) {
    const insumo = (store.insumos ?? []).find((row) => Number(row.id) === Number(item.insumo_id));
    const valor = item.vinculo_base === "embalagem" ? insumo?.custo_total_embalagem : insumo?.custo_unitario;
    return valor == null ? null : Number(valor);
  }
  if (item.tecnico_id != null) {
    const tecnico = (store.tecnicos ?? []).find((row) => Number(row.id) === Number(item.tecnico_id));
    if (!tecnico) return null;
    if (item.vinculo_base === "hora") {
      return Number(tecnico.horas_mes_base) > 0 ? Math.round((Number(tecnico.valor_mes) / Number(tecnico.horas_mes_base)) * 100) / 100 : null;
    }
    return Number(tecnico.valor_mes);
  }
  return null;
}

function podeVerSalarioMock(sessao: SessaoMock) {
  return mockTemPermissao("tecnicos.salario.ver", sessao);
}

/** Mesma regra de kontrol_private.pode_ver_pessoal_orcamento (0137). */
function podeVerPessoalOrcamentoMock(sessao: SessaoMock) {
  return mockTemPermissao("orcamentos.pessoal", sessao) || podeVerSalarioMock(sessao);
}

/** Mesma forma de public.v_minhas_notificacoes (0128): estado de leitura por usuário. */
function mockMinhasNotificacoes(): Row[] {
  const leituras = (store.notificacoes_leituras ?? []).filter((row) => row.user_id === MOCK_USER_ID);
  return (store.notificacoes ?? []).map((n) => {
    const leitura = [...leituras].reverse().find((row) => row.notificacao_id === n.id);
    const status = leitura?.arquivada_em
      ? "arquivada"
      : leitura?.lida_em
        ? "lida"
        : !leitura && n.status && n.status !== "nao_lida"
          ? n.status
          : "nao_lida";
    return {
      ...n,
      permissao_destino: n.permissao_destino ?? null,
      usuario_destino: n.usuario_destino ?? null,
      status,
      lida_em: leitura?.lida_em ?? null,
      arquivada_em: leitura?.arquivada_em ?? null,
    };
  });
}

/**
 * 0189: o que falta na cotação (3 fornecedores diferentes, 3 com documento);
 * sem escolha, marca o de menor valor (`marca` diz quando). null quando completa.
 */
function mockFaltaNaCotacao(pedidoId: unknown, marca: string | null): string | null {
  const cotacoes = ((store.pedidos_internos_cotacoes ?? []) as Row[]).filter((row) => Number(row.pedido_interno_id) === Number(pedidoId));
  const nomes = new Set(cotacoes.map((row) => String(row.fornecedor_nome ?? "").trim().toLowerCase()).filter(Boolean));
  const comDocumento = new Set(cotacoes.filter((row) => row.anexo_id).map((row) => String(row.fornecedor_nome ?? "").trim().toLowerCase()));
  if (nomes.size < 3) {
    return `A cotação precisa de 3 orçamentos de fornecedores diferentes. Este pedido tem ${nomes.size}. Registre os que faltam, com o documento de cada um.`;
  }
  if (comDocumento.size < 3) {
    return `Anexe o documento de cada orçamento (PDF, foto ou planilha do fornecedor). Há ${comDocumento.size} com documento; são precisos 3.`;
  }
  if (marca && !cotacoes.some((row) => row.escolhida)) {
    const menor = [...cotacoes].sort((a, b) => Number(a.valor_total) - Number(b.valor_total) || Number(a.id) - Number(b.id))[0];
    Object.assign(menor, { escolhida: true, escolhida_por: `menor valor, ${marca}`, escolhida_em: new Date().toISOString(), justificativa_escolha: null });
  }
  return null;
}

/** Mesma regra de public.aguardando_voce (0128, 0176 e 0185), com os dados do mock. */
function mockAguardandoVoce(sessao: SessaoMock) {
  const saida: Row[] = [];
  const linha = (chave: string, rows: Row[], rotulo: (row: Row) => string) =>
    saida.push({
      chave,
      quantidade: rows.length,
      itens: rows.slice(0, 3).map((row) => ({ id: row.id, rotulo: rotulo(row) })),
    });
  // 0189/0190: a cotação é de quem pediu (no mock, o usuário é admin@example.com)
  const paraCotar = (store.pedidos_internos ?? []).filter(
    (row) => row.status === "aguardando_cotacao" && String(row.solicitante ?? "").trim().toLowerCase() === "admin@example.com",
  );
  if (paraCotar.length) linha("pedidos_cotacao", paraCotar, (row) => `#${row.id} · ${row.titulo ?? "sem título"}`);
  if (mockTemPermissao("pedido.aprovar", sessao)) {
    linha(
      "pedidos_validacao",
      (store.pedidos_internos ?? []).filter((row) => row.status === "em_validacao"),
      (row) => `#${row.id} · ${row.titulo ?? "sem título"}`,
    );
    // 0173: etapas por competência; no mock, quem aprova pedidos responde por todas
    const pedidos = store.pedidos_internos ?? [];
    const rotulo = (row: Row) => `#${row.id} · ${row.titulo ?? "sem título"}`;
    const conduz = mockTemPermissao("compras.conduzir", sessao);
    const esperaLab = (row: Row) =>
      row.status === "validado" && row.natureza === "material_consumo_lab" && !row.aprovacao_area_em;
    const filas: [string, Row[]][] = [
      ["pedidos_laboratorio", pedidos.filter(esperaLab)],
      [
        "pedidos_administrativo",
        pedidos.filter(
          (row) =>
            // 0188/0190: na ordem nova, o financeiro aprova e depois confere a cotação
            ["formalizado", "analise_administrativa", "aguardando_financeiro", "aguardando_conferencia"].includes(String(row.status)) ||
            (row.status === "validado" &&
              !esperaLab(row) &&
              // 0185: quem conduz a compra inteira vê já o pedido travado no ciclo seguinte
              (conduz || !(row.ciclo_pagamento && String(row.ciclo_pagamento).slice(0, 10) > new Date().toISOString().slice(0, 10)))),
        ),
      ],
      [
        "pedidos_compras",
        pedidos.filter((row) =>
          ["aprovado_compra", "orcamentos", "orcamentos_recebidos", "aguardando_aprovacao_final", "aprovado_para_compra"].includes(
            String(row.status),
          ),
        ),
      ],
      ["pedidos_pagamento", pedidos.filter((row) => row.status === "aguardando_pagamento_nf")],
    ];
    for (const [chave, rows] of filas) if (rows.length) linha(chave, rows, rotulo);
  }
  if (mockTemPermissao("compras.aprovar", sessao)) {
    linha(
      "compras_aprovar",
      (store.pedidos_compra ?? []).filter((row) => row.status === "solicitado"),
      (row) => `Compra #${row.id}`,
    );
  }
  if (mockTemPermissao("compras.receber", sessao)) {
    linha(
      "compras_receber",
      (store.pedidos_compra ?? []).filter((row) => ["aprovado", "enviado", "em_transito"].includes(String(row.status))),
      (row) => `Compra #${row.id}`,
    );
  }
  if (mockTemPermissao("planejamento.editar", sessao)) {
    linha(
      "planos_rascunho",
      (store.planejamento ?? []).filter((row) => (row.status_operacional ?? "rascunho") === "rascunho"),
      (row) => String(row.nome ?? `Plano #${row.id}`),
    );
  }
  return saida;
}

/** Linhas de leitura de uma tabela; as visões derivadas são calculadas na hora. */
/** Espelha a view v_patrimonio_bens da migration 0200. */
function mockPatrimonioBens(): Row[] {
  const nomeEm = (tabela: string, id: unknown) =>
    id == null ? null : ((store[tabela] ?? []).find((item) => valoresIguais(item.id, id))?.nome ?? null);
  return (store.equipamento_unidades ?? []).map((u) => {
    const bem = u.descricao || nomeEm("equipamentos", u.equipamento_id);
    const local = nomeEm("locais", u.local_id) ?? u.local_uso ?? null;
    const dono = u.patrimonio_de ?? null;
    const campo = (nome: string) => u[nome] ?? null;
    return {
      id: u.id,
      codigo_patrimonio: campo("codigo_patrimonio"),
      bem,
      proprietario: dono,
      proprietario_tipo: dono == null ? null : dono === "ATGC" ? "atgc" : dono === "UFPR" ? "ufpr" : "outra",
      ...Object.fromEntries(
        [
          "regime_uso", "tipo_bem", "responsavel_guarda", "origem_recursos", "data_aquisicao", "nota_fiscal_aquisicao",
          "projeto_id", "local_id", "inicio_uso", "garantia_ate", "vida_util_meses", "valor_residual", "evidencia",
          "equipamento_id", "numero_serie", "fabricante", "modelo", "observacoes",
        ].map((nome) => [nome, campo(nome)]),
      ),
      projeto: nomeEm("projetos", u.projeto_id),
      local_uso: local,
      valor_referencia: campo("custo_aquisicao"),
      status_operacional: u.status_operacional ?? "operacional",
      ativo: u.ativo !== false,
      cadastro_completo: [u.codigo_patrimonio, bem, dono, u.projeto_id, local, u.inicio_uso, u.evidencia].every(Boolean),
    };
  });
}

function linhasDaTabela(table: string): Row[] {
  if (table === "v_minhas_notificacoes") return mockMinhasNotificacoes();
  if (table === "v_patrimonio_bens") return mockPatrimonioBens();
  return store[table] ?? [];
}

/** Emula os triggers de proteção de salário/preço PE da 0112. */
function violacaoSalario(
  table: string,
  op: "insert" | "update",
  payload: Row | undefined,
  sessao: SessaoMock,
  afetadas: Row[] = [],
): MockErro | null {
  if (!payload || !COLUNAS_SIGILOSAS[table] || podeVerSalarioMock(sessao)) return null;
  if (table === "tecnicos" && "valor_mes" in payload) {
    const alterou =
      op === "insert"
        ? Number(payload.valor_mes) !== 0
        : afetadas.some((row) => Number(row.valor_mes) !== Number(payload.valor_mes));
    if (alterou) {
      return { message: "Sem permissão para alterar o salário do técnico (Ver salário dos técnicos).", code: "42501" };
    }
  }
  if (table === "orcamento_projeto_catalogo") {
    const alterou =
      op === "insert"
        ? payload.rubrica === "PE" && Number(payload.preco_unitario ?? 0) !== 0
        : afetadas.some(
            (row) =>
              (row.rubrica === "PE" || payload.rubrica === "PE") &&
              (("rubrica" in payload && payload.rubrica !== row.rubrica) ||
                ("preco_unitario" in payload && Number(payload.preco_unitario) !== Number(row.preco_unitario))),
          );
    if (alterou) {
      return { message: "Sem permissão para alterar valores de pessoal (PE) do catálogo.", code: "42501" };
    }
  }
  return null;
}

function valorHoraPessoalTotalMock() {
  return (store.tecnicos ?? []).reduce((acc, tecnico) => {
    const horas = Number(tecnico.horas_mes_base);
    if (!(horas > 0)) return acc;
    return acc + ((Number(tecnico.valor_mes) / horas) * Number(tecnico.percentual_dedicado)) / 100;
  }, 0);
}

/** Mesma recusa do gatilho pedidos_internos_proteger_urgencia (0183). */
const ERRO_URGENCIA_DIRETA: MockErro = {
  message: 'A urgência do pedido é definida por quem tem a permissão "Definir urgência do pedido", não por quem pede. Crie o pedido sem urgência.',
  code: "42501",
};

function urgenciaDeQuemPede(row: Row) {
  return String(row.urgencia ?? "normal") !== "normal" || Boolean(String(row.urgencia_justificativa ?? "").trim());
}

class MockQuery {
  private filters: { column: string; value: unknown }[] = [];
  private neqFilters: { column: string; value: unknown }[] = [];
  private inFilters: { column: string; values: unknown[] }[] = [];
  private notFilters: { column: string; values: string[] }[] = [];
  private isFilters: { column: string; value: null }[] = [];
  private orFilters: { column: string; operator: string; values: string[] }[][] = [];
  private textFilters: { column: string; value: string }[] = [];
  private comparisonFilters: { column: string; operator: "gt" | "gte" | "lt" | "lte"; value: unknown }[] = [];
  private mutation: null | { type: "insert" | "update" | "delete" | "upsert"; payload?: Row | Row[] } = null;
  private columns: string[] | null = null;
  private erro: MockErro | null = null;
  private faixa: { de: number; ate: number } | null = null;
  private contar = false;

  constructor(
    private table: string,
    private sessao: SessaoMock = {},
  ) {}

  select(columns?: string, opcoes?: { count?: "exact" | "planned" | "estimated" }) {
    // como o PostgREST: com `count`, a resposta diz quantas linhas atendem ao filtro, antes da faixa
    this.contar = Boolean(opcoes?.count);
    // `select()` sem argumento equivale a "*" no supabase-js.
    this.columns = (columns ?? "*").split(",").map((coluna) => coluna.trim()).filter(Boolean);
    const sigilosas = COLUNAS_SIGILOSAS[this.table];
    if (sigilosas && this.columns.some((coluna) => coluna === "*" || sigilosas.includes(coluna))) {
      // Emula o privilégio de coluna da migration 0112 (vale até para admin).
      this.erro = {
        message: `permission denied for table ${this.table}`,
        code: "42501",
      };
    }
    return this;
  }

  order() {
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  /** só o que o app usa: nome inteiro, sem diferenciar maiúsculas; \\% e \\_ são texto */
  ilike(column: string, value: string) {
    this.textFilters.push({ column, value: value.replace(/\\([\\%_])/g, "$1").toLocaleLowerCase("pt-BR") });
    return this;
  }

  neq(column: string, value: unknown) {
    this.neqFilters.push({ column, value });
    return this;
  }

  in(column: string, values: unknown[]) {
    this.inFilters.push({ column, values });
    return this;
  }

  is(column: string, value: null) {
    // Suporta apenas `.is(coluna, null)`, o unico uso no app.
    this.isFilters.push({ column, value });
    return this;
  }

  /**
   * `.or("a.eq.1,b.in.(2,3)")`: basta uma das condições. Só os formatos que o
   * app usa (`eq`, `in` e `is.null`), separados por vírgula fora dos parênteses.
   */
  or(expressao: string) {
    const partes = expressao.match(/(?:[^,(]|\([^)]*\))+/g) ?? [];
    this.orFilters.push(
      partes.map((parte) => {
        const [column, operator, ...resto] = parte.trim().split(".");
        const valor = resto.join(".");
        return {
          column,
          operator,
          values: operator === "in" ? valor.replace(/[()]/g, "").split(",").map((v) => v.trim()) : [valor],
        };
      }),
    );
    return this;
  }

  limit() {
    return this;
  }

  // como o PostgREST: .range(de, ate) devolve só aquela fatia (a leitura em páginas depende disso)
  range(de: number, ate: number) {
    this.faixa = { de, ate };
    return this;
  }

  gt(column: string, value: unknown) {
    this.comparisonFilters.push({ column, operator: "gt", value });
    return this;
  }

  gte(column: string, value: unknown) {
    this.comparisonFilters.push({ column, operator: "gte", value });
    return this;
  }

  lt(column: string, value: unknown) {
    this.comparisonFilters.push({ column, operator: "lt", value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.comparisonFilters.push({ column, operator: "lte", value });
    return this;
  }

  not(column: string, operator: string, rawValue: string) {
    if (operator === "in") {
      this.notFilters.push({
        column,
        values: rawValue.replace(/[()]/g, "").split(",").map((value) => value.trim()),
      });
    }
    return this;
  }

  insert(payload: Row | Row[]) {
    const rows = Array.isArray(payload) ? payload : [payload];
    for (const row of rows) {
      const erroSalario = violacaoSalario(this.table, "insert", row, this.sessao);
      if (erroSalario) {
        this.erro = erroSalario;
        return this;
      }
    }
    if (this.table === "pedidos_internos" && rows.some((row) => urgenciaDeQuemPede(row))) {
      this.erro = ERRO_URGENCIA_DIRETA;
      return this;
    }
    // um id por linha: várias linhas no mesmo insert não podem repetir o id
    const primeiroId = nextId(this.table);
    let semId = 0;
    const inserted = rows.map((row) => ({
      id: row.id ?? primeiroId + semId++,
      criado_em: row.criado_em ?? new Date().toISOString(),
      status: row.status ?? "rascunho",
      // 0025/0183: o pedido nasce Normal; a urgência vem depois, de quem tem a permissão
      // 0188: pedido novo segue a ordem nova (linha antiga sem a coluna = ordem antiga)
      ...(this.table === "pedidos_internos" ? { urgencia: "normal", urgencia_justificativa: null, fluxo: 2 } : {}),
      // Espelha os defaults da tabela planejamento (0029/0111).
      ...(this.table === "planejamento"
        ? { status_operacional: "rascunho", reserva_desatualizada: false }
        : {}),
      ...(this.table === "insumos" ? { ativo: true } : {}),
      ...row,
    }));
    if (this.table === "planejamento_itens") {
      this.erro = guardarItensPlanejamento(inserted);
      if (this.erro) {
        this.mutation = { type: "insert", payload: [] };
        return this;
      }
    }
    store[this.table] = [...(store[this.table] ?? []), ...inserted];
    if (this.table === "reservas_estoque") limparReservaDesatualizada(inserted);
    this.mutation = { type: "insert", payload: inserted };
    return this;
  }

  update(payload: Row) {
    if (this.table === "pedidos_internos" && ("urgencia" in payload || "urgencia_justificativa" in payload)) {
      // 0183: só a função definir_urgencia_pedido_interno grava a urgência
      this.erro = ERRO_URGENCIA_DIRETA;
      return this;
    }
    this.mutation = { type: "update", payload };
    return this;
  }

  upsert(payload: Row | Row[]) {
    this.mutation = { type: "upsert", payload };
    return this;
  }

  delete() {
    this.mutation = { type: "delete" };
    return this;
  }

  single() {
    return this.then((result) => ({
      ...result,
      data: Array.isArray(result.data) ? (result.data[0] ?? null) : result.data,
    }));
  }

  maybeSingle() {
    return this.single();
  }

  then<TResult1 = MockResultado, TResult2 = never>(
    onfulfilled?: ((value: MockResultado) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute(): MockResultado {
    if (this.erro) return { data: null, error: this.erro };
    if (
      this.table === "planejamento_itens" &&
      (this.mutation?.type === "update" || this.mutation?.type === "delete")
    ) {
      const afetados = (store[this.table] ?? []).filter((row) => this.matches(row));
      const destino = this.mutation.type === "update" ? (this.mutation.payload as Row) : {};
      const erro = guardarItensPlanejamento([
        ...afetados,
        ...afetados.map((row) => ({ ...row, ...destino })),
      ]);
      if (erro) return { data: null, error: erro };
    }
    let atualizados: Row[] | null = null;
    if (this.mutation?.type === "update") {
      const erroSalario = violacaoSalario(
        this.table,
        "update",
        this.mutation.payload as Row,
        this.sessao,
        (store[this.table] ?? []).filter((row) => this.matches(row)),
      );
      if (erroSalario) return { data: null, error: erroSalario };
      // como o PostgREST com .select(): devolve as linhas alteradas, mesmo quando
      // deixam de casar com o filtro (ex.: `.is("insumo_id", null)` ao ligar o insumo)
      const alteradas: Row[] = [];
      store[this.table] = (store[this.table] ?? []).map((row) => {
        if (!this.matches(row)) return row;
        const nova = { ...row, ...(this.mutation?.payload as Row) };
        alteradas.push(nova);
        return nova;
      });
      atualizados = alteradas;
    }
    let removidos: Row[] = [];
    if (this.mutation?.type === "delete") {
      removidos = (store[this.table] ?? []).filter((row) => this.matches(row));
      store[this.table] = (store[this.table] ?? []).filter((row) => !this.matches(row));
    }
    if (this.mutation?.type === "upsert") {
      const rows = Array.isArray(this.mutation.payload) ? this.mutation.payload : [this.mutation.payload];
      for (const row of rows.filter(Boolean) as Row[]) {
        const chaves =
          this.table === "pedidos_internos_leituras" ? ["anexo_id", "tipo"] : ["chave" in row ? "chave" : "papel" in row ? "papel" : "id"];
        const index = (store[this.table] ?? []).findIndex((current) => chaves.every((chave) => current[chave] === row[chave]));
        if (index >= 0) store[this.table][index] = { ...store[this.table][index], ...row };
        else store[this.table] = [...(store[this.table] ?? []), { id: row.id ?? nextId(this.table), ...row }];
      }
    }

    // como o PostgREST com .select(): delete devolve as linhas removidas
    const source =
      this.mutation?.type === "insert"
        ? (this.mutation.payload as Row[])
        : this.mutation?.type === "delete"
          ? removidos
          : (atualizados ?? linhasDaTabela(this.table).filter((row) => this.matches(row)));
    const fatia = this.faixa && !this.mutation ? source.slice(this.faixa.de, this.faixa.ate + 1) : source;
    const linhas = fatia.map((row) => withRelations(this.table, row));
    // Tabelas com coluna sigilosa: devolve só as colunas pedidas, como o
    // PostgREST faria (as demais tabelas mantêm o comportamento anterior).
    if (COLUNAS_SIGILOSAS[this.table] && this.columns) {
      const colunas = this.columns;
      return {
        data: linhas.map((row) => Object.fromEntries(colunas.map((coluna) => [coluna, row[coluna]]))),
        error: null,
        ...(this.contar ? { count: source.length } : {}),
      };
    }
    return { data: linhas, error: null, ...(this.contar ? { count: source.length } : {}) };
  }

  private matches(row: Row) {
    return (
      this.filters.every((filter) => valoresIguais(valorDaColuna(row, filter.column), filter.value)) &&
      this.neqFilters.every((filter) => !valoresIguais(valorDaColuna(row, filter.column), filter.value)) &&
      this.inFilters.every((filter) => filter.values.some((value) => valoresIguais(valorDaColuna(row, filter.column), value))) &&
      this.notFilters.every((filter) => !filter.values.includes(String(valorDaColuna(row, filter.column)))) &&
      this.isFilters.every((filter) => (valorDaColuna(row, filter.column) ?? null) === filter.value) &&
      this.orFilters.every((alternativas) =>
        alternativas.some((filter) => {
          const valor = valorDaColuna(row, filter.column);
          if (filter.operator === "is") return (valor ?? null) === null;
          return filter.values.some((esperado) => valoresIguais(valor, esperado));
        }),
      ) &&
      this.textFilters.every((filter) => String(row[filter.column] ?? "").toLocaleLowerCase("pt-BR") === filter.value) &&
      this.comparisonFilters.every((filter) => {
        const comparison = compararValores(valorDaColuna(row, filter.column), filter.value);
        if (filter.operator === "gt") return comparison > 0;
        if (filter.operator === "gte") return comparison >= 0;
        if (filter.operator === "lt") return comparison < 0;
        return comparison <= 0;
      })
    );
  }
}

function receiveLot(args: Row) {
  const saldo = store.v_estoque_saldo.find((item) => item.insumo_id === args.p_insumo_id);
  const lote = {
    id: nextId("lotes_estoque"),
    insumo_id: args.p_insumo_id,
    codigo_lote: args.p_codigo ?? `L-${Date.now()}`,
    validade: args.p_validade ?? null,
    quantidade_atual: Number(args.p_quantidade),
    // 0130: sem quarentena; o lote entra disponível.
    status: "aceito",
  };
  store.lotes_estoque.push(lote);
  if (saldo) {
    saldo.em_maos = Number(saldo.em_maos ?? 0) + lote.quantidade_atual;
    saldo.disponivel = Number(saldo.disponivel ?? 0) + lote.quantidade_atual;
  }
}

function setLotStatus(loteId: number, status: string) {
  const lote = store.lotes_estoque.find((row) => row.id === loteId);
  if (lote) lote.status = status;
}

/** Link público ativo e a proposta dele, pelo token (só o hash fica guardado). */
function linkPublicoMock(token: unknown) {
  const hash = createHash("sha256").update(String(token ?? "")).digest("hex");
  const link = (store.orcamento_projeto_links ?? []).find((row) => row.token_hash === hash && !row.revogado);
  const versao = link && store.orcamento_final_versoes.find((row) => valoresIguais(row.id, link.orcamento_final_versao_id));
  return link && versao ? { link, versao } : null;
}

/** ler_orcamento_publico (0202): a proposta do link e a última resposta do cliente. */
function lerOrcamentoPublicoMock(args: Row) {
  const alvo = linkPublicoMock(args.p_token);
  if (!alvo) return null;
  const { link, versao } = alvo;
  const resposta = store.orcamento_respostas_cliente.filter((row) => row.link_id === link.id).at(-1);
  return {
    snapshot: versao.snapshot,
    versao,
    vencida: versao.status === "vencido" || String(versao.valido_ate ?? "9999") < hojeMock(),
    aprovado_em: link.aprovado_em ?? null,
    aprovado_por: link.aprovado_por ?? null,
    resposta: resposta ? { tipo: resposta.tipo, nome: resposta.nome, mensagem: resposta.mensagem, em: resposta.respondido_em } : null,
  };
}

/** responder_orcamento_publico (0202), sem as regras que o teste do banco já cobre. */
function responderOrcamentoPublicoMock(args: Row) {
  const alvo = linkPublicoMock(args.p_token);
  if (!alvo) return { registrada: false, motivo: "indisponivel" };
  if (!args.p_nome) return { registrada: false, motivo: "sem_nome" };
  if (args.p_tipo === "ajuste" && !args.p_mensagem) return { registrada: false, motivo: "sem_mensagem" };
  store.orcamento_respostas_cliente.push({
    id: nextId("orcamento_respostas_cliente"),
    orcamento_final_versao_id: alvo.versao.id,
    link_id: alvo.link.id,
    tipo: args.p_tipo,
    nome: args.p_nome,
    mensagem: args.p_mensagem ?? null,
    respondido_em: new Date().toISOString(),
  });
  return { registrada: true, repetida: false, versao_id: alvo.versao.id };
}

const STATUS_VERSAO_VIVA = ["emitido", "enviado", "alterado_reenviado"];
const STATUS_VERSAO_APROVADA = ["aprovado", "convertido_projeto"];

/** aprovar_orcamento_publico (0126 e 0139): as mesmas recusas e os mesmos efeitos do banco. */
function aprovarOrcamentoPublicoMock(args: Row) {
  const recusa = (motivo: string) => ({ aprovado: false, repetido: false, motivo });
  const alvo = linkPublicoMock(args.p_token);
  if (!alvo) return recusa("indisponivel");
  const { link, versao } = alvo;
  if (link.aprovado_em) return { aprovado: true, repetido: true, versao_id: versao.id, numero: versao.numero };

  const projeto =
    link.orcamento_projeto_id == null
      ? null
      : (store.orcamento_projetos ?? []).find((row) => valoresIguais(row.id, link.orcamento_projeto_id));
  if (link.orcamento_projeto_id != null && (!projeto || !["rascunho", "enviado"].includes(String(projeto.status)))) {
    return recusa("indisponivel");
  }
  if (!STATUS_VERSAO_VIVA.includes(String(versao.status))) return recusa(versao.status === "vencido" ? "vencida" : "indisponivel");
  if (String(versao.valido_ate ?? "9999") < hojeMock()) return recusa("vencida");
  const outras = store.orcamento_final_versoes.filter(
    (row) => valoresIguais(row.demanda_id, versao.demanda_id) && !valoresIguais(row.id, versao.id),
  );
  // a reformulação da aprovada pode ser aprovada pelo link e a substitui (0139)
  const aprovada = outras.find((row) => STATUS_VERSAO_APROVADA.includes(String(row.status)));
  if (aprovada && !valoresIguais(versao.reformulacao_de, aprovada.id)) return recusa("outra_aprovada");
  if (outras.some((row) => Number(row.versao) > Number(versao.versao) && STATUS_VERSAO_VIVA.includes(String(row.status)))) {
    return recusa("versao_nova");
  }

  const agora = new Date().toISOString();
  if (projeto) projeto.status = "aprovado";
  if (aprovada) aprovada.status = "substituido";
  versao.status = "aprovado";
  versao.classificado_em = agora;
  versao.classificacao_motivo = "Aprovacao por link publico versionado.";
  link.aprovado_em = agora;
  link.aprovado_por = String(args.p_nome ?? "").trim() || "Aprovador externo";
  return { aprovado: true, repetido: false, versao_id: versao.id, numero: versao.numero };
}

/** transicionar_orcamento_final: só a troca de situação; as regras de transição são do banco. */
function transicionarOrcamentoFinalMock(args: Row) {
  const versao = store.orcamento_final_versoes.find((row) => valoresIguais(row.id, args.p_versao_id));
  if (!versao) throw new Error("Proposta não encontrada.");
  const eraAprovada = versao.status === "aprovado";
  versao.status = args.p_status_destino;
  // 0142: cancelada a última aprovada, o módulo de projeto volta a "enviado" e a nova versão pode ser aprovada
  const restaAprovada = store.orcamento_final_versoes.some(
    (row) => valoresIguais(row.demanda_id, versao.demanda_id) && STATUS_VERSAO_APROVADA.includes(String(row.status)),
  );
  if (eraAprovada && versao.status === "cancelado" && !restaAprovada) {
    for (const projeto of store.orcamento_projetos ?? []) {
      if (valoresIguais(projeto.demanda_id, versao.demanda_id) && projeto.status === "aprovado") projeto.status = "enviado";
    }
  }
  return { id: versao.id, status: versao.status };
}

function hojeMock() {
  return new Date().toISOString().slice(0, 10);
}

function reservadoNoLote(loteId: number) {
  return (store.reservas_estoque ?? [])
    .filter((r) => Number(r.lote_id) === loteId && ["reservado", "parcial"].includes(String(r.status)))
    .reduce((acc, r) => acc + Number(r.quantidade ?? 0) - Number(r.quantidade_consumida ?? 0), 0);
}

function registrarSaidaManual(lote: Row, quantidade: number, motivo: string, referencia: string) {
  store.estoque_movimentacoes = [
    ...(store.estoque_movimentacoes ?? []),
    {
      id: nextId("estoque_movimentacoes"),
      insumo_id: lote.insumo_id,
      lote_id: lote.id,
      tipo: "saida",
      quantidade,
      custo_unitario: lote.custo_unitario ?? null,
      motivo: `baixa manual: ${motivo.trim()}`,
      referencia,
      data: hojeMock(),
    },
  ];
  const saldo = store.v_estoque_saldo.find((item) => item.insumo_id === lote.insumo_id);
  if (saldo) {
    saldo.em_maos = Math.max(0, Number(saldo.em_maos ?? 0) - quantidade);
    saldo.disponivel = Math.max(0, Number(saldo.disponivel ?? 0) - quantidade);
  }
}

/** Espelha as RPCs de leitura de código de barras (0143), sem pedido de compra. */
function leituraRepetida(operacaoId: string) {
  return (store.scan_eventos ?? []).find(
    (e) =>
      ["entrada_leitura", "saida_leitura"].includes(String(e.acao)) &&
      (e.contexto as Row | undefined)?.operacao_id === operacaoId,
  );
}

function resultadoLeitura(insumoId: number, lote: Row, quantidade: number, repetido: boolean) {
  const fechadas = store.lotes_estoque
    .filter((l) => Number(l.insumo_id) === insumoId && l.status === "aceito" && l.modelo_quantidade === "EMBALAGEM_FECHADA")
    .reduce((acc, l) => acc + Number(l.quantidade_atual ?? 0), 0);
  const saldo = store.v_estoque_saldo.find((item) => Number(item.insumo_id) === insumoId);
  return {
    insumo_id: insumoId,
    especificacao: saldo?.especificacao ?? null,
    lote_id: lote.id,
    codigo_lote: lote.codigo_lote ?? null,
    validade: lote.validade ?? null,
    quantidade_embalagens: quantidade,
    fechadas,
    repetido,
  };
}

function abrirEmbalagemPorLeitura(args: Row) {
  const operacaoId = String(args.p_operacao_id ?? "");
  const insumoId = Number(args.p_insumo_id);
  const anterior = leituraRepetida(operacaoId);
  if (anterior) return { ...(anterior.contexto as Row).resultado as Row, repetido: true };
  const lote = store.lotes_estoque
    .filter(
      (l) =>
        Number(l.insumo_id) === insumoId &&
        l.status === "aceito" &&
        l.modelo_quantidade === "EMBALAGEM_FECHADA" &&
        (!l.validade || String(l.validade) >= hojeMock()) &&
        Number(l.quantidade_atual ?? 0) - reservadoNoLote(Number(l.id)) >= 1,
    )
    .sort((a, b) => String(a.validade ?? "9999").localeCompare(String(b.validade ?? "9999")) || Number(a.id) - Number(b.id))[0];
  if (!lote) throw new Error("Não há embalagem fechada deste insumo. Nada foi registrado.");
  lote.quantidade_atual = Number(lote.quantidade_atual) - 1;
  if (Number(lote.quantidade_atual) === 0) lote.status = "consumido";
  registrarSaidaManual(lote, 1, "abertura de embalagem", operacaoId);
  const resultado = resultadoLeitura(insumoId, lote, 1, false);
  store.scan_eventos.push({
    id: nextId("scan_eventos"),
    codigo: args.p_codigo,
    acao: "saida_leitura",
    usuario_id: MOCK_USER_ID,
    contexto: { operacao_id: operacaoId, lote_id: lote.id, resultado },
  });
  return resultado;
}

function registrarEntradaPorLeitura(args: Row) {
  const operacaoId = String(args.p_operacao_id ?? "");
  const insumoId = Number(args.p_insumo_id);
  const anterior = leituraRepetida(operacaoId);
  if (anterior) return { ...(anterior.contexto as Row).resultado as Row, repetido: true };
  const quantidade = Number(args.p_quantidade_embalagens);
  if (!Number.isInteger(quantidade) || quantidade <= 0) throw new Error("Informe ao menos 1 embalagem.");
  const lote: Row = {
    id: nextId("lotes_estoque"),
    insumo_id: insumoId,
    codigo_lote: `LEIT-${operacaoId.replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    validade: args.p_validade ?? null,
    quantidade_inicial: quantidade,
    quantidade_atual: quantidade,
    status: "aceito",
    modelo_quantidade: "EMBALAGEM_FECHADA",
  };
  store.lotes_estoque.push(lote);
  const resultado = resultadoLeitura(insumoId, lote, quantidade, false);
  store.scan_eventos.push({
    id: nextId("scan_eventos"),
    codigo: args.p_codigo,
    acao: "entrada_leitura",
    usuario_id: MOCK_USER_ID,
    contexto: { operacao_id: operacaoId, lote_id: lote.id, resultado },
  });
  return resultado;
}

function desfazerLeituraEstoque(args: Row) {
  const operacaoId = String(args.p_operacao_id ?? "");
  const evento = leituraRepetida(operacaoId);
  if (!evento) throw new Error("Leitura não encontrada.");
  if ((store.scan_eventos ?? []).some((e) => e.acao === "desfazer_leitura" && (e.contexto as Row)?.operacao_id === operacaoId)) {
    return { tipo: evento.acao === "saida_leitura" ? "saida" : "entrada", repetido: true };
  }
  const lote = store.lotes_estoque.find((l) => Number(l.id) === Number((evento.contexto as Row).lote_id));
  if (!lote) throw new Error("Lote não encontrado.");
  if (evento.acao === "saida_leitura") {
    lote.quantidade_atual = Number(lote.quantidade_atual) + 1;
    lote.status = "aceito";
  } else {
    lote.quantidade_atual = 0;
    lote.status = "descartado";
  }
  store.scan_eventos.push({ id: nextId("scan_eventos"), acao: "desfazer_leitura", contexto: { operacao_id: operacaoId } });
  return { tipo: evento.acao === "saida_leitura" ? "saida" : "entrada", repetido: false };
}

/** Espelha baixa_manual_lote (0028 + guardas de 0110). */
function baixarManualLote(args: Row) {
  const lote = store.lotes_estoque.find((row) => Number(row.id) === Number(args.p_lote_id));
  if (!lote) throw new Error("Lote não encontrado.");
  const quantidade = Number(args.p_quantidade);
  const atual = Number(lote.quantidade_atual ?? 0);
  if (!(quantidade > 0)) throw new Error("Quantidade deve ser maior que zero.");
  if (!String(args.p_motivo ?? "").trim()) throw new Error("Informe o motivo da baixa manual.");
  if (lote.modelo_quantidade === "EMBALAGEM_FECHADA") {
    throw new Error("Lote de embalagens fechadas: use a baixa por embalagens (baixa_manual_embalagens).");
  }
  if (!["aceito", "em_uso"].includes(String(lote.status))) throw new Error("Só é possível baixar lote aceito ou em uso.");
  const vencimento = /^vencimento/i.test(String(args.p_motivo ?? "").trim());
  if (lote.validade && String(lote.validade) < hojeMock() && !vencimento) {
    throw new Error("Lote vencido: registre a baixa com o motivo Vencimento.");
  }
  if (quantidade > atual) throw new Error("Quantidade maior que o saldo atual do lote.");
  if (reservadoNoLote(Number(lote.id)) > atual - quantidade) {
    throw new Error("Há reserva ativa neste lote: é possível baixar no máximo o saldo não reservado.");
  }
  lote.quantidade_atual = atual - quantidade;
  lote.status = Number(lote.quantidade_atual) <= 0 ? "consumido" : "em_uso";
  registrarSaidaManual(lote, quantidade, String(args.p_motivo), `lote ${lote.id}`);
}

/** Espelha baixa_manual_embalagens (0110), incluindo a idempotência por operacao_id. */
function baixarManualEmbalagens(args: Row) {
  const operacaoId = String(args.p_operacao_id ?? "");
  const quantidade = Number(args.p_quantidade);
  const esperada = Number(args.p_quantidade_esperada);
  const motivo = String(args.p_motivo ?? "").trim();
  if (!operacaoId || !Number.isInteger(quantidade) || quantidade <= 0 || !Number.isInteger(esperada) || esperada <= 0) {
    throw new Error("Informe o lote e uma quantidade inteira de embalagens maior que zero.");
  }
  if (!motivo) throw new Error("Informe o motivo da baixa.");
  const requisicao = { lote_id: Number(args.p_lote_id), quantidade, quantidade_esperada: esperada, motivo };
  const anterior = (store.eventos_status ?? []).find(
    (evento) => evento.entidade === "lote_embalagem_fechada" && evento.operacao_id === operacaoId,
  );
  if (anterior) {
    const payload = anterior.operacao_payload as { requisicao: unknown; resultado: Row };
    if (JSON.stringify(payload.requisicao) !== JSON.stringify(requisicao)) {
      throw new Error("Esta operação já foi registrada com dados diferentes.");
    }
    return { ...payload.resultado, repetido: true };
  }

  const lote = store.lotes_estoque.find((row) => Number(row.id) === Number(args.p_lote_id));
  if (!lote) throw new Error("Lote não encontrado.");
  if (lote.modelo_quantidade !== "EMBALAGEM_FECHADA") {
    throw new Error("Este lote é controlado por volume (modelo legado); use a baixa manual do lote.");
  }
  if (lote.status !== "aceito") throw new Error("Só é possível dar baixa em lote aceito.");
  if (lote.validade && String(lote.validade) < hojeMock() && !/^vencimento/i.test(String(args.p_motivo ?? "").trim())) {
    throw new Error("Lote vencido: registre a baixa com o motivo Vencimento.");
  }
  const atual = Number(lote.quantidade_atual ?? 0);
  if (atual !== esperada) throw new Error("A quantidade do lote mudou; recarregue e tente novamente.");
  if (quantidade > atual) throw new Error(`Quantidade maior que o saldo do lote (${atual} embalagens).`);
  const reservado = reservadoNoLote(Number(lote.id));
  if (reservado > atual - quantidade) {
    throw new Error(`Há reserva ativa neste lote: é possível baixar no máximo ${Math.max(0, Math.floor(atual - reservado))} embalagem(ns).`);
  }

  const restante = atual - quantidade;
  lote.quantidade_atual = restante;
  lote.status = restante === 0 ? "consumido" : "aceito";
  registrarSaidaManual(lote, quantidade, motivo, operacaoId);
  const resultado = {
    lote_id: lote.id,
    insumo_id: lote.insumo_id,
    quantidade_baixada: quantidade,
    quantidade_embalagens: restante,
    repetido: false,
  };
  store.eventos_status = [
    ...(store.eventos_status ?? []),
    {
      id: nextId("eventos_status"),
      entidade: "lote_embalagem_fechada",
      entidade_id: lote.id,
      de_status: String(atual),
      para_status: String(restante),
      observacao: `baixa manual: ${motivo}`,
      operacao_id: operacaoId,
      operacao_payload: { requisicao, resultado },
    },
  ];
  return resultado;
}

function ajustarSaldoLote(args: Row) {
  const lote = store.lotes_estoque.find((row) => row.id === args.p_lote_id);
  if (!lote) return;
  lote.quantidade_atual = Number(args.p_quantidade_nova);
  if (Number(lote.quantidade_atual) <= 0) lote.status = "consumido";
}

/**
 * Espelha `sincronizar_demanda_grupos` (migration 0104): substitui o
 * conjunto de grupos da demanda de uma vez, com rollback em caso de falha.
 */
function sincronizarDemandaGrupos(args: Row) {
  const demandaId = Number(args.p_demanda_id);
  const grupos = Array.isArray(args.p_grupos) ? (args.p_grupos as Row[]) : [];
  const backup = {
    demanda_grupos_amostras: [...(store.demanda_grupos_amostras ?? [])],
    demanda_analises: [...(store.demanda_analises ?? [])],
  };

  try {
    const demanda = store.demandas_propostas?.find((row) => Number(row.id) === demandaId);
    if (!demanda) throw new Error(`Demanda ${demandaId} nao encontrada`);

    store.demanda_grupos_amostras = store.demanda_grupos_amostras ?? [];

    // p_grupos null preserva (migration 0106); só [] remove todos.
    if (args.p_grupos == null) {
      const existentes = store.demanda_grupos_amostras.filter(
        (row) => Number(row.demanda_id) === demandaId,
      );
      return {
        demanda_id: demandaId,
        grupos: existentes.length,
        chaves: Object.fromEntries(existentes.map((r) => [String(r.identificacao), Number(r.id)])),
        preservado: true,
      };
    }

    const preservados: number[] = [];
    const chaves: Record<string, number> = {};

    grupos.forEach((grupo, indice) => {
      const identificacao = String(grupo.identificacao ?? "").trim();
      if (!identificacao) throw new Error(`Grupo na posicao ${indice + 1} sem identificacao`);
      const quantidade = Number(grupo.quantidade_amostras);
      if (!(quantidade > 0)) throw new Error(`Grupo "${identificacao}" com quantidade invalida`);

      const payload = {
        demanda_id: demandaId,
        identificacao,
        tipo_matriz: grupo.tipo_matriz ?? null,
        quantidade_amostras: quantidade,
        unidade: grupo.unidade ?? "amostras",
        observacao: grupo.observacao ?? null,
        ordem: indice + 1,
      };

      const idExistente = grupo.id == null ? null : Number(grupo.id);
      let id: number;
      if (idExistente != null) {
        const atual = store.demanda_grupos_amostras.find(
          (row) => Number(row.id) === idExistente && Number(row.demanda_id) === demandaId,
        );
        if (!atual) throw new Error(`Grupo ${idExistente} nao pertence a demanda ${demandaId}`);
        Object.assign(atual, payload);
        id = idExistente;
      } else {
        id = nextId("demanda_grupos_amostras");
        store.demanda_grupos_amostras.push({ id, ...payload });
      }
      preservados.push(id);
      if (grupo.chave) chaves[String(grupo.chave)] = id;
    });

    const removidos = store.demanda_grupos_amostras
      .filter((row) => Number(row.demanda_id) === demandaId && !preservados.includes(Number(row.id)))
      .map((row) => Number(row.id));

    store.demanda_grupos_amostras = store.demanda_grupos_amostras.filter(
      (row) => Number(row.demanda_id) !== demandaId || preservados.includes(Number(row.id)),
    );

    // espelha o "on delete set null" de demanda_analises.grupo_amostra_id
    for (const linha of store.demanda_analises ?? []) {
      if (removidos.includes(Number(linha.grupo_amostra_id))) linha.grupo_amostra_id = null;
    }

    return { demanda_id: demandaId, grupos: preservados.length, chaves };
  } catch (error) {
    store.demanda_grupos_amostras = backup.demanda_grupos_amostras;
    store.demanda_analises = backup.demanda_analises;
    throw error;
  }
}

/**
 * Espelha `salvar_demanda_com_grupos` (migration 0105): demanda, grupos e
 * associações análise↔grupo numa operação só, com rollback total em falha.
 */
function salvarDemandaComGrupos(args: Row) {
  const backup = {
    demandas_propostas: (store.demandas_propostas ?? []).map((r) => ({ ...r })),
    demanda_grupos_amostras: (store.demanda_grupos_amostras ?? []).map((r) => ({ ...r })),
    demanda_analises: (store.demanda_analises ?? []).map((r) => ({ ...r })),
  };

  try {
    const payload = (args.p_demanda ?? {}) as Row;
    const idEntrada = args.p_demanda_id == null ? null : Number(args.p_demanda_id);
    let demandaId: number;
    let criada = false;

    store.demandas_propostas = store.demandas_propostas ?? [];
    if (idEntrada == null) {
      demandaId = nextId("demandas_propostas");
      store.demandas_propostas.push({
        id: demandaId,
        status: "nova",
        modalidade: "analises",
        prioridade: "normal",
        data_solicitacao: new Date().toISOString().slice(0, 10),
        ...payload,
      });
      criada = true;
    } else {
      const atual = store.demandas_propostas.find((r) => Number(r.id) === idEntrada);
      if (!atual) throw new Error(`Demanda ${idEntrada} nao encontrada ou sem permissao de escrita.`);
      for (const [chave, valor] of Object.entries(payload)) {
        if (valor !== undefined) atual[chave] = valor;
      }
      demandaId = idEntrada;
    }

    const resGrupos = sincronizarDemandaGrupos({
      p_demanda_id: demandaId,
      p_grupos: args.p_grupos ?? [],
    });
    const chaves = (resGrupos.chaves ?? {}) as Record<string, number>;

    let analisesGravadas = 0;
    if (args.p_analises != null) {
      const analises = Array.isArray(args.p_analises) ? (args.p_analises as Row[]) : [];
      store.demanda_analises = (store.demanda_analises ?? []).filter(
        (r) => Number(r.demanda_id) !== demandaId,
      );
      for (const item of analises) {
        const codigo = String(item.codigo_analise ?? "").trim();
        if (!codigo) throw new Error("Item de analise sem codigo.");
        let grupoId: number | null = null;
        const chave = item.grupo_chave ? String(item.grupo_chave) : "";
        if (chave) {
          if (chaves[chave] == null) {
            throw new Error(
              `Analise ${codigo} referencia o grupo "${chave}", que nao existe nesta demanda.`,
            );
          }
          grupoId = chaves[chave];
        }
        store.demanda_analises.push({
          id: nextId("demanda_analises"),
          demanda_id: demandaId,
          codigo_analise: codigo,
          quantidade_amostras: Math.max(Number(item.quantidade_amostras) || 1, 1),
          origem_quantidade: item.origem_quantidade ?? "manual",
          status_custeio: item.status_custeio ?? "pendente",
          grupo_amostra_id: grupoId,
        });
        analisesGravadas += 1;
      }
    }

    return {
      demanda_id: demandaId,
      criada,
      grupos: resGrupos.grupos,
      chaves,
      analises: analisesGravadas,
    };
  } catch (error) {
    store.demandas_propostas = backup.demandas_propostas;
    store.demanda_grupos_amostras = backup.demanda_grupos_amostras;
    store.demanda_analises = backup.demanda_analises;
    throw error;
  }
}

/** Espelha `excluir_planejamento_rascunho` (migration 0104). */
function excluirPlanejamentoRascunho(args: Row) {
  const planId = Number(args.p_planejamento_id);
  const plano = store.planejamento?.find((row) => Number(row.id) === planId);
  if (!plano) throw new Error(`Planejamento ${planId} nao encontrado.`);
  if (plano.status_operacional !== "rascunho") {
    throw new Error(
      `Somente planejamento em rascunho pode ser excluido. Status atual: ${plano.status_operacional}.`,
    );
  }

  const vinculos = [
    ["reservas", store.reservas_estoque],
    ["equipamentos", store.equipamento_reservas],
    ["pedidos internos", store.pedidos_internos],
  ] as const;
  for (const [rotulo, tabela] of vinculos) {
    const total = (tabela ?? []).filter((row) => Number(row.planejamento_id) === planId).length;
    if (total > 0) {
      throw new Error(
        `Planejamento ${planId} possui vinculos (${rotulo}: ${total}) e nao pode ser excluido fisicamente.`,
      );
    }
  }

  const itens = (store.planejamento_itens ?? []).filter(
    (row) => Number(row.planejamento_id) === planId,
  ).length;
  store.planejamento_itens = (store.planejamento_itens ?? []).filter(
    (row) => Number(row.planejamento_id) !== planId,
  );
  store.planejamento = (store.planejamento ?? []).filter((row) => Number(row.id) !== planId);

  return { planejamento_id: planId, nome: plano.nome ?? null, itens_removidos: itens };
}

const STATUS_ITENS_EDITAVEIS = ["rascunho", "reservado"];

/**
 * Espelha o gatilho `trg_guardar_itens_planejamento_editavel` (0111): itens
 * só mudam com o plano em rascunho/reservado; mudança em plano reservado
 * marca `reserva_desatualizada`. Devolve o erro ou `null`.
 */
function guardarItensPlanejamento(itens: Row[]) {
  const planos = new Set(itens.map((item) => Number(item.planejamento_id)));
  const alvos: Row[] = [];
  for (const planId of planos) {
    const plano = store.planejamento?.find((row) => Number(row.id) === planId);
    if (!plano) return { message: `Planejamento ${planId} não encontrado.`, code: "P0002" };
    const status = String(plano.status_operacional ?? "rascunho");
    if (!STATUS_ITENS_EDITAVEIS.includes(status)) {
      return {
        message: `Itens só podem ser alterados com o plano em rascunho ou reservado (status atual: ${status}).`,
        code: "22023",
      };
    }
    alvos.push(plano);
  }
  for (const plano of alvos) {
    if (plano.status_operacional === "reservado") plano.reserva_desatualizada = true;
  }
  return null;
}

/** Espelha `trg_limpar_reserva_desatualizada` (0111). */
function limparReservaDesatualizada(reservas: Row[]) {
  for (const reserva of reservas) {
    if (!["reservado", "parcial"].includes(String(reserva.status))) continue;
    const plano = store.planejamento?.find((row) => valoresIguais(row.id, reserva.planejamento_id));
    if (plano) plano.reserva_desatualizada = false;
  }
}

function papelMockAtual() {
  const perfil = (store.perfis ?? []).find((row) => row.id === "user-e2e");
  return String(perfil?.papel ?? "laboratorio");
}

function exigirCoordenadorMock() {
  if (!papelAlcanca(papelMockAtual(), "coordenador")) {
    throw Object.assign(new Error(`Sem permissão: requer papel coordenador ou superior (atual: ${papelMockAtual()}).`), { code: "42501" });
  }
}

function motivoMock(args: Row, acao: string) {
  const motivo = String(args.p_motivo ?? "").trim();
  if (motivo.length < 3) {
    throw Object.assign(new Error(`Informe o motivo ${acao}.`), { code: "22023" });
  }
  return motivo;
}

function registrarEventoPlanoMock(planId: number, de: unknown, para: string, observacao: string) {
  store.eventos_status = [
    ...(store.eventos_status ?? []),
    {
      id: nextId("eventos_status"),
      entidade: "planejamento",
      entidade_id: planId,
      de_status: de ?? null,
      para_status: para,
      usuario: "admin@example.com",
      observacao,
      criado_em: new Date().toISOString(),
    },
  ];
}

/** Espelha `excluir_planejamento` (migration 0111): "Excluir se não houve baixa". */
function excluirPlanejamento(args: Row) {
  exigirCoordenadorMock();
  const motivo = motivoMock(args, "da exclusão");
  const planId = Number(args.p_planejamento_id);
  const plano = store.planejamento?.find((row) => Number(row.id) === planId);
  if (!plano) throw Object.assign(new Error(`Planejamento ${planId} não encontrado.`), { code: "P0002" });

  const status = String(plano.status_operacional ?? "rascunho");
  const doPlano = (tabela: string) =>
    (store[tabela] ?? []).filter((row) => Number(row.planejamento_id) === planId);
  const movimentos = [...(store.estoque_movimentacoes ?? []), ...(store.movimentacoes_estoque ?? [])];
  const houveBaixa =
    status === "em_execucao" ||
    status === "concluido" ||
    doPlano("reservas_estoque").some(
      (row) => row.status === "consumido" || Number(row.quantidade_consumida ?? 0) > 0,
    ) ||
    movimentos.some(
      (row) =>
        row.tipo === "saida" &&
        (row.referencia === `plano ${planId}` || String(row.referencia ?? "").startsWith(`plano ${planId};`)),
    );
  if (houveBaixa) {
    throw Object.assign(new Error("Já houve baixa de material neste plano. Só é possível cancelar."), { code: "22023" });
  }

  const pedidos = doPlano("pedidos_internos").filter((row) => row.status !== "cancelado");
  if (pedidos.length > 0) {
    throw Object.assign(
      new Error(
        `Cancele antes os pedidos internos vinculados ao plano: ${pedidos.map((row) => `#${row.id} (${row.status})`).join(", ")}.`,
      ),
      { code: "23503" },
    );
  }

  let reservasLiberadas = 0;
  for (const reserva of doPlano("reservas_estoque")) {
    if (["reservado", "parcial"].includes(String(reserva.status))) reservasLiberadas += 1;
  }
  const itens = doPlano("planejamento_itens").length;
  registrarEventoPlanoMock(planId, status, "excluido", `Plano "${plano.nome ?? "-"}" excluído. Motivo: ${motivo}`);

  for (const tabela of ["planejamento_itens", "reservas_estoque", "equipamento_reservas", "planejamento_lote_conferencias"]) {
    if (store[tabela]) store[tabela] = store[tabela].filter((row) => Number(row.planejamento_id) !== planId);
  }
  for (const pedido of store.pedidos_internos ?? []) {
    if (Number(pedido.planejamento_id) === planId) pedido.planejamento_id = null;
  }
  store.planejamento = (store.planejamento ?? []).filter((row) => Number(row.id) !== planId);

  return {
    planejamento_id: planId,
    nome: plano.nome ?? null,
    itens_removidos: itens,
    reservas_liberadas: reservasLiberadas,
    equipamentos_liberados: 0,
  };
}

/** Espelha `cancelar_planejamento` (migration 0111). */
function cancelarPlanejamento(args: Row) {
  exigirCoordenadorMock();
  const motivo = motivoMock(args, "do cancelamento");
  const planId = Number(args.p_planejamento_id);
  const plano = store.planejamento?.find((row) => Number(row.id) === planId);
  if (!plano) throw Object.assign(new Error(`Planejamento ${planId} não encontrado.`), { code: "P0002" });
  const status = String(plano.status_operacional ?? "rascunho");
  if (status === "concluido") {
    throw Object.assign(new Error("Planejamento concluído não pode ser cancelado."), { code: "22023" });
  }
  if (status === "cancelado") {
    throw Object.assign(new Error("Planejamento já está cancelado."), { code: "22023" });
  }
  for (const reserva of store.reservas_estoque ?? []) {
    if (Number(reserva.planejamento_id) === planId && ["reservado", "parcial"].includes(String(reserva.status))) {
      reserva.status = "cancelado";
    }
  }
  plano.status_operacional = "cancelado";
  registrarEventoPlanoMock(planId, status, "cancelado", `Plano cancelado. Motivo: ${motivo}`);
  return { planejamento_id: planId, status_anterior: status, status: "cancelado" };
}

/** Espelha `salvar_item_orcamento` (migration 0126): inclui, muda ou remove um item do módulo. */
function salvarItemOrcamentoMock(args: Row) {
  const orcamentoId = Number(args.p_orcamento_id);
  const codigo = String(args.p_codigo_analise ?? "").trim();
  const orcamento = store.orcamentos.find((row) => Number(row.id) === orcamentoId);
  if (!orcamento) throw Object.assign(new Error("Orçamento não encontrado."), { code: "P0002" });
  if (["enviado", "aprovado", "cancelado"].includes(String(orcamento.status))) {
    throw Object.assign(new Error("Análises e quantidades deste orçamento estão travadas (revisado, enviado, aprovado ou cancelado)."), { code: "22023" });
  }
  const doItem = (row: Row) => Number(row.orcamento_id) === orcamentoId && row.codigo_analise === codigo;
  const remover = !(Number(args.p_n_amostras) > 0);
  if (remover) {
    store.orcamento_itens = store.orcamento_itens.filter((row) => !doItem(row));
  } else {
    const payload = {
      n_amostras: Number(args.p_n_amostras),
      custo_unitario: args.p_custo_unitario,
      preco_unitario: args.p_preco_unitario,
      valor_snapshot: args.p_valor_snapshot ?? {},
    };
    const atual = store.orcamento_itens.find(doItem);
    if (atual) Object.assign(atual, payload);
    else store.orcamento_itens.push({ id: nextId("orcamento_itens"), orcamento_id: orcamentoId, codigo_analise: codigo, ...payload });
  }
  const itens = store.orcamento_itens.filter((row) => Number(row.orcamento_id) === orcamentoId).length;
  orcamento.custo_snapshot = args.p_custo_snapshot ?? {};
  orcamento.status_operacional = itens > 0 ? "preenchido" : "pendente";
  return { orcamento_id: orcamentoId, codigo_analise: codigo, removido: remover, itens };
}

function sincronizarDemandaAnalises(args: Row) {
  const demandaId = Number(args.p_demanda_id);
  const itens = Array.isArray(args.p_itens) ? args.p_itens as Row[] : [];
  const exigeLaboratorio = args.p_exige_laboratorio !== false;
  const backup = {
    demanda_analises: [...(store.demanda_analises ?? [])],
    orcamento_itens: [...(store.orcamento_itens ?? [])],
    orcamentos: [...(store.orcamentos ?? [])],
  };

  try {
    const demanda = store.demandas_propostas?.find((row) => Number(row.id) === demandaId);
    if (!demanda) throw new Error(`Demanda ${demandaId} nao encontrada`);
    if (itens.some((item) => item.codigo_analise === "FORCAR-FALHA-RPC")) {
      throw new Error("Falha simulada na RPC de sincronização");
    }

    let orcamento = store.orcamentos.find((row) => Number(row.demanda_id) === demandaId && row.status !== "cancelado");
    if (exigeLaboratorio) {
      if (orcamento && orcamento.status !== "rascunho") {
        throw new Error("Somente orcamento laboratorial em rascunho pode ser sincronizado pela demanda");
      }
      if (!orcamento) {
        orcamento = {
          id: nextId("orcamentos"),
          demanda_id: demandaId,
          tipo: "analises",
          cliente_nome: demanda.cliente_nome ?? demanda.titulo ?? "Cliente",
          status: "rascunho",
          criado_em: new Date().toISOString(),
        };
        store.orcamentos.push(orcamento);
      }
    }

    store.demanda_analises = (store.demanda_analises ?? []).filter((row) => Number(row.demanda_id) !== demandaId);
    for (const item of itens) {
      store.demanda_analises.push({
        id: nextId("demanda_analises"),
        demanda_id: demandaId,
        codigo_analise: item.codigo_analise,
        quantidade_amostras: item.quantidade_amostras,
        origem_quantidade: item.origem_quantidade ?? "padrao",
        status_custeio: item.status_custeio ?? "pendente",
      });
    }

    if (exigeLaboratorio && orcamento) {
      const codigos = itens.map((item) => item.codigo_analise);
      store.orcamento_itens = (store.orcamento_itens ?? []).filter(
        (row) => Number(row.orcamento_id) !== Number(orcamento.id) || codigos.includes(row.codigo_analise),
      );
      for (const item of itens) {
        const existente = store.orcamento_itens.find(
          (row) => Number(row.orcamento_id) === Number(orcamento?.id) && row.codigo_analise === item.codigo_analise,
        );
        const payload = {
          orcamento_id: orcamento.id,
          codigo_analise: item.codigo_analise,
          n_amostras: item.quantidade_amostras,
          custo_unitario: item.custo_unitario ?? 0,
          preco_unitario: item.preco_unitario ?? 0,
          valor_snapshot: item.valor_snapshot ?? {},
        };
        if (existente) Object.assign(existente, payload);
        else store.orcamento_itens.push({ id: nextId("orcamento_itens"), ...payload });
      }
      orcamento.status_operacional = itens.length > 0 ? "preenchido" : "pendente";
      orcamento.status_operacional_atualizado_em = new Date().toISOString();
    }

    return {
      registradas: itens.length,
      pendentes: itens.filter((item) => item.status_custeio !== "disponivel").length,
      orcamento_id: orcamento?.id ?? null,
    };
  } catch (error) {
    store.demanda_analises = backup.demanda_analises;
    store.orcamento_itens = backup.orcamento_itens;
    store.orcamentos = backup.orcamentos;
    throw error;
  }
}

function emitirOrcamentoFinalTransacional(args: Row) {
  const demandaId = Number(args.p_demanda_id);
  const versoesDaDemanda = (store.orcamento_final_versoes ?? []).filter((row) => Number(row.demanda_id) === demandaId);
  const versao = Math.max(0, ...versoesDaDemanda.map((row) => Number(row.versao) || 0)) + 1;
  const id = nextId("orcamento_final_versoes");
  // 0204: número corrido a partir de 106; a versão só aparece da segunda em diante
  store.proposta_numeros ??= [];
  let numerada = store.proposta_numeros.find((row) => Number(row.demanda_id) === demandaId);
  if (!numerada) {
    numerada = { demanda_id: demandaId, numero: Math.max(105, ...store.proposta_numeros.map((row) => Number(row.numero))) + 1 };
    store.proposta_numeros.push(numerada);
  }
  const numero = `${numerada.numero}/2026${versao > 1 ? `-v${versao}` : ""}`;
  const criadoEm = new Date().toISOString();
  const validadeDias = Number(args.p_validade_dias ?? 30);
  const validoAte = new Date(Date.now() + validadeDias * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // como o banco (0126): a nova emissão substitui todas as versões vivas ainda não aprovadas
  store.orcamento_final_versoes = (store.orcamento_final_versoes ?? []).map((row) =>
    Number(row.demanda_id) === demandaId && ["emitido", "enviado", "alterado_reenviado"].includes(String(row.status))
      ? { ...row, status: "substituido", substituido_em: criadoEm }
      : row,
  );

  const versaoFinal = {
    id,
    demanda_id: demandaId,
    versao,
    numero,
    status: "emitido",
    total_laboratorio_custo: args.p_total_laboratorio_custo,
    total_laboratorio_preco: args.p_total_laboratorio_preco,
    total_projeto_custo: args.p_total_projeto_custo,
    total_projeto_final: args.p_total_projeto_final,
    total_final: args.p_total_final,
    snapshot: args.p_snapshot,
    parametros: args.p_parametros,
    criado_por: args.p_criado_por,
    criado_em: criadoEm,
    valido_ate: validoAte,
    validade_dias: validadeDias,
    textos_proposta: null,
  };
  store.orcamento_final_versoes.push(versaoFinal);

  store.demandas_propostas = (store.demandas_propostas ?? []).map((row) =>
    Number(row.id) === demandaId ? { ...row, status: "orcada", atualizado_em: criadoEm } : row,
  );
  store.eventos_status = [
    ...(store.eventos_status ?? []),
    {
      id: nextId("eventos_status"),
      entidade_tipo: "demanda_proposta",
      entidade_id: demandaId,
      status_novo: "orcada",
      observacao: `Versao final ${numero} emitida via mock e2e.`,
      criado_em: criadoEm,
      usuario_email: args.p_usuario_email ?? null,
    },
  ];

  return { versao_id: id, versao, numero };
}

// Espelha as transições de public.transicionar_orcamento_projeto (migration 0090).
const TRANSICOES_ORCAMENTO_PROJETO: Record<string, string[]> = {
  rascunho: ["enviado", "cancelado"],
  enviado: ["aprovado", "recusado", "cancelado"],
  recusado: ["rascunho", "cancelado"],
  aprovado: ["cancelado"],
};

function transicionarOrcamentoProjeto(args: Row) {
  const id = Number(args.p_orcamento_projeto_id);
  const destino = String(args.p_status_destino);
  const projeto = (store.orcamento_projetos ?? []).find((row) => Number(row.id) === id);
  if (!projeto) throw new Error("Orçamento de projeto não encontrado.");
  const origem = String(projeto.status ?? "rascunho");
  if (origem === destino) return { status_origem: origem, status_destino: destino, alterado: false };
  if (!(TRANSICOES_ORCAMENTO_PROJETO[origem] ?? []).includes(destino)) {
    throw new Error(`Transição de status não permitida: ${origem} -> ${destino}.`);
  }
  projeto.status = destino;
  store.eventos_status = [
    ...(store.eventos_status ?? []),
    {
      id: nextId("eventos_status"),
      entidade: "orcamento_projeto",
      entidade_id: id,
      de_status: origem,
      para_status: destino,
      usuario: "admin@example.com",
      observacao: args.p_observacao ?? null,
      criado_em: new Date().toISOString(),
    },
  ];
  return { status_origem: origem, status_destino: destino, alterado: true };
}

/**
 * Cliente administrativo do mock E2E: cria e remove contas no mesmo armazém de
 * perfis que a tela de Usuários e os campos de coordenador leem. O trigger do
 * banco cria o perfil com a função padrão; a action ajusta nome e função.
 */
export function createMockAdminClient() {
  const base = createMockSupabaseClient();
  return {
    ...base,
    auth: {
      admin: {
        createUser: async (dados: { email: string; user_metadata?: { nome?: string } }) => {
          const email = String(dados.email).toLowerCase();
          if ((store.perfis ?? []).some((perfil) => String(perfil.email ?? "").toLowerCase() === email)) {
            return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
          }
          const id = `00000000-0000-4000-8000-${String((store.perfis ?? []).length + 1000).padStart(12, "0")}`;
          store.perfis = [
            ...(store.perfis ?? []),
            { id, nome: dados.user_metadata?.nome ?? null, email, papel: "laboratorio", suspenso: false },
          ];
          return { data: { user: { id, email } }, error: null };
        },
        deleteUser: async (id: string) => {
          store.perfis = (store.perfis ?? []).filter((perfil) => perfil.id !== id);
          return { data: null, error: null };
        },
        updateUserById: async () => ({ data: null, error: null }),
      },
    },
  };
}

/** Storage simulado: guarda só o caminho; o link assinado aponta para um endereço fictício. */
const mockStorage = {
  from: (bucket: string) => ({
    upload: async (path: string) => {
      (store.__storage ??= []).push({ bucket, path });
      return { data: { path }, error: null };
    },
    download: async (path: string) =>
      (store.__storage ?? []).some((o) => o.bucket === bucket && o.path === path)
        ? { data: new Blob(["%PDF-1.4 simulado"], { type: "application/pdf" }), error: null }
        : { data: null, error: { message: "Object not found" } },
    remove: async (paths: string[]) => {
      store.__storage = (store.__storage ?? []).filter((o) => o.bucket !== bucket || !paths.includes(String(o.path)));
      return { data: paths.map((path) => ({ name: path })), error: null };
    },
    createSignedUrl: async (path: string) => ({
      data: { signedUrl: `/simulado/storage/${bucket}/${encodeURIComponent(path)}` },
      error: null,
    }),
  }),
};

export function createMockSupabaseClient(sessao: SessaoMock = {}) {
  return {
    auth: {
      getUser: async () => ({ data: { user: { id: MOCK_USER_ID, email: "admin@example.com" } }, error: null }),
    },
    storage: mockStorage,
    from: (table: string) => new MockQuery(table, sessao),
    rpc: async (fn: string, args: Row = {}) => {
      // Permissão efetiva e leituras sigilosas (migration 0112).
      if (fn === "tem_permissao") return { data: mockTemPermissao(args.p_chave, sessao), error: null };
      if (fn === "minhas_permissoes") return { data: mockMinhasPermissoes(sessao), error: null };
      // "Aguardando você" e leitura por usuário (migration 0128).
      if (fn === "aguardando_voce") return { data: mockAguardandoVoce(sessao), error: null };
      if (fn === "marcar_todas_notificacoes_lidas") {
        const agora = new Date().toISOString();
        const pendentes = mockMinhasNotificacoes().filter((row) => row.status === "nao_lida");
        for (const row of pendentes) {
          store.notificacoes_leituras = [
            ...(store.notificacoes_leituras ?? []),
            { notificacao_id: row.id, user_id: MOCK_USER_ID, lida_em: agora, arquivada_em: null },
          ];
        }
        return { data: pendentes.length, error: null };
      }
      if (fn === "tecnicos_remuneracao") {
        const pode = podeVerSalarioMock(sessao);
        return {
          data: [...(store.tecnicos ?? [])]
            .sort((a, b) => Number(a.id) - Number(b.id))
            .map((tecnico) => ({ id: tecnico.id, valor_mes: pode ? tecnico.valor_mes : null })),
          error: null,
        };
      }
      // 0169: quem aprova cada etapa (mesma forma do JSON do banco)
      if (fn === "aprovadores_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: null };
        const aprovadores = Number(pedido.fluxo ?? 1) === 2 ? mockAprovadoresFluxo2(pedido) : mockAprovadoresPedido(pedido);
        // 0191: nas duas ordens, a tela recebe quem fecha a compra (o financeiro)
        return { data: { ...aprovadores, fechamento: mockFinanceiroCompras(sessao) }, error: null };
      }
      // 0188: envio do pedido da ordem nova (versão simples; as regras completas estão no teste SQL)
      if (fn === "enviar_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const erro = (message: string) => ({ data: null, error: { message, code: "22023" } });
        if (Number(pedido.fluxo ?? 1) !== 2) return erro('Este pedido segue a ordem antiga de aprovações: use "Enviar para validação".');
        if (!["rascunho", "ajuste_solicitante"].includes(String(pedido.status))) {
          return erro("Só pedido em rascunho ou devolvido para ajuste é enviado para aprovação.");
        }
        const itens = ((store.pedidos_internos_itens ?? []) as Row[]).filter((row) => Number(row.pedido_interno_id) === Number(pedido.id));
        if (!itens.length) return erro("Inclua ao menos um item antes de enviar.");
        if (!String(pedido.justificativa ?? "").trim()) return erro("Escreva a justificativa técnica antes de enviar.");
        if (pedido.area_id == null) return erro("Escolha o laboratório ou o campo do pedido (Editar, no topo do pedido): é a primeira aprovação.");
        const ap = mockAprovadoresFluxo2(pedido);
        if (!mockTemPermissao("compras.conduzir", sessao)) {
          const trava = ap.falta_laboratorio ?? ap.falta_coordenador;
          if (trava) return erro(String(trava));
        }
        // 0189/0190: os orçamentos não vão no pedido; vêm na cotação, depois das três aprovações
        const origem = String(pedido.status);
        const volta = origem === "ajuste_solicitante" && pedido.devolvido_na_etapa && pedido.devolvido_na_etapa !== "aguardando_area"
          ? String(pedido.devolvido_na_etapa)
          : null;
        const destino = volta ?? "aguardando_area";
        if (!volta) Object.assign(pedido, { aprovacao_area_em: null, aprovacao_area_por: null, aprovacao_financeiro_em: null, aprovacao_financeiro_por: null });
        const agora = new Date().toISOString();
        Object.assign(pedido, { status: destino, devolvido_na_etapa: null, enviado_validacao_em: agora, atualizado_em: agora });
        store.pedidos_internos_aprovacoes = [...(store.pedidos_internos_aprovacoes ?? []), {
          id: nextId("pedidos_internos_aprovacoes"), pedido_interno_id: pedido.id,
          etapa: origem === "rascunho" ? "Envio para aprovação" : "Reenvio depois do ajuste", decisao: "registrado",
          responsavel: "admin@example.com", papel: "admin", comentario: null, status_origem: origem, status_destino: destino, criado_em: agora,
        }];
        store.eventos_status = [...(store.eventos_status ?? []), {
          id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: origem,
          para_status: destino, usuario: "admin@example.com", criado_em: agora, observacao: null,
        }];
        return { data: { status_origem: origem, status_destino: destino, aprovacoes_mantidas: Boolean(volta), mudou: [] }, error: null };
      }
      // 0188/0190: aprovar ou devolver na vez do laboratório ou campo, do financeiro,
      // do projeto ou na conferência da cotação pelo financeiro
      if (fn === "decidir_aprovacao_pedido") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const erro = (message: string, code = "22023") => ({ data: null, error: { message, code } });
        const etapas: Record<string, string> = {
          aguardando_area: "Aprovação do laboratório ou campo",
          aguardando_financeiro: "Aprovação financeira",
          aguardando_projeto: "Aprovação do coordenador do projeto",
          aguardando_conferencia: "Conferência da cotação pelo financeiro",
        };
        const origem = String(pedido.status);
        const etapa = etapas[origem];
        if (Number(pedido.fluxo ?? 1) !== 2 || !etapa) {
          return erro("Este pedido não está esperando uma aprovação (laboratório ou campo, financeiro, projeto ou conferência da cotação). A tela foi atualizada.");
        }
        const obs = String(args.p_observacao ?? "").trim() || null;
        const agora = new Date().toISOString();
        const registrar = (decisao: string, destino: string, comentario: string | null) => {
          store.pedidos_internos_aprovacoes = [...(store.pedidos_internos_aprovacoes ?? []), {
            id: nextId("pedidos_internos_aprovacoes"), pedido_interno_id: pedido.id, etapa, decisao,
            responsavel: "admin@example.com", papel: "admin", comentario, status_origem: origem, status_destino: destino, criado_em: agora,
          }];
          store.eventos_status = [...(store.eventos_status ?? []), {
            id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: origem,
            para_status: destino, usuario: "admin@example.com", criado_em: agora, observacao: comentario,
          }];
        };
        if (args.p_decisao === "devolvido") {
          if (!obs) return erro("Escreva o que precisa ser corrigido: quem pediu recebe este texto.");
          // 0190: na conferência, volta só a cotação; as três aprovações ficam
          if (origem === "aguardando_conferencia") {
            Object.assign(pedido, { status: "aguardando_cotacao", atualizado_em: agora });
            registrar("devolvido", "aguardando_cotacao", obs);
            return { data: { pedido_id: pedido.id, decisao: "devolvido", etapa, status_origem: origem, status_destino: "aguardando_cotacao" }, error: null };
          }
          Object.assign(pedido, { status: "ajuste_solicitante", devolvido_na_etapa: origem, atualizado_em: agora });
          registrar("devolvido", "ajuste_solicitante", obs);
          return { data: { pedido_id: pedido.id, decisao: "devolvido", etapa, status_origem: origem, status_destino: "ajuste_solicitante" }, error: null };
        }
        let destino = "";
        let fonte: string | null = null;
        let textoProjeto: string | null = null;
        let verba: { id: number | null; nome: string | null; trocou: boolean } | null = null;
        if (origem === "aguardando_area") {
          destino = "aguardando_financeiro";
          Object.assign(pedido, { aprovacao_area_em: agora, aprovacao_area_por: "admin@example.com" });
        } else if (origem === "aguardando_financeiro") {
          const dados = (args.p_dados ?? {}) as Row;
          const pedida = String(dados.fonte_recurso ?? "").trim().toLowerCase();
          const achada = ((store.fontes_recurso ?? []) as Row[]).find((row) => row.ativo !== false && String(row.nome).toLowerCase() === pedida);
          if (!pedida) return erro("Escolha a fonte de pagamento (Ineo, Funpar, ATGC, CNPq ou outra cadastrada).");
          if (!achada) return erro("Fonte de pagamento fora da lista. Cadastre-a em Cadastros > Fontes de pagamento.");
          fonte = String(achada.nome);
          // 0194: o financeiro indica o projeto da verba; sem a chave, vale o projeto do pedido
          const verbaTxt = String(dados.projeto_verba_id ?? "").trim();
          if (verbaTxt && !/^[0-9]{1,18}$/.test(verbaTxt)) return erro("Projeto da verba inválido. Atualize a página e escolha o projeto na lista.");
          const verbaId = verbaTxt ? Number(verbaTxt) : pedido.projeto_id == null ? null : Number(pedido.projeto_id);
          const projetoVerba = verbaId == null ? null : ((store.projetos ?? []) as Row[]).find((row) => Number(row.id) === verbaId);
          if (verbaId != null && !projetoVerba) return erro("O projeto da verba escolhido não existe mais. Atualize a página e escolha outro.");
          const trocou = (verbaId ?? null) !== (pedido.projeto_id == null ? null : Number(pedido.projeto_id));
          if (trocou && projetoVerba && ["concluido", "cancelado"].includes(String(projetoVerba.status))) {
            return erro(`O projeto "${projetoVerba.nome}" está ${projetoVerba.status === "concluido" ? "concluído" : "cancelado"} e não recebe pedido novo. Escolha outro projeto da verba.`);
          }
          const pedidoPara = pedido.projeto_solicitado_id ?? pedido.projeto_id ?? null;
          const solicitado = pedidoPara != null && Number(pedidoPara) !== verbaId ? Number(pedidoPara) : null;
          const nomeSolicitado = solicitado == null ? null : ((store.projetos ?? []) as Row[]).find((row) => Number(row.id) === solicitado)?.nome;
          textoProjeto = !projetoVerba
            ? null
            : solicitado != null
              ? `Projeto da verba: ${projetoVerba.nome} (o pedido foi aberto para ${nomeSolicitado ?? `#${solicitado}`}).`
              : trocou
                ? `Projeto da verba: ${projetoVerba.nome} (o pedido foi aberto sem projeto).`
                : `Projeto da verba: ${projetoVerba.nome}.`;
          verba = { id: verbaId, nome: projetoVerba ? String(projetoVerba.nome) : null, trocou };
          // 0190: depois do financeiro, o coordenador do projeto
          destino = "aguardando_projeto";
          Object.assign(pedido, {
            fonte_recurso: fonte, rubrica: String(dados.rubrica ?? "").trim() || pedido.rubrica || null,
            analisado_em: agora, aprovacao_financeiro_em: agora, aprovacao_financeiro_por: "admin@example.com",
            projeto_id: verbaId, projeto_solicitado_id: solicitado,
            projeto_verba_definido_em: projetoVerba ? agora : null,
            projeto_verba_definido_por: projetoVerba ? "admin@example.com" : null,
            // a tabela embutida vem escrita na linha
            ...(trocou && projetoVerba
              ? {
                  projetos: { nome: projetoVerba.nome },
                  coordenador_projeto_nome: projetoVerba.coordenador_nome ?? projetoVerba.coordenador ?? null,
                  coordenador_projeto_email: projetoVerba.coordenador_email ?? null,
                }
              : {}),
          });
        } else if (origem === "aguardando_projeto") {
          // 0190: a última das três aprovações; depois, quem pediu faz a cotação
          destino = "aguardando_cotacao";
          Object.assign(pedido, { validado_em: agora, aprovado_coordenador_em: agora, aprovador_coordenador: "admin@example.com" });
        } else {
          // 0190: o financeiro confere a cotação e libera a compra
          const falta = mockFaltaNaCotacao(pedido.id, null);
          if (falta) return erro("A cotação está incompleta: são precisos 3 orçamentos de fornecedores diferentes, cada um com o documento. Devolva a cotação a quem pediu para completar.");
          if (!((store.pedidos_internos_cotacoes ?? []) as Row[]).some((row) => Number(row.pedido_interno_id) === Number(pedido.id) && row.escolhida)) {
            return erro("Escolha um dos orçamentos antes de liberar a compra.");
          }
          destino = "aprovado_para_compra";
          // a compra formal nasce aprovada, com o fornecedor do orçamento escolhido
          const escolhida = ((store.pedidos_internos_cotacoes ?? []) as Row[]).find(
            (row) => Number(row.pedido_interno_id) === Number(pedido.id) && row.escolhida,
          );
          if (!pedido.pedido_compra_id) {
            const compraId = nextId("pedidos_compra");
            store.pedidos_compra = [...(store.pedidos_compra ?? []), {
              id: compraId, status: "aprovado", projeto_id: pedido.projeto_id ?? null, solicitante: pedido.solicitante ?? null,
              aprovador: "admin@example.com", data_solicitacao: agora.slice(0, 10), data_aprovacao: agora.slice(0, 10),
              data_prevista_entrega: null, criado_em: agora, fornecedor_id: escolhida?.fornecedor_id ?? null, compra_origem_id: null,
              fornecedores: escolhida ? { nome: escolhida.fornecedor_nome } : null,
              observacao: `Formalizado a partir do pedido interno #${pedido.id}: ${pedido.titulo}`,
            }];
            pedido.pedido_compra_id = compraId;
          }
          Object.assign(pedido, { aprovacao_final_em: agora, cotacao_conferida_em: agora, cotacao_conferida_por: "admin@example.com" });
        }
        Object.assign(pedido, { status: destino, atualizado_em: agora });
        registrar("aprovado", destino, [fonte ? `Fonte: ${fonte}.` : null, textoProjeto, obs].filter(Boolean).join(" ") || null);
        return {
          data: {
            pedido_id: pedido.id, decisao: "aprovado", etapa, status_origem: origem, status_destino: destino,
            pedido_compra_id: pedido.pedido_compra_id ?? null,
            projeto_verba_id: verba?.id ?? null, projeto_verba_nome: verba?.nome ?? null, projeto_verba_trocado: verba?.trocou ?? false,
          },
          error: null,
        };
      }
      // 0190: quem pediu envia a cotação (3 orçamentos com documento) ao financeiro, que confere
      if (fn === "enviar_cotacao_pedido") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        if (Number(pedido.fluxo ?? 1) !== 2 || pedido.status !== "aguardando_cotacao") {
          return { data: null, error: { message: "Este pedido não está na cotação. A tela foi atualizada.", code: "22023" } };
        }
        const falta = mockFaltaNaCotacao(pedido.id, "no envio da cotação");
        if (falta) return { data: null, error: { message: falta, code: "22023" } };
        const escolhida = ((store.pedidos_internos_cotacoes ?? []) as Row[]).find(
          (row) => Number(row.pedido_interno_id) === Number(pedido.id) && row.escolhida,
        );
        const agora = new Date().toISOString();
        Object.assign(pedido, { status: "aguardando_conferencia", orcamentos_em: agora, atualizado_em: agora });
        const comentario = `3 orçamentos; escolhido: ${escolhida?.fornecedor_nome ?? "—"}.`;
        store.pedidos_internos_aprovacoes = [...(store.pedidos_internos_aprovacoes ?? []), {
          id: nextId("pedidos_internos_aprovacoes"), pedido_interno_id: pedido.id, etapa: "Cotação do solicitante", decisao: "registrado",
          responsavel: "admin@example.com", papel: "admin", comentario, status_origem: "aguardando_cotacao", status_destino: "aguardando_conferencia", criado_em: agora,
        }];
        store.eventos_status = [...(store.eventos_status ?? []), {
          id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: "aguardando_cotacao",
          para_status: "aguardando_conferencia", usuario: "admin@example.com", criado_em: agora, observacao: comentario,
        }];
        return { data: { pedido_id: pedido.id, status_origem: "aguardando_cotacao", status_destino: "aguardando_conferencia", fornecedor: escolhida?.fornecedor_nome ?? null }, error: null };
      }
      if (fn === "decidir_coordenacao_laboratorio") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        if (pedido.status !== "validado" || pedido.natureza !== "material_consumo_lab" || pedido.aprovacao_area_em) {
          return { data: null, error: { message: "Este pedido não está aguardando a coordenação do laboratório.", code: "22023" } };
        }
        if (args.p_decisao === "devolvido") {
          if (!String(args.p_observacao ?? "").trim()) return { data: null, error: { message: "Escreva o motivo da devolução.", code: "22023" } };
          pedido.status = "ajuste_solicitante";
        } else {
          pedido.aprovacao_area_em = new Date().toISOString();
          pedido.aprovacao_area_por = "admin@example.com";
        }
        return { data: { pedido_id: pedido.id, decisao: args.p_decisao }, error: null };
      }
      // 0186: reprovar encerra o pedido (versão simples; as regras completas estão no teste SQL)
      if (fn === "reprovar_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const motivo = String(args.p_motivo ?? "").trim();
        if (!motivo) return { data: null, error: { message: "Escreva o motivo da reprovação: o solicitante recebe este texto.", code: "22023" } };
        const aguardaLab = pedido.status === "validado" && pedido.natureza === "material_consumo_lab" && !pedido.aprovacao_area_em;
        const etapasFluxo2: Record<string, string> = {
          aguardando_area: "Aprovação do laboratório ou campo",
          aguardando_financeiro: "Aprovação financeira",
          aguardando_projeto: "Aprovação do coordenador do projeto",
          aguardando_cotacao: "Cotação do solicitante",
          aguardando_conferencia: "Conferência da cotação pelo financeiro",
        };
        const etapa = etapasFluxo2[String(pedido.status)] ?? (
          pedido.status === "em_validacao"
            ? "Validação das especificações técnicas"
            : aguardaLab
              ? "Aprovação da coordenação do laboratório"
              : ["formalizado", "analise_administrativa"].includes(String(pedido.status))
                ? "Análise de fonte de recurso, rubrica e conformidade"
                : null);
        if (!etapa) return { data: null, error: { message: "Este pedido não está esperando aprovação. Para encerrar, use Cancelar.", code: "22023" } };
        const agora = new Date().toISOString();
        const origem = pedido.status;
        Object.assign(pedido, { status: "cancelado", atualizado_em: agora });
        store.pedidos_internos_aprovacoes = [...(store.pedidos_internos_aprovacoes ?? []), {
          id: nextId("pedidos_internos_aprovacoes"), pedido_interno_id: pedido.id, etapa, decisao: "reprovado",
          responsavel: "admin@example.com", comentario: motivo, status_origem: origem, status_destino: "cancelado", criado_em: agora,
        }];
        store.eventos_status = [...(store.eventos_status ?? []), {
          id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: origem,
          para_status: "cancelado", usuario: "admin@example.com", criado_em: agora, observacao: `Reprovado: ${motivo}`,
        }];
        return { data: { pedido_id: pedido.id, etapa, status_origem: origem }, error: null };
      }
      // 0186: apagar vale em qualquer etapa, menos quando já chegou material no estoque
      if (fn === "excluir_pedido_interno") {
        if (!mockTemPermissao("pedido.aprovar", sessao)) {
          return { data: null, error: { message: "Sem permissão para esta ação (pedido.aprovar).", code: "42501" } };
        }
        const id = Number(args.p_pedido_id);
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === id);
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const itens = ((store.pedidos_internos_itens ?? []) as Row[]).filter((item) => Number(item.pedido_interno_id) === id);
        if (pedido.recebido_em || itens.some((item) => item.recebido_em)) {
          return { data: null, error: { message: "Já chegou material deste pedido no estoque, e o histórico do estoque depende dele. Ele não pode ser apagado: use Cancelar.", code: "22023" } };
        }
        const doPedido = (row: Row) => Number(row.pedido_interno_id) !== id;
        store.pedidos_internos = (store.pedidos_internos ?? []).filter((row) => Number(row.id) !== id);
        store.pedidos_internos_itens = (store.pedidos_internos_itens ?? []).filter(doPedido);
        store.pedidos_internos_aprovacoes = (store.pedidos_internos_aprovacoes ?? []).filter(doPedido);
        return { data: { pedido_id: id, pedido_compra_id: pedido.pedido_compra_id ?? null, status_origem: pedido.status, arquivos: [] }, error: null };
      }
      // 0204: apagar orçamento. Versão curta (orçamento e versões); as regras completas estão no teste SQL.
      if (fn === "situacao_exclusao_orcamentos" || fn === "excluir_orcamento") {
        const pode = mockTemPermissao("orcamentos.cancelar", sessao);
        const perfil = (store.perfis ?? []).find((item) => item.id === MOCK_USER_ID);
        const podeEnviados = (sessao.papel ?? perfil?.papel) === "admin";
        const versoes = (store.orcamento_final_versoes ?? []) as Row[];
        const foram = new Set(
          versoes
            .filter(
              (v) =>
                !["emitido", "substituido", "cancelado"].includes(String(v.status)) ||
                (store.orcamento_projeto_links ?? []).some((link) => valoresIguais(link.orcamento_final_versao_id, v.id)),
            )
            .map((v) => Number(v.demanda_id)),
        );
        if (fn === "situacao_exclusao_orcamentos") {
          return { data: { pode, pode_enviados: podeEnviados, autorizados: "Pessoa autorizada E2E", enviados: [...foram] }, error: null };
        }
        const id = Number(args.p_demanda_id);
        const demanda = (store.demandas_propostas ?? []).find((row) => Number(row.id) === id);
        const recusa = !pode
          ? "Você não tem permissão para apagar orçamentos."
          : !demanda
            ? "Orçamento não encontrado. Atualize a página."
            : foram.has(id) && !podeEnviados
              ? "A proposta deste orçamento já foi ao cliente. Só Pessoa autorizada E2E pode apagar."
              : foram.has(id) && args.p_ciente_enviado !== true
                ? "A proposta já foi ao cliente. Confirme que está ciente antes de apagar."
                : null;
        if (recusa) return { data: null, error: { message: recusa, code: pode && demanda ? "22023" : "42501" } };
        const numeros = versoes.filter((v) => Number(v.demanda_id) === id).map((v) => String(v.numero));
        store.orcamento_final_versoes = versoes.filter((v) => Number(v.demanda_id) !== id);
        store.demanda_analises = (store.demanda_analises ?? []).filter((row) => Number(row.demanda_id) !== id);
        store.demandas_propostas = (store.demandas_propostas ?? []).filter((row) => Number(row.id) !== id);
        return { data: { copia_id: 1, titulo: demanda!.titulo, numeros, foi_ao_cliente: foram.has(id) }, error: null };
      }
      // 0201: apagar o histórico de compras. Versão curta (pedido, compra ligada e compra de
      // pendência); as regras completas e o estoque intacto estão no teste SQL da 0201.
      if (fn === "previa_historico_compras" || fn === "apagar_historico_compras") {
        const perfil = (store.perfis ?? []).find((item) => item.id === MOCK_USER_ID);
        if ((sessao.papel ?? perfil?.papel) !== "admin") {
          return { data: null, error: { message: "Só o administrador apaga o histórico de compras.", code: "42501" } };
        }
        const pedidos = (store.pedidos_internos ?? []) as Row[];
        const compras = (store.pedidos_compra ?? []) as Row[];
        const encerrado = (row: Row) => ["compra_concluida", "cancelado", "recebido"].includes(String(row.status));
        if (fn === "previa_historico_compras") {
          const daCompra = (id: unknown): Row[] =>
            compras.filter((c) => Number(c.id) === Number(id)).concat(compras.filter((c) => c.compra_origem_id != null && Number(c.compra_origem_id) === Number(id)));
          const ligadas = new Set<number>();
          const dia = (valor: unknown) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(String(valor)));
          const compraNaTela = (c: Row) => ({ id: c.id, status: c.status, fornecedor: (c.fornecedores as Row | null)?.nome ?? null });
          const nomeProjeto = (id: unknown) => (store.projetos ?? []).find((p) => Number(p.id) === Number(id))?.nome ?? null;
          const dosPedidos = pedidos.map((p) => {
            const suas = p.pedido_compra_id == null ? [] : daCompra(p.pedido_compra_id);
            for (const c of suas) ligadas.add(Number(c.id));
            return {
              chave: `pedido-${p.id}`, data: dia(p.criado_em), encerrado: encerrado(p) && suas.every(encerrado),
              pedidos: [{ id: p.id, titulo: p.titulo, status: p.status }], compras: suas.map(compraNaTela),
              solicitante: p.solicitante ?? null, projeto: nomeProjeto(p.projeto_id), documentos: 0, lotes: 0,
            };
          });
          const soCompra = compras.filter((c) => !ligadas.has(Number(c.id))).map((c) => ({
            chave: `compra-${c.id}`, data: c.data_solicitacao, encerrado: encerrado(c), pedidos: [], compras: [compraNaTela(c)],
            solicitante: c.solicitante ?? null, projeto: nomeProjeto(c.projeto_id), documentos: 0, lotes: 0,
          }));
          return { data: [...dosPedidos, ...soCompra].sort((a, b) => String(b.data).localeCompare(String(a.data))), error: null };
        }
        const idsPedidos = new Set(((args.p_pedidos ?? []) as number[]).map(Number));
        const idsCompras = new Set(((args.p_compras ?? []) as number[]).map(Number));
        const saem = pedidos.filter((p) => idsPedidos.has(Number(p.id)));
        const comprasQueSaem = compras.filter((c) => idsCompras.has(Number(c.id)));
        if (saem.length !== idsPedidos.size || comprasQueSaem.length !== idsCompras.size) {
          return { data: null, error: { message: "Algum pedido da lista já foi apagado. Atualize a página e confira de novo.", code: "22023" } };
        }
        const andamento = [...saem, ...comprasQueSaem].filter((row) => !encerrado(row)).length;
        if (andamento > 0 && args.p_incluir_andamento !== true) {
          return { data: null, error: { message: 'Há pedido ou compra em andamento na lista. Para apagar também esses, marque "Incluir o que está em andamento".', code: "22023" } };
        }
        const resumo = { pedidos: saem.length, compras: comprasQueSaem.length, em_andamento: andamento, documentos: 0, lotes: [] };
        const itens = ((store.pedidos_internos_itens ?? []) as Row[]).filter((i) => idsPedidos.has(Number(i.pedido_interno_id)));
        const limpeza = {
          id: nextId("compras_limpezas"), criado_em: new Date().toISOString(), usuario: "admin@example.com", motivo: args.p_motivo ?? null,
          periodo_de: args.p_de ?? null, periodo_ate: args.p_ate ?? null, incluiu_andamento: andamento > 0, resumo,
          copia: { pedidos_internos: saem, pedidos_internos_itens: itens, pedidos_compra: comprasQueSaem, nomes: {} },
        };
        store.compras_limpezas = [...(store.compras_limpezas ?? []), limpeza];
        store.pedidos_internos = pedidos.filter((p) => !idsPedidos.has(Number(p.id)));
        store.pedidos_compra = compras.filter((c) => !idsCompras.has(Number(c.id)));
        for (const filha of ["pedidos_internos_itens", "pedidos_internos_aprovacoes"]) {
          store[filha] = ((store[filha] ?? []) as Row[]).filter((row) => !idsPedidos.has(Number(row.pedido_interno_id)));
        }
        return { data: { ...resumo, limpeza_id: limpeza.id }, error: null };
      }
      // 0183: a urgência é definida só por quem tem a permissão (mesmas regras do banco)
      if (fn === "definir_urgencia_pedido_interno") {
        if (!mockTemPermissao("pedido.urgencia", sessao)) {
          return { data: null, error: { message: "Sem permissão para esta ação (pedido.urgencia). Peça ao administrador para liberar em Usuários.", code: "42501" } };
        }
        const urgencia = String(args.p_urgencia ?? "").trim().toLowerCase();
        if (!["baixa", "normal", "alta", "critica"].includes(urgencia)) {
          return { data: null, error: { message: "Urgência inválida: use Baixa, Normal, Alta ou Crítica.", code: "22023" } };
        }
        const urgente = urgencia === "alta" || urgencia === "critica";
        const justificativa = urgente ? String(args.p_justificativa ?? "").trim() || null : null;
        if (urgente && (justificativa?.length ?? 0) < 15) {
          return { data: null, error: { message: "Pedido urgente fura o ciclo do dia 10 e precisa de justificativa: escreva por que não pode esperar o próximo ciclo.", code: "22023" } };
        }
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        if (["compra_concluida", "cancelado"].includes(String(pedido.status))) {
          return { data: null, error: { message: "Pedido concluído ou cancelado não muda de urgência.", code: "22023" } };
        }
        const anterior = String(pedido.urgencia ?? "normal");
        if (anterior === urgencia && (String(pedido.urgencia_justificativa ?? "").trim() || null) === justificativa) {
          return { data: { pedido_id: pedido.id, urgencia, alterado: false, ciclo: pedido.ciclo_pagamento ?? null }, error: null };
        }
        const eraUrgente = anterior === "alta" || anterior === "critica";
        // o ciclo só é refeito enquanto o pedido espera em "validado": urgente vem para o mês corrente
        if (pedido.status === "validado" && pedido.ciclo_pagamento && urgente && !eraUrgente) {
          pedido.ciclo_pagamento = `${new Date().toISOString().slice(0, 7)}-01`;
        }
        const agora = new Date().toISOString();
        Object.assign(pedido, {
          urgencia,
          urgencia_justificativa: justificativa,
          urgencia_definida_por: "admin@example.com",
          urgencia_definida_em: agora,
          atualizado_em: agora,
        });
        const rotulo: Record<string, string> = { baixa: "Baixa", normal: "Normal", alta: "Alta", critica: "Crítica" };
        store.eventos_status = [...(store.eventos_status ?? []), {
          id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: null,
          para_status: pedido.status, usuario: "admin@example.com", criado_em: agora,
          observacao: `Urgência: ${rotulo[anterior] ?? anterior} → ${rotulo[urgencia]}${justificativa ? `. Motivo: ${justificativa}` : "."}`,
        }];
        return { data: { pedido_id: pedido.id, urgencia, alterado: true, ciclo: pedido.ciclo_pagamento ?? null }, error: null };
      }
      // Etapas do pedido (0127/0169/0172): versão simples, o bastante para o
      // "Novo pedido" enviar para aprovação. As regras completas estão nos testes SQL.
      if (fn === "registrar_etapa_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const destino = String(args.p_status_destino ?? "");
        if (destino === "em_validacao") {
          const aprovadores = mockAprovadoresPedido(pedido);
          const trava = aprovadores.falta_coordenador ?? aprovadores.falta_laboratorio;
          if (trava) return { data: null, error: { message: String(trava), code: "22023" } };
          if (["alta", "critica"].includes(String(pedido.urgencia)) && String(pedido.urgencia_justificativa ?? "").trim().length < 15) {
            return { data: null, error: { message: "Pedido urgente fura o ciclo do dia 10 e precisa de justificativa: escreva por que não pode esperar o próximo ciclo.", code: "22023" } };
          }
        }
        // 0191: do fechamento da compra à conclusão, a etapa é do financeiro
        if (
          ["aprovado_para_compra", "compra_fechada", "encaminhado_instituicao", "aguardando_pagamento_nf"].includes(String(pedido.status)) &&
          ["compra_fechada", "encaminhado_instituicao", "aguardando_pagamento_nf", "compra_concluida"].includes(destino) &&
          !mockTemPermissao("compras.conduzir", sessao) &&
          !(mockFinanceiroCompras(sessao)?.ids ?? []).includes(MOCK_USER_ID)
        ) {
          return {
            data: null,
            error: {
              message: `O fechamento da compra é do financeiro (${mockFinanceiroCompras(sessao)?.nome ?? "função Administrativo"}). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" registra.`,
              code: "42501",
            },
          };
        }
        const agora = new Date().toISOString();
        const origem = pedido.status;
        Object.assign(pedido, (args.p_dados ?? {}) as Row, { status: destino, atualizado_em: agora });
        store.pedidos_internos_aprovacoes = [...(store.pedidos_internos_aprovacoes ?? []), {
          id: nextId("pedidos_internos_aprovacoes"), pedido_interno_id: pedido.id, etapa: args.p_etapa ?? destino,
          decisao: args.p_decisao ?? "registrado", responsavel: "admin@example.com", papel: "admin",
          comentario: args.p_observacao ?? null, status_origem: origem, status_destino: destino, criado_em: agora,
        }];
        store.eventos_status = [...(store.eventos_status ?? []), {
          id: nextId("eventos_status"), entidade: "pedido_interno", entidade_id: pedido.id, de_status: origem,
          para_status: destino, usuario: "admin@example.com", observacao: args.p_observacao ?? null, criado_em: agora,
        }];
        return { data: { status_origem: origem, status_destino: destino }, error: null };
      }
      // 0175 (D5): reenvio depois do ajuste mantém as aprovações se nada mudou
      if (fn === "reenvio_mantem_aprovacoes" || fn === "reenviar_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const valorAtual = Math.round(
          ((store.pedidos_internos_itens ?? []) as Row[])
            .filter((row) => Number(row.pedido_interno_id) === Number(pedido.id))
            .reduce((acc, row) => acc + Number(row.quantidade ?? 0) * Number(row.orcamento_previo ?? 0), 0) * 100,
        ) / 100;
        const semFoto = !pedido.validacao_registrada_em;
        const mudou: string[] = [];
        if (!semFoto) {
          if (valorAtual !== Number(pedido.validacao_valor)) mudou.push("valor");
          if (String(pedido.justificativa ?? "").trim() !== String(pedido.validacao_justificativa ?? "").trim()) mudou.push("justificativa");
          if (Number(pedido.projeto_id ?? 0) !== Number(pedido.validacao_projeto_id ?? 0)) mudou.push("projeto");
        }
        const mantem = !semFoto && mudou.length === 0;
        const aguardaLaboratorio = mantem && pedido.natureza === "material_consumo_lab" && !pedido.aprovacao_area_em;
        if (fn === "reenvio_mantem_aprovacoes") {
          return {
            data: {
              mantem,
              mudou,
              motivo: semFoto ? "sem_validacao" : mantem ? "igual" : "mudou",
              valor_atual: valorAtual,
              valor_validado: semFoto ? null : Number(pedido.validacao_valor),
              aguarda_laboratorio: aguardaLaboratorio,
            },
            error: null,
          };
        }
        if (!["ajuste_solicitante", "ajuste_compras"].includes(String(pedido.status))) {
          return { data: null, error: { message: "Só pedido devolvido para ajuste é reenviado.", code: "22023" } };
        }
        const origem = pedido.status;
        pedido.status = mantem ? "validado" : "em_validacao";
        if (!mantem) {
          pedido.validacao_registrada_em = null;
          pedido.validacao_valor = null;
        }
        return {
          data: { status_origem: origem, status_destino: pedido.status, aprovacoes_mantidas: mantem, aguarda_laboratorio: aguardaLaboratorio },
          error: null,
        };
      }
      // 0170 (D6): pagamento só depois da entrega (mesma regra do banco)
      if (fn === "pendencia_pagamento_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: "Pedido interno não encontrado.", error: null };
        return { data: mockPendenciaPagamento(pedido), error: null };
      }
      if (fn === "confirmar_entrega_pedido_interno") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        if (!["aprovado_para_compra", "compra_fechada", "encaminhado_instituicao"].includes(String(pedido.status))) {
          return { data: null, error: { message: "A entrega só é confirmada depois da compra aprovada e antes do pagamento.", code: "22023" } };
        }
        if (pedido.entrega_confirmada_em) return { data: null, error: { message: "A entrega deste pedido já foi confirmada.", code: "22023" } };
        pedido.entrega_confirmada_em = new Date().toISOString();
        pedido.entrega_confirmada_por = "admin@example.com";
        pedido.entrega_observacao = String(args.p_observacao ?? "").trim() || null;
        return { data: { pedido_id: pedido.id, entrega_confirmada_em: pedido.entrega_confirmada_em }, error: null };
      }
      if (fn === "registrar_excecao_pagamento") {
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(args.p_pedido_id));
        if (!pedido) return { data: null, error: { message: "Pedido interno não encontrado.", code: "P0002" } };
        const texto = String(args.p_justificativa ?? "").trim();
        if (texto.length < 15) {
          return { data: null, error: { message: "Descreva o acordo que permite pagar antes da entrega: com quem, o quê e por quê.", code: "22023" } };
        }
        if (pedido.excecao_pagamento_em) return { data: null, error: { message: "A exceção de pagamento deste pedido já foi registrada.", code: "22023" } };
        pedido.excecao_pagamento = texto;
        pedido.excecao_pagamento_por = "admin@example.com";
        pedido.excecao_pagamento_em = new Date().toISOString();
        return { data: { pedido_id: pedido.id, excecao_pagamento_em: pedido.excecao_pagamento_em }, error: null };
      }
      // 0171 (D2): 3 orçamentos e escolha do vencedor
      if (fn === "escolher_orcamento_pedido_interno") {
        const cotacoes = (store.pedidos_internos_cotacoes ?? []) as Row[];
        const cotacao = cotacoes.find((row) => Number(row.id) === Number(args.p_cotacao_id));
        if (!cotacao) return { data: null, error: { message: "Orçamento não encontrado.", code: "P0002" } };
        const pedido = (store.pedidos_internos ?? []).find((row) => Number(row.id) === Number(cotacao.pedido_interno_id));
        const naAprovacaoNova = Number(pedido?.fluxo ?? 1) === 2 && ["aguardando_cotacao", "ajuste_solicitante", "aguardando_conferencia"].includes(String(pedido?.status));
        if (!pedido || (pedido.status !== "orcamentos_recebidos" && !naAprovacaoNova)) {
          return { data: null, error: { message: 'O orçamento é escolhido com o pedido em "Cotações recebidas".', code: "22023" } };
        }
        const doPedido = cotacoes.filter((row) => Number(row.pedido_interno_id) === Number(pedido.id));
        const menor = Math.min(...doPedido.map((row) => Number(row.valor_total)));
        const justificativa = String(args.p_justificativa ?? "").trim() || null;
        if (Number(cotacao.valor_total) > menor && (justificativa?.length ?? 0) < 15) {
          return { data: null, error: { message: "Este não é o orçamento mais barato. Escreva por que ele foi escolhido (prazo, qualidade, exclusividade...).", code: "22023" } };
        }
        for (const row of doPedido) {
          const escolhida = row === cotacao;
          row.escolhida = escolhida;
          row.escolhida_por = escolhida ? "admin@example.com" : null;
          row.escolhida_em = escolhida ? new Date().toISOString() : null;
          row.justificativa_escolha = escolhida ? justificativa : null;
        }
        return { data: { pedido_id: pedido.id, cotacao_id: cotacao.id }, error: null };
      }
      if (fn === "resumo_orcamentos_pedido_interno") {
        const doPedido = ((store.pedidos_internos_cotacoes ?? []) as Row[]).filter(
          (row) => Number(row.pedido_interno_id) === Number(args.p_pedido_id),
        );
        const escolhida = doPedido.find((row) => row.escolhida);
        return {
          data: {
            exigidos: 3,
            registrados: doPedido.length,
            fornecedores: new Set(doPedido.map((row) => String(row.fornecedor_nome).trim().toLowerCase())).size,
            menor_valor: doPedido.length ? Math.min(...doPedido.map((row) => Number(row.valor_total))) : null,
            escolhida_id: escolhida?.id ?? null,
          },
          error: null,
        };
      }
      if (fn === "vinculos_projeto") {
        const projetoId = Number(args.p_projeto_id);
        const vinculos = store.projetos_vinculos ?? [];
        return {
          data: (store.perfis ?? [])
            .filter((p) => p.papel === "coordenador")
            .map((p) => ({
              usuario_id: p.id, nome: p.nome ?? null, email: p.email ?? null, papel: p.papel,
              vinculado: vinculos.some((v) => Number(v.projeto_id) === projetoId && v.usuario_id === p.id),
              coordenador_cadastrado: false,
            })),
          error: null,
        };
      }
      if (fn === "configurar_vinculo_projeto") {
        const projetoId = Number(args.p_projeto_id);
        const resto = (store.projetos_vinculos ?? []).filter((v) => !(Number(v.projeto_id) === projetoId && v.usuario_id === args.p_usuario_id));
        store.projetos_vinculos = args.p_vinculado ? [...resto, { projeto_id: projetoId, usuario_id: args.p_usuario_id }] : resto;
        return { data: { projeto_id: projetoId, usuario_id: args.p_usuario_id, vinculado: args.p_vinculado, alterado: true }, error: null };
      }
      if (fn === "registrar_incidente") {
        const agora = new Date().toISOString();
        const id = nextId("incidentes");
        const causa = String(args.p_causa ?? "").trim() || null;
        store.incidentes = [...(store.incidentes ?? []), {
          id, titulo: args.p_titulo, descricao: args.p_descricao, afetados: args.p_afetados, orientacao: args.p_orientacao,
          causa, papel_destino: args.p_papel_destino ?? "laboratorio", situacao: "aberto",
          registrado_por: MOCK_USER_ID, registrado_em: agora, atualizado_em: agora, resolvido_em: null,
        }];
        store.incidentes_atualizacoes = [...(store.incidentes_atualizacoes ?? []), {
          id: nextId("incidentes_atualizacoes"), incidente_id: id, situacao: "aberto", nota: "Incidente registrado.", criado_em: agora,
        }];
        return { data: id, error: null };
      }
      if (fn === "atualizar_incidente") {
        const inc = (store.incidentes ?? []).find((row) => Number(row.id) === Number(args.p_incidente_id));
        if (!inc) return { data: null, error: { message: "Incidente não encontrado.", code: "P0002" } };
        const agora = new Date().toISOString();
        inc.situacao = args.p_situacao;
        inc.causa = String(args.p_causa ?? "").trim() || inc.causa;
        inc.orientacao = String(args.p_orientacao ?? "").trim() || inc.orientacao;
        inc.atualizado_em = agora;
        inc.resolvido_em = args.p_situacao === "resolvido" ? (inc.resolvido_em ?? agora) : null;
        const id = nextId("incidentes_atualizacoes");
        store.incidentes_atualizacoes = [...(store.incidentes_atualizacoes ?? []), {
          id, incidente_id: inc.id, situacao: args.p_situacao, nota: args.p_nota, criado_em: agora,
        }];
        return { data: id, error: null };
      }
      if (fn === "pedir_reserva_de_outro_plano") {
        const plano = Number(args.p_planejamento_id);
        const insumo = Number(args.p_insumo_id);
        const falta = (store.reservas_estoque ?? [])
          .filter((r) => Number(r.planejamento_id) === plano && Number(r.insumo_id) === insumo && r.lote_id == null && r.status === "parcial")
          .reduce((acc, r) => acc + Number(r.quantidade) - Number(r.quantidade_consumida ?? 0), 0);
        if (falta <= 0) return { data: null, error: { message: "Este plano não tem falta registrada desse insumo. Reserve de novo para atualizar.", code: "22023" } };
        const id = nextId("reservas_disputas");
        store.reservas_disputas = [...(store.reservas_disputas ?? []), {
          id, planejamento_destino_id: plano, insumo_id: insumo, quantidade: falta, motivo: args.p_motivo, status: "pendente",
          solicitado_por: MOCK_USER_ID, solicitado_em: new Date().toISOString(), planejamento_origem_id: null,
          quantidade_transferida: null, decidido_em: null, decisao_observacao: null,
        }];
        return { data: id, error: null };
      }
      if (fn === "planos_com_reserva") {
        const insumo = Number(args.p_insumo_id);
        const excluir = args.p_excluir_planejamento_id == null ? null : Number(args.p_excluir_planejamento_id);
        const somas = new Map<number, number>();
        for (const r of store.reservas_estoque ?? []) {
          if (Number(r.insumo_id) !== insumo || r.status !== "reservado" || r.lote_id == null) continue;
          const plano = (store.planejamento ?? []).find((p) => Number(p.id) === Number(r.planejamento_id));
          if (!plano || plano.status_operacional !== "reservado" || Number(plano.id) === excluir) continue;
          somas.set(Number(plano.id), (somas.get(Number(plano.id)) ?? 0) + Number(r.quantidade) - Number(r.quantidade_consumida ?? 0));
        }
        return {
          data: [...somas].map(([id, reservado]) => {
            const plano = (store.planejamento ?? []).find((p) => Number(p.id) === id)!;
            return { planejamento_id: id, nome: plano.nome, data_inicio_prevista: plano.data_inicio_prevista ?? null,
              prioridade: plano.prioridade, reservado, reserva_desatualizada: Boolean(plano.reserva_desatualizada) };
          }),
          error: null,
        };
      }
      if (fn === "decidir_disputa_reserva") {
        // 0178: decidem Coordenador de projeto, Supervisor e Administrador.
        if (!decideDisputaReserva(papelMockAtual())) {
          return { data: null, error: { message: "Somente Coordenador, Supervisor ou Administrador decidem disputas de reserva.", code: "42501" } };
        }
        const d = (store.reservas_disputas ?? []).find((row) => Number(row.id) === Number(args.p_disputa_id));
        if (!d) return { data: null, error: { message: "Pedido não encontrado.", code: "P0002" } };
        if (d.status !== "pendente") return { data: null, error: { message: "Este pedido já foi decidido por outra pessoa. Recarregue a página.", code: "55000" } };
        const agora = new Date().toISOString();
        if (args.p_decisao === "negar") {
          Object.assign(d, { status: "negada", decidido_em: agora, decisao_observacao: args.p_observacao });
          return { data: { status: "negada", transferido: 0 }, error: null };
        }
        const origem = Number(args.p_planejamento_origem_id);
        let restante = Number(d.quantidade);
        let coberto = 0;
        for (const r of store.reservas_estoque ?? []) {
          if (restante <= 0) break;
          if (Number(r.planejamento_id) !== origem || Number(r.insumo_id) !== Number(d.insumo_id) || r.status !== "reservado" || r.lote_id == null) continue;
          const take = Math.min(restante, Number(r.quantidade) - Number(r.quantidade_consumida ?? 0));
          if (take <= 0) continue;
          r.quantidade = Number(r.quantidade) - take;
          if (Number(r.quantidade) <= 0) r.status = "liberado";
          store.reservas_estoque.push({ id: nextId("reservas_estoque"), planejamento_id: d.planejamento_destino_id, insumo_id: d.insumo_id,
            lote_id: r.lote_id, quantidade: take, quantidade_consumida: 0, status: "reservado" });
          restante -= take;
          coberto += take;
        }
        if (coberto <= 0) return { data: null, error: { message: "O plano escolhido não tem reserva em lote desse insumo.", code: "22023" } };
        for (const r of store.reservas_estoque ?? []) {
          if (Number(r.planejamento_id) === Number(d.planejamento_destino_id) && Number(r.insumo_id) === Number(d.insumo_id)
              && r.lote_id == null && r.status === "parcial") r.status = "liberado";
        }
        store.reservas_estoque.push({ id: nextId("reservas_estoque"), planejamento_id: origem, insumo_id: d.insumo_id,
          lote_id: null, quantidade: coberto, quantidade_consumida: 0, status: "parcial" });
        Object.assign(d, { status: "transferida", planejamento_origem_id: origem, quantidade_transferida: coberto,
          decidido_em: agora, decisao_observacao: args.p_observacao });
        return { data: { status: "transferida", transferido: coberto }, error: null };
      }
      if (fn === "validar_alternativa_insumo") {
        const linha = (store.insumo_analise ?? []).find((row) => Number(row.id) === Number(args.p_insumo_analise_id));
        if (!linha || !linha.grupo_escolha) return { data: null, error: { message: "Linha de insumo não encontrada.", code: "P0002" } };
        if (args.p_decisao === "invalida") {
          const restantes = (store.insumo_analise ?? []).filter((row) =>
            row.codigo_analise === linha.codigo_analise && row.grupo_escolha === linha.grupo_escolha
            && row.id !== linha.id && row.alternativa_situacao !== "invalida");
          if (restantes.length === 0) {
            return { data: null, error: { message: `O grupo "${String(linha.grupo_escolha)}" ficaria sem nenhuma alternativa válida.`, code: "23514" } };
          }
        }
        linha.alternativa_situacao = args.p_decisao;
        linha.alternativa_observacao = args.p_observacao;
        linha.alternativa_validada_em = new Date().toISOString();
        return { data: { id: linha.id, situacao: args.p_decisao }, error: null };
      }
      if (fn === "valor_hora_pessoal_total") return { data: valorHoraPessoalTotalMock(), error: null };
      if (fn === "orcamento_projeto_catalogo_listar") {
        const pode = podeVerPessoalOrcamentoMock(sessao);
        return {
          data: [...(store.orcamento_projeto_catalogo ?? [])]
            .sort((a, b) =>
              String(a.rubrica).localeCompare(String(b.rubrica)) ||
              String(a.descricao).localeCompare(String(b.descricao)) ||
              String(a.id).localeCompare(String(b.id)),
            )
            .map((item) => {
              const mascarado = item.rubrica === "PE" && !pode;
              return { ...item, preco_unitario: mascarado ? null : item.preco_unitario, preco_mascarado: mascarado };
            }),
          error: null,
        };
      }
      // Cada ramo devolve explicitamente. Antes eles apenas mutavam o
      // estado e caíam no retorno permissivo do final — o que tornava
      // indistinguível "simulado com sucesso" de "não simulado".
      if (fn === "receber_lote" || fn === "entrada_inventario") {
        receiveLot(args);
        return { data: null, error: null };
      }
      if (fn === "aceitar_lote") {
        setLotStatus(Number(args.p_lote_id), "aceito");
        return { data: null, error: null };
      }
      if (fn === "bloquear_lote") {
        setLotStatus(Number(args.p_lote_id), "bloqueado");
        return { data: null, error: null };
      }
      if (fn === "desbloquear_lote") {
        setLotStatus(Number(args.p_lote_id), "aceito");
        return { data: null, error: null };
      }
      if (fn === "descartar_lote") {
        setLotStatus(Number(args.p_lote_id), "descartado");
        return { data: null, error: null };
      }
      if (fn === "baixa_manual_lote") {
        try {
          baixarManualLote(args);
          return { data: null, error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "abrir_embalagem_por_leitura" || fn === "registrar_entrada_por_leitura" || fn === "desfazer_leitura_estoque") {
        try {
          const data =
            fn === "abrir_embalagem_por_leitura"
              ? abrirEmbalagemPorLeitura(args)
              : fn === "registrar_entrada_por_leitura"
                ? registrarEntradaPorLeitura(args)
                : desfazerLeituraEstoque(args);
          return { data, error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC", code: "22023" } };
        }
      }
      if (fn === "baixa_manual_embalagens") {
        try {
          return { data: baixarManualEmbalagens(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "ajustar_saldo_lote") {
        ajustarSaldoLote(args);
        return { data: null, error: null };
      }
      if (fn === "sincronizar_demanda_analises") {
        try {
          return { data: sincronizarDemandaAnalises(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "emitir_orcamento_final_transacional") return { data: emitirOrcamentoFinalTransacional(args), error: null };
      if (fn === "atualizar_textos_versao_final") {
        const versao = (store.orcamento_final_versoes ?? []).find((row) => Number(row.id) === Number(args.p_versao_id));
        if (!versao) return { data: null, error: { message: "Proposta não encontrada.", code: "P0002" } };
        if (!["emitido", "enviado", "alterado_reenviado"].includes(String(versao.status))) {
          return { data: null, error: { message: "Só dá para editar os textos de proposta emitida ou enviada, ainda não aprovada.", code: "22023" } };
        }
        versao.textos_proposta = args.p_textos;
        return { data: { id: versao.id, status: versao.status }, error: null };
      }
      // 0137: o simulado não reproduz o catálogo vivo (coberto pelo teste SQL);
      // conclui pela mesma transição e devolve o resumo vazio.
      if (fn === "previa_catalogo_revisao_projeto") {
        return { data: [], error: null };
      }
      if (fn === "concluir_revisao_custos_projeto") {
        try {
          transicionarOrcamentoProjeto({
            p_orcamento_projeto_id: args.p_orcamento_projeto_id,
            p_status_destino: "enviado",
            p_observacao: args.p_observacao ?? null,
          });
          return { data: { novos: 0, atualizados: 0, pendentes: 0, repetidos: 0 }, error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      // 0138: edição do catálogo (versão simples; as regras completas estão no teste SQL).
      if (fn === "catalogo_projeto_historico") {
        return { data: [], error: null };
      }
      if (fn === "catalogo_projeto_salvar_item") {
        const catalogo = (store.orcamento_projeto_catalogo ??= []);
        const campos = {
          rubrica: args.p_rubrica,
          descricao: args.p_descricao,
          unidade: args.p_unidade ?? null,
          categoria: args.p_categoria ?? null,
        };
        if (args.p_id) {
          const item = catalogo.find((row) => row.id === args.p_id);
          if (!item) return { data: null, error: { code: "P0002", message: "Item do catálogo não encontrado." } };
          // 0179: item ligado ao cadastro não muda valor nem rubrica pela tela
          if ((item.insumo_id != null || item.tecnico_id != null)
            && ((args.p_preco != null && Number(args.p_preco) !== Number(item.preco_unitario)) || args.p_rubrica !== item.rubrica)) {
            return { data: null, error: { code: "22023", message: `O item ${String(item.id)} segue o cadastro; para mudar o valor, altere o cadastro ou desfaça o vínculo.` } };
          }
          Object.assign(item, campos, args.p_preco == null ? {} : { preco_unitario: args.p_preco });
          return { data: item.id, error: null };
        }
        const id = `${String(args.p_rubrica)}-${900 + catalogo.length}`;
        catalogo.push({ id, ...campos, preco_unitario: args.p_preco, ativo: true, origem: "cadastro_catalogo" });
        return { data: id, error: null };
      }
      if (fn === "catalogo_projeto_definir_ativo") {
        const item = (store.orcamento_projeto_catalogo ?? []).find((row) => row.id === args.p_id);
        if (!item) return { data: null, error: { code: "P0002", message: "Item do catálogo não encontrado." } };
        item.ativo = args.p_ativo === true;
        return { data: null, error: null };
      }
      if (fn === "catalogo_projeto_unificar") {
        const item = (store.orcamento_projeto_catalogo ?? []).find((row) => row.id === args.p_remover);
        if (!item) return { data: null, error: { code: "P0002", message: "Item do catálogo não encontrado." } };
        Object.assign(item, { substituido_por: args.p_manter, ativo: false });
        return { data: null, error: null };
      }
      // 0179: catálogo ligado aos cadastros (versão simples; regras completas no teste SQL).
      if (fn === "orcamento_projeto_catalogo_vinculos") {
        const pode = podeVerPessoalOrcamentoMock(sessao);
        const data = (store.orcamento_projeto_catalogo ?? [])
          .filter((row) => row.insumo_id != null || row.tecnico_id != null)
          .map((row) => {
            const insumo = (store.insumos ?? []).find((item) => Number(item.id) === Number(row.insumo_id));
            const tecnico = (store.tecnicos ?? []).find((item) => Number(item.id) === Number(row.tecnico_id));
            const valor = valorCadastroCatalogoMock(row);
            return {
              catalogo_item_id: row.id,
              insumo_id: row.insumo_id ?? null,
              insumo_nome: insumo?.especificacao ?? null,
              insumo_unidade: insumo?.unidade ?? null,
              tecnico_id: row.tecnico_id ?? null,
              tecnico_nome: tecnico?.nome ?? null,
              vinculo_base: row.vinculo_base ?? null,
              cadastro_sem_custo: row.tecnico_id != null && !pode ? null : !(Number(valor ?? 0) > 0),
              vinculo_em: row.vinculo_em ?? null,
            };
          });
        return { data, error: null };
      }
      if (fn === "catalogo_projeto_vincular") {
        if (!mockTemPermissao("orcamentos.modelos", sessao)) {
          return { data: null, error: { code: "42501", message: "Sem permissão: Modelos e catálogos." } };
        }
        const item = (store.orcamento_projeto_catalogo ?? []).find((row) => row.id === args.p_id);
        if (!item) return { data: null, error: { code: "P0002", message: "Item do catálogo não encontrado." } };
        const insumoId = args.p_insumo_id == null ? null : Number(args.p_insumo_id);
        const tecnicoId = args.p_tecnico_id == null ? null : Number(args.p_tecnico_id);
        if ((tecnicoId != null || item.tecnico_id != null) && !podeVerSalarioMock(sessao)) {
          return { data: null, error: { code: "42501", message: 'Ligar pessoal ao cadastro de Técnicos exige a permissão "Ver salário dos técnicos".' } };
        }
        if (insumoId != null && item.rubrica !== "MC") {
          return { data: null, error: { code: "22023", message: "Só itens de Material de consumo (MC) se ligam ao cadastro de Insumos." } };
        }
        if (tecnicoId != null && item.rubrica !== "PE") {
          return { data: null, error: { code: "22023", message: "Só itens de Pessoal (PE) se ligam ao cadastro de Técnicos." } };
        }
        Object.assign(item, {
          insumo_id: insumoId,
          tecnico_id: tecnicoId,
          vinculo_base: insumoId == null && tecnicoId == null ? null : args.p_base,
          vinculo_em: new Date().toISOString(),
        });
        if (insumoId == null && tecnicoId == null) return { data: { ligado: false, aplicado: false, sem_custo: false }, error: null };
        const valor = valorCadastroCatalogoMock(item);
        const aplicado = valor != null && valor > 0 && valor !== Number(item.preco_unitario);
        if (aplicado) Object.assign(item, { preco_unitario: valor, valor_atualizado_em: new Date().toISOString() });
        return { data: { ligado: true, aplicado, sem_custo: !(Number(valor ?? 0) > 0) }, error: null };
      }
      if (fn === "transicionar_orcamento") {
        const orcamento = (store.orcamentos ?? []).find((row) => Number(row.id) === Number(args.p_orcamento_id));
        if (!orcamento) return { data: null, error: { code: "P0002", message: "Orçamento não encontrado." } };
        const origem = String(orcamento.status ?? "rascunho");
        orcamento.status = args.p_status_destino;
        return { data: { status_origem: origem, status_destino: args.p_status_destino, alterado: origem !== args.p_status_destino }, error: null };
      }
      // 0203: regra resumida; a completa (reformulação, travas, histórico) está no teste SQL.
      if (fn === "reabrir_revisao_custos_laboratorio") {
        const orcamento = (store.orcamentos ?? []).find((row) => Number(row.id) === Number(args.p_orcamento_id));
        if (!orcamento) return { data: null, error: { code: "P0002", message: "Orçamento não encontrado." } };
        const origem = String(orcamento.status ?? "rascunho");
        if (origem === "rascunho" && orcamento.status_operacional !== "revisado") {
          return { data: null, error: { code: "22023", message: "Os custos de laboratório já estão em edição." } };
        }
        const aprovada = (store.orcamento_final_versoes ?? []).find(
          (row) => orcamento.demanda_id != null && Number(row.demanda_id) === Number(orcamento.demanda_id) && ["aprovado", "convertido_projeto"].includes(String(row.status)),
        );
        if (aprovada && !(store.orcamento_projetos ?? []).some((row) => row.reformulacao_de_versao_id === aprovada.id)) {
          return { data: null, error: { code: "22023", message: `A proposta ${aprovada.numero} está aprovada. Reabra antes os custos de projeto como reformulação ou cancele a aprovação.` } };
        }
        Object.assign(orcamento, { status: "rascunho", status_operacional: "preenchido" });
        return { data: { status_origem: origem, status_operacional: "preenchido", reformulacao: Boolean(aprovada), versao_aprovada: aprovada?.numero ?? null }, error: null };
      }
      // 0139: versões simples de reabrir, modelo, pendências e importação (regras completas no teste SQL).
      if (fn === "reabrir_revisao_custos_projeto") {
        const projeto = (store.orcamento_projetos ?? []).find((row) => Number(row.id) === Number(args.p_orcamento_projeto_id));
        if (!projeto) return { data: null, error: { code: "P0002", message: "Orçamento de projeto não encontrado." } };
        const origem = String(projeto.status ?? "rascunho");
        if (origem === "rascunho" || origem === "cancelado") {
          return { data: null, error: { code: "22023", message: "Os custos já estão em edição ou o orçamento foi cancelado." } };
        }
        const aprovada = (store.orcamento_final_versoes ?? []).find(
          (row) => Number(row.demanda_id) === Number(projeto.demanda_id) && ["aprovado", "convertido_projeto"].includes(String(row.status)),
        );
        const motivo = String(args.p_motivo ?? "").trim();
        if (aprovada && motivo.length < 5) {
          return { data: null, error: { code: "22023", message: `A proposta ${aprovada.numero} está aprovada: informe o motivo da reformulação.` } };
        }
        projeto.status = "rascunho";
        projeto.reformulacao_de_versao_id = aprovada ? aprovada.id : null;
        return {
          data: { status_origem: origem, reformulacao: Boolean(aprovada), versao_aprovada: aprovada?.numero ?? null },
          error: null,
        };
      }
      if (fn === "aplicar_modelo_orcamento_projeto") {
        const modelo = (store.orcamento_projeto_templates ?? []).find((row) => Number(row.id) === Number(args.p_template_id));
        if (!modelo) return { data: null, error: { code: "P0002", message: "Modelo não encontrado." } };
        const catalogo = store.orcamento_projeto_catalogo ?? [];
        let doCatalogo = 0;
        const itens = Array.isArray(modelo.itens) ? (modelo.itens as Row[]) : [];
        for (const item of itens) {
          const doItem = catalogo.find((row) => row.id === item.catalogo_item_id && row.ativo !== false);
          if (doItem) doCatalogo += 1;
          const valor = Number(doItem?.preco_unitario ?? item.custo_unitario ?? 0);
          (store.orcamento_projeto_custos ??= []).push({
            id: nextId("orcamento_projeto_custos"),
            orcamento_projeto_id: Number(args.p_orcamento_projeto_id),
            rubrica: item.rubrica ?? "OU",
            categoria: item.categoria ?? "outros",
            descricao: doItem?.descricao ?? item.descricao,
            unidade: doItem?.unidade ?? item.unidade ?? null,
            quantidade: Number(item.quantidade ?? 1),
            custo_unitario: valor,
            preco_unitario: valor,
            meses_selecionados: [],
            catalogo_item_id: doItem?.id ?? null,
            origem: "template",
          });
        }
        return { data: { itens: itens.length, do_catalogo: doCatalogo, sem_catalogo: itens.length - doCatalogo, pessoal_ignorado: 0 }, error: null };
      }
      if (fn === "catalogo_projeto_pendencias") return { data: [], error: null };
      if (fn === "catalogo_projeto_resolver_pendencia") {
        return { data: null, error: { code: "22023", message: "Pendência não encontrada ou já resolvida." } };
      }
      if (fn === "catalogo_projeto_importar") {
        const catalogo = (store.orcamento_projeto_catalogo ??= []);
        const chave = (texto: unknown) => String(texto ?? "").trim().toLowerCase();
        const linhas = (Array.isArray(args.p_itens) ? args.p_itens : []) as Row[];
        const data = linhas.map((linha, indice) => {
          const existente = catalogo.find(
            (row) => row.rubrica === linha.rubrica && chave(row.descricao) === chave(linha.descricao) && chave(row.unidade) === chave(linha.unidade),
          );
          const preco = typeof linha.preco === "number" ? linha.preco : null;
          const ligado = existente != null && (existente.insumo_id != null || existente.tecnico_id != null);
          const acao = preco == null || !linha.descricao ? "erro" : !existente ? "novo" : Number(existente.preco_unitario) === preco ? "igual" : ligado ? "cadastro" : "atualizar";
          let itemId = existente?.id ?? null;
          if (args.p_aplicar === true && acao === "novo") {
            itemId = `${String(linha.rubrica)}-${900 + catalogo.length}`;
            catalogo.push({ id: itemId, rubrica: linha.rubrica, descricao: linha.descricao, unidade: linha.unidade ?? null, categoria: linha.categoria ?? null, preco_unitario: preco, ativo: true, origem: "importacao_planilha" });
          } else if (args.p_aplicar === true && acao === "atualizar" && existente) {
            existente.preco_unitario = preco;
          }
          return {
            linha: indice + 1,
            rubrica: linha.rubrica,
            descricao: linha.descricao ?? null,
            unidade: linha.unidade ?? null,
            preco,
            categoria: linha.categoria ?? null,
            acao,
            catalogo_item_id: itemId,
            preco_atual: existente?.preco_unitario ?? null,
            mensagem: acao === "erro" ? "Valor ausente ou negativo." : acao === "cadastro" ? "Segue o cadastro; o valor da planilha não entra." : null,
          };
        });
        return { data, error: null };
      }
      if (fn === "transicionar_orcamento_projeto") {
        try {
          return { data: transicionarOrcamentoProjeto(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "transicionar_orcamento_final") {
        try {
          return { data: transicionarOrcamentoFinalMock(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "ler_orcamento_publico") return { data: lerOrcamentoPublicoMock(args), error: null };
      if (fn === "aprovar_orcamento_publico") return { data: aprovarOrcamentoPublicoMock(args), error: null };
      if (fn === "responder_orcamento_publico") return { data: responderOrcamentoPublicoMock(args), error: null };
      if (fn === "salvar_item_orcamento") {
        try {
          return { data: salvarItemOrcamentoMock(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC", code: (error as { code?: string }).code } };
        }
      }
      if (fn === "sincronizar_demanda_grupos") {
        try {
          return { data: sincronizarDemandaGrupos(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "salvar_demanda_com_grupos") {
        try {
          return { data: salvarDemandaComGrupos(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "excluir_planejamento" || fn === "cancelar_planejamento") {
        try {
          const data = fn === "excluir_planejamento" ? excluirPlanejamento(args) : cancelarPlanejamento(args);
          return { data, error: null };
        } catch (error) {
          return {
            data: null,
            error: {
              message: error instanceof Error ? error.message : "Erro na RPC",
              code: (error as { code?: string }).code ?? "P0001",
            },
          };
        }
      }
      if (fn === "excluir_planejamento_rascunho") {
        try {
          return { data: excluirPlanejamentoRascunho(args), error: null };
        } catch (error) {
          return { data: null, error: { message: error instanceof Error ? error.message : "Erro na RPC" } };
        }
      }
      if (fn === "criar_insumo_com_quantidade") {
        // A mesma função de Cadastros > Insumos. Aqui só o cadastro sem lote
        // (zero embalagens), que é o que o item novo do pedido usa.
        if (!mockTemPermissao("insumos.editar", sessao)) {
          return { data: null, error: { message: "Sem permissão para cadastrar insumos.", code: "42501" } };
        }
        const dados = (args.p_dados_insumo ?? {}) as Row;
        if (!String(dados.especificacao ?? "").trim()) {
          return { data: null, error: { message: "Item específico / SKU é obrigatório.", code: "22023" } };
        }
        if (Number(args.p_quantidade_embalagens ?? 0) !== 0) {
          return { data: null, error: { message: "O mock só simula o cadastro de insumo sem lote.", code: "MOCK_RPC_NAO_SIMULADA" } };
        }
        const embalagem = Number(dados.quantidade_embalagem ?? 0);
        const insumo = {
          categoria_compra: "operacional",
          ponto_reposicao: 0,
          estoque_seguranca: 0,
          fator_conversao: 1,
          ...dados,
          id: nextId("insumos"),
          especificacao: String(dados.especificacao).trim(),
          unidade_consumo: dados.unidade_consumo ?? dados.unidade ?? null,
          custo_unitario: embalagem > 0 ? Number(dados.custo_total_embalagem ?? 0) / embalagem : null,
          ativo: true,
        };
        (store.insumos ??= []).push(insumo);
        // como na view de verdade: o insumo novo já tem linha de saldo, zerada e sem lote
        store.v_estoque_saldo.push({
          insumo_id: insumo.id,
          especificacao: insumo.especificacao,
          unidade: (dados.unidade as string | undefined) ?? null,
          em_maos: 0,
          em_quarentena: 0,
          reservado: 0,
          disponivel: 0,
          ponto_reposicao: 0,
        });
        return { data: { insumo_id: insumo.id, lote_id: null, quantidade_embalagens: 0, repetido: false }, error: null };
      }
      if (fn === "registrar_entrada_manual_embalagens") {
        const lote = {
          id: nextId("lotes_estoque"),
          insumo_id: args.p_insumo_id,
          codigo_lote: args.p_codigo_lote ?? `MANUAL-${Date.now()}`,
          validade: args.p_validade ?? null,
          quantidade_atual: Number(args.p_quantidade_embalagens),
          status: "aceito",
          modelo_quantidade: "EMBALAGEM_FECHADA",
        };
        store.lotes_estoque.push(lote);
        return { data: { insumo_id: args.p_insumo_id, lote_id: lote.id, repetido: false }, error: null };
      }
      if (fn === "duplicar_analise") {
        const origem = (store.analises ?? []).find((a) => a.codigo === args.p_origem);
        if (!origem) return { data: null, error: { message: "Análise de origem não encontrada." } };
        if ((store.analises ?? []).some((a) => a.codigo === args.p_novo)) {
          return { data: null, error: { message: `Já existe uma análise com o código ${args.p_novo}.` } };
        }
        store.analises.push({ ...origem, codigo: args.p_novo, nome: args.p_nome ?? `${origem.nome ?? origem.codigo} (cópia)`, ativo: true, ofertavel: false });
        for (const tabela of ["etapas", "equipamento_analise", "insumo_analise"]) {
          const copias = (store[tabela] ?? [])
            .filter((linha) => linha.codigo_analise === args.p_origem)
            .map((linha) => ({ ...linha, id: nextId(tabela), codigo_analise: args.p_novo }));
          store[tabela] = [...(store[tabela] ?? []), ...copias];
        }
        return { data: { codigo: args.p_novo }, error: null };
      }
      if (fn === "excluir_analise_sem_historico") {
        const usos = ["orcamento_itens", "orcamento_projeto_analises", "planejamento_itens", "demanda_analises"]
          .reduce((acc, tabela) => acc + (store[tabela] ?? []).filter((l) => l.codigo_analise === args.p_codigo).length, 0);
        if (usos > 0) {
          return { data: null, error: { message: "Esta análise aparece em orçamentos ou planos. Para preservar o histórico, inative-a em vez de excluir." } };
        }
        for (const tabela of ["etapas", "equipamento_analise", "insumo_analise"]) {
          store[tabela] = (store[tabela] ?? []).filter((linha) => linha.codigo_analise !== args.p_codigo);
        }
        store.analises = (store.analises ?? []).filter((a) => a.codigo !== args.p_codigo);
        return { data: { codigo: args.p_codigo, excluida: true }, error: null };
      }
      // Consumo mensal automático (0157): saídas por mês civil completo.
      if (fn === "consumo_mensal_insumo") {
        const insumoId = Number(args.p_insumo_id);
        if (!store.v_estoque_saldo.some((item) => Number(item.insumo_id) === insumoId)) {
          return { data: null, error: { message: "Insumo não disponível no estoque para esta sessão.", code: "42501" } };
        }
        return { data: mockConsumoMensal(insumoId), error: null };
      }
      // Configurações da IA (0197): a chave só vive no "cofre" simulado, nunca na linha do motor.
      if (fn === "ia_chave") {
        const segredo = (store.__cofre_ia ?? []).find((row) => row.provedor === args.p_provedor);
        return { data: segredo?.chave ?? null, error: null };
      }
      if (fn === "ia_salvar_chave" || fn === "ia_apagar_chave" || fn === "ia_salvar_configuracao") {
        const perfil = (store.perfis ?? []).find((item) => item.id === MOCK_USER_ID);
        if ((sessao.papel ?? perfil?.papel) !== "admin") {
          return { data: null, error: { message: "Só o administrador muda as configurações da inteligência artificial.", code: "42501" } };
        }
        if (fn === "ia_salvar_configuracao") {
          const modelos = (args.p_modelos ?? {}) as Row;
          const funcoes = (args.p_funcoes ?? {}) as Record<string, Row>;
          Object.assign(store.ia_configuracao[0], { ligada: args.p_ligada, provedor: args.p_provedor, cotacao_dolar: args.p_cotacao });
          for (const row of store.ia_provedores) row.modelo = modelos[String(row.provedor)] ?? row.modelo;
          for (const row of store.ia_funcoes) Object.assign(row, funcoes[String(row.funcao)] ?? {});
          return { data: null, error: null };
        }
        const motor = store.ia_provedores.find((row) => row.provedor === args.p_provedor);
        if (!motor) return { data: null, error: { message: "Motor desconhecido.", code: "22023" } };
        store.__cofre_ia = (store.__cofre_ia ?? []).filter((row) => row.provedor !== args.p_provedor);
        const chave = fn === "ia_salvar_chave" ? String(args.p_chave) : null;
        if (chave) store.__cofre_ia.push({ provedor: args.p_provedor, chave });
        Object.assign(motor, {
          chave_final: chave ? chave.slice(-4) : null,
          chave_trocada_em: new Date().toISOString(),
          chave_trocada_por: MOCK_USER_ID,
        });
        return { data: motor.chave_final, error: null };
      }
      // Estimativa manual (0152): o mock começa sem estimativas registradas.
      if (fn === "ler_consumo_manual_insumo") {
        return { data: { estado: "nenhuma", vigente: null, historico: [], proxima_antes_da_revisao: null }, error: null };
      }
      // Uma RPC sem simulação precisa falhar explicitamente. O fallback
      // anterior (`{ data: null, error: null }`) devolvia sucesso para
      // qualquer função desconhecida — inclusive para funções que não
      // existem no banco — e tornava impossível um teste E2E falhar por
      // causa de RPC. Ver RPCS_SIMULADAS para a lista coberta.
      return {
        data: null,
        error: {
          message: `RPC "${fn}" não tem simulação no mock. Implemente-a em mock-supabase.ts ou ajuste o teste; sucesso não é presumido.`,
          code: "MOCK_RPC_NAO_SIMULADA",
        },
      };
    },
  };
}


function mockPendenciaPagamento(pedido: Row): string | null {
  if (pedido.natureza === "diaria" || pedido.excecao_pagamento_em) return null;
  const itens = ((store.pedidos_internos_itens ?? []) as Row[]).filter(
    (item) => Number(item.pedido_interno_id) === Number(pedido.id),
  );
  const fisicos = itens.filter((item) => item.tipo === "material" || item.tipo === "equipamento");
  const temServico = itens.some((item) => item.tipo !== "material" && item.tipo !== "equipamento");
  if (fisicos.some((item) => !item.recebido_em)) {
    return "Pagamento só depois do recebimento: registre a chegada de todos os materiais e equipamentos do pedido.";
  }
  if ((temServico || fisicos.length === 0) && !pedido.entrega_confirmada_em) {
    return 'Pagamento só depois que o serviço for prestado ou a entrega for confirmada: use "Confirmar entrega" no pedido.';
  }
  return null;
}

function mockAprovadoresPedido(pedido: Row) {
  const perfis = (store.perfis ?? []) as Row[];
  const nomeDe = (id: unknown) => {
    const p = perfis.find((row) => row.id === id && !row.suspenso);
    return p ? String(p.nome ?? p.email) : null;
  };
  let coordenador: Row | null = null;
  let faltaCoordenador: string | null = null;
  if (pedido.projeto_id != null) {
    const projeto = (store.projetos ?? []).find((row) => Number(row.id) === Number(pedido.projeto_id));
    const nome = nomeDe(projeto?.coordenador_id);
    if (nome) {
      coordenador = { motivo: "coordenador_projeto", rotulo: `Coordenador do projeto ${projeto?.nome}`, nome, email: null, ids: [projeto?.coordenador_id] };
    } else {
      faltaCoordenador = `O projeto "${projeto?.nome ?? pedido.projeto_id}" não tem coordenador cadastrado como usuário ativo. O pedido não segue sem a indicação do coordenador: peça ao Administrador para indicar o coordenador em Cadastros > Projetos.`;
    }
  } else {
    const sup = perfis.filter((row) => row.papel === "supervisor" && !row.suspenso);
    if (sup.length) {
      coordenador = { motivo: "supervisao", rotulo: "Supervisão (pedido sem projeto)", nome: sup.map((row) => row.nome).join(", "), email: null, ids: sup.map((row) => row.id) };
    } else {
      faltaCoordenador = "Pedido sem projeto é validado pela Supervisão, mas não há usuário ativo com a função Supervisor. O pedido não segue: escolha o projeto ou peça ao Administrador para cadastrar a Supervisora.";
    }
  }
  const exigido = pedido.natureza === "material_consumo_lab";
  let laboratorio: Row | null = null;
  let faltaLaboratorio: string | null = null;
  if (exigido) {
    const area = (store.coordenacoes_area ?? []).find((row) => Number(row.id) === Number(pedido.area_id));
    if (!area) {
      faltaLaboratorio = "Material de consumo de laboratório precisa indicar o laboratório (Editar, no topo do pedido). A coordenação do laboratório aprova depois do coordenador.";
    } else if (!nomeDe(area.coordenador_id) && !nomeDe(area.substituto_id)) {
      faltaLaboratorio = `O laboratório ${area.nome} não tem coordenação cadastrada. O pedido não segue: peça ao Administrador para indicar o coordenador em Cadastros > Laboratórios e áreas.`;
    } else {
      laboratorio = {
        area_id: area.id,
        area: area.nome,
        nome: nomeDe(area.coordenador_id) ?? nomeDe(area.substituto_id),
        substituto_nome: nomeDe(area.coordenador_id) ? nomeDe(area.substituto_id) : null,
        ids: [area.coordenador_id, area.substituto_id].filter((id) => nomeDe(id)),
      };
    }
  }
  return {
    coordenador,
    falta_coordenador: faltaCoordenador,
    laboratorio_exigido: exigido,
    laboratorio,
    falta_laboratorio: faltaLaboratorio,
  };
}

/**
 * 0191: quem fecha a compra (kontrol_private.financeiro_compras): a função
 * Administrativo e os responsáveis do administrativo e do pagamento. Com o
 * papel simulado "administrativo", o usuário do teste entra na lista.
 */
function mockFinanceiroCompras(sessao: SessaoMock): { nome: string; ids: unknown[] } | null {
  const perfis = (store.perfis ?? []) as Row[];
  const responsaveis = ((store.responsaveis_compras ?? []) as Row[]).map((row) => row.usuario_id).filter(Boolean);
  const financeiros = perfis.filter(
    (row) =>
      !row.suspenso &&
      (row.id === MOCK_USER_ID && sessao.papel
        ? sessao.papel === "administrativo"
        : row.papel === "administrativo" || responsaveis.includes(row.id)),
  );
  return financeiros.length
    ? { nome: financeiros.map((row) => String(row.nome ?? row.email)).join(", "), ids: financeiros.map((row) => row.id) }
    : null;
}

/** 0188: quem aprova na ordem nova (mesma forma do JSON do banco, kontrol_private.aprovadores_fluxo2). */
function mockAprovadoresFluxo2(pedido: Row) {
  const base = mockAprovadoresPedido({ ...pedido, natureza: null });
  const perfis = (store.perfis ?? []) as Row[];
  const nomeDe = (id: unknown) => {
    const p = perfis.find((row) => row.id === id && !row.suspenso);
    return p ? String(p.nome ?? p.email) : null;
  };
  let laboratorio: Row | null = null;
  let faltaLaboratorio: string | null = null;
  const area = (store.coordenacoes_area ?? []).find((row) => Number(row.id) === Number(pedido.area_id));
  if (pedido.area_id == null) {
    faltaLaboratorio = "Escolha o laboratório ou o campo do pedido (Editar, no topo do pedido): é a primeira aprovação.";
  } else if (!area || area.ativo === false) {
    faltaLaboratorio = "O laboratório ou campo escolhido não está ativo. Escolha outro (Editar, no topo do pedido).";
  } else if (!nomeDe(area.coordenador_id) && !nomeDe(area.substituto_id)) {
    faltaLaboratorio = `${area.nome} não tem coordenação cadastrada. O pedido não segue: peça ao Administrador para indicar o coordenador em Cadastros > Laboratórios e áreas.`;
  } else {
    laboratorio = {
      area_id: area.id,
      area: area.nome,
      nome: nomeDe(area.coordenador_id) ?? nomeDe(area.substituto_id),
      substituto_nome: nomeDe(area.coordenador_id) ? nomeDe(area.substituto_id) : null,
      ids: [area.coordenador_id, area.substituto_id].filter((id) => nomeDe(id)),
    };
  }
  const financeiros = perfis.filter((row) => row.papel === "administrativo" && !row.suspenso);
  return {
    ...base,
    fluxo: 2,
    laboratorio_exigido: true,
    laboratorio,
    falta_laboratorio: faltaLaboratorio,
    financeiro: financeiros.length
      ? { nome: financeiros.map((row) => String(row.nome ?? row.email)).join(", "), ids: financeiros.map((row) => row.id) }
      : null,
    falta_financeiro: financeiros.length
      ? null
      : 'Não há usuário ativo com a função Administrativo: a aprovação financeira fica com o Administrador ou com quem tem "Conduzir a compra inteira".',
  };
}

function mockConsumoMensal(insumoId: number) {
  const agora = new Date();
  const meses: { mes: string; saidas: number; ajustes: number }[] = [];
  const movs = (store.estoque_movimentacoes ?? []).filter((m) => Number(m.insumo_id) === insumoId);
  for (let k = 1; k <= 12; k += 1) {
    const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - k, 1));
    const mes = d.toISOString().slice(0, 7);
    const doMes = movs.filter((m) => String(m.data ?? "").slice(0, 7) === mes);
    meses.push({
      mes,
      saidas: doMes.filter((m) => m.tipo === "saida").reduce((t, m) => t + Number(m.quantidade ?? 0), 0),
      ajustes: doMes.filter((m) => m.tipo === "ajuste").length,
    });
  }
  const comSaida = meses.filter((m) => m.saidas > 0).length;
  const media = comSaida > 0 ? meses.reduce((t, m) => t + m.saidas, 0) / meses.length : null;
  const confianca = comSaida === 0 ? "sem_dados" : comSaida >= 4 ? "alta" : comSaida >= 2 ? "media" : "baixa";
  return {
    insumo_id: insumoId, unidade: "embalagem", janela_meses: 12,
    meses_historico: comSaida === 0 ? 0 : meses.length, meses_com_saida: comSaida,
    media_mensal: media, variacao: null, ajustes: meses.reduce((t, m) => t + m.ajustes, 0), confianca,
    meses: comSaida === 0 ? [] : meses, manual: null,
    referencia: media === null ? { origem: "nenhuma", valor: null } : { origem: "calculado", valor: media },
  };
}
