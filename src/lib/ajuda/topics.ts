// Central de Ajuda — orientações de uso de todos os módulos do Kontrol.
// Fonte única do conteúdo de ajuda; a tela /ajuda e a busca consomem estes tópicos.

import { contemBuscaEm } from "@/lib/busca";

export type AjudaSecao = {
  /** Título da seção (ex.: "Para que serve", "Passo a passo", "Boas práticas"). */
  titulo: string;
  /** Itens da seção, exibidos como lista. */
  itens: string[];
};

export type AjudaTopico = {
  /** Identificador estável para busca/seleção. */
  id: string;
  /** Título do módulo/assunto. */
  titulo: string;
  /** Grupo do menu lateral ao qual pertence. */
  grupo: string;
  /** Rota para abrir o módulo diretamente (quando aplicável). */
  href?: string;
  /** Resumo de uma linha. */
  resumo: string;
  /** Parágrafo de introdução, mais completo. */
  intro: string;
  /** Seções com orientações detalhadas. */
  secoes: AjudaSecao[];
  /** Palavras-chave extras para a busca. */
  termos?: string[];
};

/** Busca textual da Central; a associação contextual continua em ContextHelp. */
export function topicoCasa(topico: AjudaTopico, termo: string) {
  return contemBuscaEm([topico.titulo, topico.href, topico.grupo, topico.resumo, topico.intro,
    ...topico.secoes.flatMap((s) => [s.titulo, ...s.itens]), ...(topico.termos ?? [])], termo);
}

export const AJUDA_TOPICOS: AjudaTopico[] = [
  // ─────────────────────────────── Geral ───────────────────────────────
  {
    id: "navegacao-geral",
    titulo: "Início, navegação e atalhos",
    grupo: "Início",
    href: "/",
    resumo: "Como circular pelo app com rapidez e produtividade.",
    intro:
      "Algumas ferramentas atravessam todo o app e ajudam você a trabalhar mais rápido: o menu lateral agrupado por área, a busca rápida (Ctrl K), os filtros das tabelas e o tema claro/escuro.",
    secoes: [
      {
        titulo: "Recursos de navegação",
        itens: [
          "Menu lateral: Início, Projetos, Cadastros, Estoque, Compras, Análises e custeio, Orçamentos, Governança e Ajuda. Cada um abre a sua barra, no topo da tela; algumas telas têm ainda abas logo abaixo dela.",
          "Projetos reúne os orçamentos, planejamentos e compras de cada projeto, e o Planejamento do que cada um vai usar.",
          "Compras vai do pedido ao recebimento; o recebimento lança o lote no Estoque. O custo dos insumos forma o custo das análises, e só então sai o Orçamento ao cliente.",
          "Barra do topo: à esquerda, os lugares do módulo aberto; à direita, a busca, o sino e a ajuda.",
          "Busca rápida: Ctrl K (ou a lupa) encontra qualquer tela, como Inventário, Etiquetas ou Parâmetros de custeio.",
          "Sino: o que está aguardando você e os avisos não lidos, de todos os módulos.",
          "Tabelas com busca e filtros: encontre registros nas filas sem rolar tudo.",
          "Tema claro/escuro: acompanha o sistema e pode ser alternado.",
        ],
      },
      {
        titulo: "Início",
        itens: [
          "'Aguardando você' vem primeiro: é o que depende da sua decisão. O mesmo quadro abre pelo sino, em qualquer tela.",
          "Cinco números, e cada um abre a lista que o explica: Sem estoque, Vencidos ou vencendo, Repor, Compras abertas e Propostas com o cliente. Os três do estoque são os mesmos do topo de Estoque → Situação. Propostas com o cliente conta as propostas emitidas ou enviadas que ainda valem e abre o Histórico só com elas.",
          "'Precisa de atenção hoje' é uma tabela com cinco colunas: Origem, Item, Situação, Prazo e Ação. As origens são Estoque, Validade, Compras e Avisos; os botões acima da tabela filtram por origem.",
          "A tabela vai do mais grave para o menos grave: Urgente (sem estoque, lote vencido, entrega atrasada), Atenção (abaixo do mínimo, lote vencendo, aviso não lido) e Em andamento (compra dentro do prazo). Com a mesma gravidade, as origens se alternam.",
          "A tabela mostra 10 linhas; 'Ver todos' abre o resto ali mesmo. Compra só solicitada aparece como 'aguardando aprovação' e nunca como atrasada. Prazo calculado pelo sistema aparece como 'estimada'.",
          "Os gráficos aparecem para Supervisor e Administrador, e só quando há dados. O funil mostra um orçamento por fase, com a mesma regra da lista de Orçamentos.",
        ],
      },
      {
        titulo: "Perguntas ao Kontrol",
        itens: [
          "Abra a busca do topo (a lupa ou Ctrl K), escreva a pergunta como falaria e aperte Enter. Com '?' no fim, a busca entende que é pergunta; sem o '?', use 'Perguntar ao Kontrol', no rodapé da busca.",
          "Ele responde sobre saldo ('quanto temos de etanol?'), validade ('o que vence este mês?'), reposição ('o que está acabando?'), compras a caminho, preço e fornecedor das compras anteriores, pedidos, gasto dos projetos e como usar as telas ('como dar baixa em um lote?').",
          "O título da resposta diz o que o Kontrol entendeu. Se não era isso, escreva de outro jeito. Cada linha abre a tela de onde o número saiu.",
          "Só a pergunta vai para o provedor de inteligência artificial. Os números saem do Kontrol, com a sua permissão: quem não vê Compras também não recebe resposta sobre compras.",
          "Aparece para quem pode usar a inteligência artificial, com a função ligada em Governança → Configurações.",
        ],
      },
      {
        titulo: "Listas e formulários",
        itens: [
          "As listas abrem primeiro; para criar, use o botão 'Novo…' no canto direito do cabeçalho. O formulário abre logo abaixo, com o cursor no primeiro campo.",
          "Nas tabelas, clique no título de uma coluna para ordenar e use 'Compacta' para ver mais linhas. Ao rolar a tabela para o lado, a primeira coluna continua visível.",
          "Na linha, a ação mais comum fica à vista; excluir ou cancelar fica no menu '…', sempre com confirmação.",
          "Abas logo abaixo da barra do módulo levam às telas irmãs: por exemplo, Planos e Disputas de reserva em Planejamento.",
        ],
      },
      {
        titulo: "Ajuda na própria tela",
        itens: [
          "O '?' ao lado de um título abre uma caixa com contorno azul que explica aquela parte da tela em poucas linhas. Clique fora dela ou aperte Esc para fechar.",
          "O '?' no canto direito da barra do topo resume a tela atual e leva a esta Central.",
          "Nos cartões de filtro e de etapa, passe o mouse para ler o que cada um mostra. Telas de detalhe (um pedido, uma compra, um projeto) mostram, acima do título, o caminho de volta à lista.",
        ],
      },
    ],
    termos: ["atalho", "command palette", "busca", "pergunta", "tema", "navegação", "menu", "ctrl k", "ajuda"],
  },
  // ──────────────────────── Análises e custeio ────────────────────────
  {
    id: "analises",
    titulo: "Análises",
    grupo: "Análises e custeio",
    href: "/analises",
    resumo: "Catálogo técnico das análises: finalidade, matriz e método.",
    intro:
      "O módulo de Análises é o catálogo central de tudo o que o laboratório oferece. Cada análise cadastrada aqui vira a base para o cálculo de custo, para o planejamento e para os orçamentos. Manter este catálogo correto e completo é o primeiro passo para que todo o restante do sistema produza números confiáveis.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Reunir, em um só lugar, todas as análises que o laboratório executa, com sua identificação técnica.",
          "Servir de referência para custeio, planejamento e orçamentos — todos puxam dados daqui.",
          "Padronizar finalidade, matriz (tipo de amostra) e método de cada ensaio.",
        ],
      },
      {
        titulo: "Criar, duplicar e inativar",
        itens: [
          "Criar: Análises e custeio → Análises → 'Nova análise'. Comece em branco ou copiando etapas, materiais e equipamentos de outra análise.",
          "Duplicar: no menu ⋯ da linha da análise, escolha 'Duplicar' e dê um código novo.",
          "Inativar: na ficha da análise, 'Inativar' a retira de novos orçamentos e planos; o histórico é preservado.",
          "Reativar: abra a ficha da análise inativa e clique em 'Reativar'.",
          "Análise já usada em orçamento ou plano não pode ser excluída — inative-a.",
          "Criar e editar análises exige a permissão 'Editar análises' (padrão: coordenador ou acima).",
        ],
      },
      {
        titulo: "Ligar receitas ao cadastro",
        itens: [
          "O custo de cada reagente vem do cadastro de insumos. Insumo da receita sem ligação entra a R$ 0,00 na análise e no orçamento.",
          "Em Análises, o aviso amarelo mostra quantos faltam; clique em 'Ligar ao cadastro'. Cada linha é um insumo, e a escolha vale para todas as análises que o usam.",
          "Já vem marcado só o que tem o mesmo nome, a mesma unidade e preço no cadastro. Confira o restante antes de marcar.",
          "Se a tela avisar que a unidade é diferente, acerte a conversão no cadastro do insumo, senão o custo sai errado.",
          "Se o item ainda não existe, cadastre-o com o mesmo nome da receita: ao voltar, ele já aparece escolhido.",
        ],
      },
      {
        titulo: "Reagentes alternativos",
        itens: [
          "Insumos com o mesmo 'Grupo' na aba Insumos são alternativas: o orçamento usa só uma, a mais cara entre as que servem (padrão de segurança).",
          "Insumo sem preço cadastrado não conta como zero: a análise e o orçamento avisam, e a revisão do orçamento fica bloqueada até cadastrar o preço.",
          "Para tirar uma alternativa do cálculo, abra a análise → Insumos → 'Alternativas', escolha 'Não serve' e escreva o motivo. O grupo sempre fica com pelo menos uma.",
          "Laboratório, Coordenador, Supervisor e Administrador registram essa decisão; cada registro fica no histórico e na Auditoria. Trocar o insumo da linha zera a avaliação.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Use nomes consistentes e evite duplicar análises que são essencialmente a mesma.",
          "Antes de criar um orçamento novo, confirme que a análise está ativa e atualizada.",
          "Toda alteração relevante fica registrada na Auditoria — use isso para acompanhar mudanças.",
        ],
      },
    ],
    termos: ["ensaio", "exame", "catálogo", "método", "matriz", "nova análise", "duplicar", "inativar", "reativar", "desativar", "alternativa", "grupo de escolha", "sem preço"],
  },
  {
    id: "insumos-por-analise",
    titulo: "Insumos por análise",
    grupo: "Análises e custeio",
    href: "/insumos",
    resumo: "O que cada análise consome, com grupo de alternativas e modo de cobrança.",
    intro:
      "Aqui você confere a 'receita' de cada análise: os insumos de cada etapa e atividade, o custo unitário, a quantidade por amostra e como cada um é cobrado. Ajustar o grupo e a cobrança recalcula o Custeio, e a mesma composição alimenta a previsão de consumo do Planejamento.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Ver, análise por análise, quais insumos ela consome e quanto por amostra.",
          "Marcar alternativas (insumos do mesmo grupo) e dizer se o item é cobrado por amostra ou por execução.",
          "Alimentar o custo técnico (Custeio) e a previsão de consumo (Planejamento).",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Escolha a análise nos botões do topo; a busca acha etapa, atividade ou insumo.",
          "Na linha do insumo, ajuste 'Grupo' e 'Cobrança' e clique em 'Salvar'.",
          "Para incluir ou remover insumos e mudar a quantidade por amostra, abra a análise em Análises e use a aba Insumos da ficha.",
        ],
      },
      {
        titulo: "Grupo e cobrança",
        itens: [
          "Linhas com o mesmo 'Grupo' são alternativas: o custo usa só uma, a mais cara entre as que servem (padrão de segurança). Para tirar uma da conta, marque 'Não serve' em Alternativas, na ficha da análise.",
          "'Por amostra' multiplica o consumo pelo número de amostras. 'Por execução' cobra o item uma vez por corrida e divide entre as amostras do lote. Exemplo: controle de R$ 60 por execução e lote de 12 dá R$ 5 por amostra com o lote cheio; no orçamento de 3 amostras, R$ 20.",
          "Insumo sem preço não conta como zero: a análise e o orçamento avisam até o preço ser cadastrado.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Mantenha as quantidades por amostra, não por lote, para o cálculo escalar corretamente.",
          "Vincule sempre ao insumo cadastrado, para que estoque e custo conversem entre si.",
        ],
      },
    ],
    termos: ["reagente", "consumo", "receita", "grupo", "alternativa", "cobrança", "por amostra", "por execução", "controle"],
  },
  {
    id: "custeio",
    titulo: "Custeio",
    grupo: "Análises e custeio",
    href: "/custeio",
    resumo: "Custo técnico, overhead e preço base por análise.",
    intro:
      "O Custeio transforma os insumos, a mão de obra e o overhead (custos fixos do laboratório) em um custo por amostra e em um preço. É também onde você simula quantas amostras entram numa corrida para ver o custo cair com lotes maiores.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Calcular o custo de cada análise: reagentes + equipamento + pessoal + overhead.",
          "Mostrar o preço: custo total × (1 + fatores de preço).",
          "Simular o número de amostras e comparar análises no gráfico.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Confira a tabela: custo e preço por amostra de cada análise ativa.",
          "No gráfico, escolha as análises e veja os degraus quando uma nova corrida é necessária.",
          "Os fatores de preço (margem, impostos, taxas e fundos) ficam em Análises e custeio → Parâmetros de custeio (Supervisor ou acima).",
        ],
      },
      {
        titulo: "Remuneração da equipe",
        itens: [
          "O salário e o custo-hora de cada técnico só aparecem para quem tem a permissão 'Ver salário dos técnicos'.",
          "Padrão: somente administrador. Para liberar a outro papel: Governança → Privilégios.",
          "Sem a permissão, o valor aparece mascarado; o custo das análises continua correto.",
        ],
      },
      {
        titulo: "Equipamento de parceiro",
        itens: [
          "Quando a análise usa equipamento de outra instituição que cobra por amostra, cadastre o equipamento em Estoque → Equipamentos → Tipos e custo e preencha 'Custo do parceiro por amostra'.",
          "O valor entra no custo de equipamento da análise (valor × peso do vínculo na aba Equipamentos da análise).",
          "Se o valor ainda não foi confirmado, marque 'Valor do parceiro é estimativa' e diga de onde veio; a análise mostra o aviso até a confirmação.",
        ],
      },
      {
        titulo: "Resolver custo pendente no orçamento",
        itens: [
          "Se aparecer custo pendente em 'Novo orçamento' ou em 'Parâmetros econômicos', não trate a falta de base como custo zero nem use a prévia incompleta como total da proposta.",
          "Abra a ficha em Análises e confira os insumos usados. Verifique o preço, a unidade cadastrada e a conversão para a unidade de consumo. Em Custeio, confira o custo da análise antes de voltar ao orçamento.",
        ],
      },
    ],
    termos: ["custo", "preço", "margem", "overhead", "simulação", "salário", "remuneração", "parâmetros de custeio"],
  },

  // ──────────────────────── Compras e Estoque ────────────────────────
  {
    // o id continua "suprimentos" para os links antigos da Ajuda não quebrarem
    id: "suprimentos",
    titulo: "Compras: visão geral",
    grupo: "Compras",
    href: "/suprimentos",
    resumo: "O que espera você e o andamento dos pedidos, do pedido ao recebimento.",
    intro:
      "Compras vai do pedido ao recebimento, e o recebimento lança o lote no Estoque. A visão geral mostra o que espera a sua ação e em que etapa está cada pedido. A barra de cima segue a ordem do trabalho: Visão geral, Pedidos, Compras com fornecedor, Recebimento e Prazos de compra.",
    secoes: [
      {
        titulo: "Onde fica cada coisa",
        itens: [
          "Visão geral: o quadro 'Aguardando você' e o quadro 'Andamento dos pedidos', com as seis etapas.",
          "Pedidos: cada pedido e a etapa em que está, da solicitação ao pagamento.",
          "Compras com fornecedor: as compras fechadas, cada uma ligada ao pedido de onde nasceu. Toda compra nasce de um pedido aprovado; para pedir algo, use 'Novo pedido'. A linha abre o pedido, já no quadro 'Compra'.",
          "Recebimento: registrar o que chegou, numa lista só. A coluna Origem diz se a linha vem de um pedido ou de uma compra sem pedido (como a nova compra de uma pendência). A chegada cria o lote no Estoque.",
          "Prazos de compra: quanto tempo cada compra levou, do pedido à chegada.",
          "O Estoque é um módulo próprio na barra lateral, logo acima de Compras. O Planejamento fica em Projetos, o segundo item do menu, porque o plano vem antes da compra.",
          "Notificações não ficam nesta barra: os avisos vêm de todos os módulos e abrem pelo sino, no topo de qualquer tela.",
        ],
      },
      {
        titulo: "Aguardando você e andamento dos pedidos",
        itens: [
          "O quadro 'Aguardando você' mostra o que depende de você em Compras: pedidos para aprovar (laboratório ou campo, financeiro ou coordenador do projeto), a cotação dos seus pedidos, compras para fechar ou pagar e chegadas a registrar. Clique no nome para abrir o registro; o número abre a lista. O '?' do quadro diz o que fazer em cada caixa.",
          "O quadro 'Andamento dos pedidos' tem uma caixa por etapa (solicitação, aprovação, administrativo, cotação, fechamento de compra, pagamento) com a contagem de pedidos. Cada caixa abre os pedidos daquela etapa. A caixa 'A receber' conta os itens comprados que ainda não chegaram.",
          "As seis etapas são as mesmas na lista de Pedidos e na página de cada pedido.",
          "O que espera você no Estoque (lotes em quarentena, códigos lidos sem cadastro, manutenção vencida) aparece em Estoque → Saldo e lotes; planos em rascunho e disputas de reserva, em Projetos → Planejamento. Tudo junto continua no Início e no sino.",
        ],
      },
      {
        titulo: "Onde foi parar o estoque disponível",
        itens: [
          "A tabela 'Estoque disponível', que ficava nesta visão geral, é a mesma de Estoque → Saldo e lotes. Ela mora só lá agora, com a coluna 'Validade mais próxima'. No fim da visão geral, os botões 'Ver o saldo e os lotes' e 'Ver o que precisa repor' levam ao Estoque.",
          "Um link antigo para a tabela filtrada (por exemplo, só o que precisa repor) abre Saldo e lotes já com o filtro.",
          "O que precisa repor, com o botão de gerar os pedidos de reposição, fica em Estoque → Situação do estoque.",
        ],
      },
    ],
    termos: ["visão geral", "suprimentos", "onde fica", "navegação", "menu", "aguardando você", "andamento", "etapas", "a receber", "compras", "pedidos"],
  },
  {
    id: "estoque",
    titulo: "Estoque",
    grupo: "Estoque",
    href: "/estoque",
    resumo: "Saldos, lotes, validade e reposição.",
    intro:
      "O Estoque controla o material guardado no almoxarifado, por lote, com validade e rastreio. A entrega ao laboratório é a baixa definitiva: o Kontrol não acompanha o uso depois disso. As saídas alimentam a previsão de reposição, que avisa com antecedência considerando a demora das compras da universidade. A regra FEFO (o que vence primeiro sai primeiro) reduz perdas por vencimento.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Acompanhar saldos por insumo e por lote, com data de validade.",
          "Registrar a chegada: quem recebe cadastra o lote e ele já fica disponível, sem etapa de aceite.",
          "Apontar o que precisa ser comprado já, contando o prazo total da compra (tramitação na universidade + entrega) e o que está a caminho.",
        ],
      },
      {
        titulo: "Situação do estoque",
        itens: [
          "Estoque → Situação é o painel único de alertas: cada quadro lista os insumos ou lotes que pedem atenção e por quê. Urgente pede ação agora, Atenção pede acompanhamento de perto, Acompanhar e Cadastro podem esperar.",
          "Cadastros mostra só a contagem (por exemplo, '3 urgentes · 5 de atenção') e leva ao painel. O Início mostra os números Sem estoque, Vencidos ou vencendo e Repor, os mesmos do topo da Situação, e traz as linhas do painel na tabela 'Precisa de atenção hoje'. Tudo sai das mesmas regras; quando a leitura falha, aparece 'sem dado'.",
          "O que não pede ação fica numa linha só, 'Sem alerta agora', que abre com um clique. A explicação de cada quadro de alerta fica no '?' dele.",
          "O painel usa o mesmo saldo da tela de Estoque. Ele mostra o que está registrado no sistema, que pode diferir do que está na prateleira até alguém conferir no Inventário.",
          "Sem estoque é o insumo que já foi recebido e está com o disponível zerado, com ou sem mínimo definido (a linha avisa quando falta o mínimo). Sem mínimo definido lista só o que tem saldo e ainda não tem mínimo. Saldo não conferido significa que não há dado de saldo nesta leitura; Saldo indisponível indica falha de leitura.",
          "Nunca recebido é o insumo cadastrado que ainda não teve nenhuma chegada, como o item novo cadastrado pelo pedido. Ele não conta como Sem estoque, não entra em 'Precisa de atenção' e fica fora da Saúde do estoque. Aparece no quadro cinza 'Nunca recebidos' e no filtro 'Nunca recebido' da lista por insumo e de Saldo e lotes. Se tiver mínimo definido, aparece em Repor. Com a primeira chegada, passa a seguir as regras de todo insumo.",
          "Repor é uma sugestão para análise: considera consumo (saída desfeita por leitura não conta), pedidos abertos e prazo cadastrado. 'Gerar pedidos de reposição', no topo do painel, cria um pedido em rascunho com esses insumos; o botão existe só nessa tela.",
          "'O que pedir primeiro', abaixo dos quadros, põe na ordem de pedir o que está acabando e o que vai vencer. A data de pedir é o dia em que o estoque acaba, no consumo médio, menos o prazo de entrega. 'Sobra no vencimento' é o que ainda resta no lote quando ele vence, usando sempre o que vence antes; o que vence antes de uma compra chegar não conta como estoque, então a quantidade pode ser maior que a do quadro Repor.",
          "'Resumir a lista' pede um parágrafo à inteligência artificial com os nomes, as quantidades e as datas dessa lista. O texto não fica guardado e é descartado se trouxer um número que não está nela.",
          "O quadro 'A caminho', no fim do painel, lista as compras feitas e não recebidas, para conferir antes de pedir de novo. Ele aparece para quem tem acesso a Compras.",
          "Filtre os alertas por Natureza/Rubrica, a categoria do insumo (Consumíveis, Reagente molecular, Plástico, EPI…). O gráfico de movimentos conta registros dos últimos 12 meses e fica indisponível se a leitura estiver incompleta.",
        ],
      },
      {
        titulo: "As três visões da Situação: por insumo, por lote e gráficos",
        itens: [
          "No topo ficam cinco números: Sem estoque, Repor, Vencidos ou vencendo, Compra atrasada e Saúde do estoque. Cada número abre a lista por insumo já filtrada. Um insumo com dois sinais conta nos dois números.",
          "Saúde do estoque é o percentual de insumos em dia, sem nenhum sinal, entre os que já foram recebidos. Exemplo: 40 insumos, 30 em dia, saúde de 75%.",
          "Por insumo: os quadros de alerta e, logo abaixo, 'Tratar por insumo'. Cada insumo aparece com os seus sinais, o disponível comparado ao mínimo e os avisos que o sistema gerou para ele. A lista abre em 'Precisa de atenção'.",
          "Filtros de 'Tratar por insumo': busca, situação e avisos do sistema (com aviso pendente, com avisos tratados ou sem aviso).",
          "'Tratar alerta' marca o aviso como lido para você; 'Arquivar' tira o aviso da sua lista. Nenhum dos dois muda o estoque. Para agir no estoque use 'Dar baixa' e 'Pedir reposição', no mesmo cartão.",
          "Por lote: os lotes com saldo que estão vencidos, vencem em breve ou não têm validade, com as ações de cada lote (dar baixa, bloquear, descartar). 'Todos' mostra a lista inteira.",
          "Gráficos: cobertura, situação por categoria, valor em estoque, entradas e saídas por mês e 'Insumos por situação', em que cada insumo entra uma vez, na situação mais grave. Ao lado ficam as notas de controle e a saúde do estoque.",
        ],
      },
      {
        titulo: "Ficha do insumo",
        itens: [
          "Clique no nome de um insumo em Estoque → Saldo e lotes ou num alerta da Situação do estoque. Ler o código do insumo com o leitor também abre a ficha.",
          "A ficha junta o que antes ficava em seis telas: disponível, reservado, a caminho e mínimo; os lotes, na ordem em que vencem; os pedidos e compras em andamento; as reservas em planos; o consumo mensal; as análises que usam o insumo; e as últimas movimentações.",
          "'A caminho' conta só o que já foi comprado ou autorizado e ainda não chegou. Pedido em aprovação ou cotação aparece na lista como 'Ainda não comprado' e não entra nesse número.",
          "Pedidos, compras e análises só aparecem para quem tem acesso a essas áreas. 'Abrir cadastro' aparece para quem acessa Cadastros.",
          "Quando um número não pôde ser lido, a ficha mostra 'sem dado' em vez de zero.",
        ],
      },
      {
        titulo: "Chegada de lote (Registrar chegada)",
        itens: [
          "Na linha do insumo, clique em 'Registrar chegada' e informe quantidade, validade e o número do lote do fabricante.",
          "Com a inteligência artificial ligada, tire uma foto do rótulo e clique em 'Ler rótulo': o Kontrol preenche o código do lote e a validade, e avisa se o código do fabricante ou o conteúdo não bate com o cadastro. Rótulo só com mês e ano vale até o último dia do mês. Confira com o rótulo antes de confirmar. Vale também para a chegada de compras.",
          "O número do lote também pode ser informado no cadastro do insumo (Cadastros → Insumos → Lotes em estoque → 'Registrar chegada').",
          "O lote entra disponível na hora. Material com validade vencida não entra.",
        ],
      },
      {
        titulo: "Baixa avulsa (Dar baixa)",
        itens: [
          "Use para material que sai fora de um plano: entrega ao laboratório, perda ou quebra, vencimento ou outro motivo.",
          "Onde: Estoque → 'Dar baixa' na linha do insumo, ou 'Dar baixa' na linha de um lote (as outras ações do lote, como bloquear, ajustar e descartar, ficam no menu '…').",
          "Sem escolher o lote, a baixa sai do lote que vence antes (FEFO); escolhendo o lote, sai só dele.",
          "Lote vencido só pode sair com o motivo Vencimento.",
          "Toda baixa pede o motivo e fica no histórico do lote.",
        ],
      },
      {
        titulo: "Planilha de insumos",
        itens: [
          "Estoque → 'Planilha de insumos' baixa a lista completa de insumos em Excel.",
          "Cadastros → Insumos → 'Planilha' baixa a mesma lista.",
          "Para importar alterações, use Cadastros → 'Importar XLSX' (no topo da tela, ao lado de 'Cadastrar insumo'); escolher o arquivo já envia.",
          "Na importação, 'Natureza/Rubrica' (a categoria do insumo) e 'Tipo de embalagem' aceitam só os valores da lista do formulário; grafias conhecidas, como 'Plásticos', entram com o nome da lista. Valor fora da lista ou fornecedor ainda não cadastrado não trava a linha: o campo fica em branco e aparece um aviso.",
          "A coluna 'Categoria de compra' saiu do cadastro: se vier na planilha, é ignorada com aviso. O fornecedor que ainda não está no Kontrol vai em 'Fornecedor fora da lista (empresa e contato)'.",
          "Avisos e erros iguais em várias linhas aparecem uma vez só, com as linhas listadas.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Confira o material ao registrar a chegada: número do lote, validade e quantidade ficam no histórico.",
          "Fique atento aos itens vencendo — priorize o consumo deles (o que vence primeiro sai primeiro).",
          "Use o rastreio para saber em quais análises um lote foi utilizado.",
        ],
      },
      {
        titulo: "Equipamentos: calibração e manutenção",
        itens: [
          "Equipamentos é uma tela só, em Estoque, com três abas: Unidades (cada aparelho, a manutenção e os avisos), Tipos e custo (o cadastro de equipamentos e o custo por dia) e Previsão de compra (o que a equipe vai precisar comprar).",
          "Na aba Unidades, cada linha é um bem: aparelho, veículo, móvel ou computador. Use 'Cadastrar bem' para incluir um e o lápis da linha para mudar. O nome do bem abre a ficha, com todos os campos, o QR, a manutenção e o histórico.",
          "O número do patrimônio também entra no cadastro do equipamento (aba Tipos e custo, ou Cadastros → Equipamentos): ao criar ou editar, o campo 'Número do patrimônio' abre um espaço para cada unidade, seguindo a Quantidade. Com quantidade 3, são três números no mesmo cadastro. Cada número vira uma unidade da aba Unidades; apagar o número não apaga a unidade. O mesmo número não pode estar em duas unidades.",
          "Na ficha da unidade, 'Definir frequência e aviso' diz de quantos em quantos dias a calibração ou manutenção é feita e com quantos dias de antecedência avisar.",
          "Depois de cada serviço, use 'Registrar manutenção ou calibração'. Se o certificado traz a próxima data, informe-a; senão o Kontrol soma a frequência.",
          "Os avisos aparecem no topo da página quando o vencimento se aproxima e ficam lá até alguém agendar o serviço ou clicar em 'Encaminhar' e dizer o que foi decidido.",
          "Nada é bloqueado sozinho. Registrar exige a permissão de editar cadastros.",
        ],
      },
      {
        titulo: "Base patrimonial: planilha, importação e exportação",
        itens: [
          "Em Estoque → Equipamentos → Unidades, 'Baixar modelo' traz a planilha padrão com 17 campos. Os marcados com * são obrigatórios: código patrimonial, bem, proprietário, projeto, local de uso, início do uso e evidência ou protocolo. Na importação, só o projeto pode ficar em branco: o bem entra com o projeto 'A definir', e o filtro 'Projeto a definir' mostra quais faltam.",
          "'Importar planilha' só confere ao escolher o arquivo: mostra quantos bens são novos, quais já estão no Kontrol, as linhas com erro e os possíveis repetidos. Nada é gravado antes do clique em Importar, e a linha com erro fica de fora.",
          "Bem que já está no Kontrol só muda se você marcar a opção de atualizar. Célula vazia mantém o que está cadastrado.",
          "O código patrimonial não se repete. Código parecido, mesma série ou mesmo bem na mesma nota aparecem como aviso, para a pessoa decidir.",
          "Proprietário tem ATGC e UFPR como opções fixas; para as outras, escreva o nome da instituição. O projeto precisa estar cadastrado em Projetos.",
          "Use os filtros de proprietário, projeto, local de uso e responsável pela guarda. 'Exportar Excel' leva só o que está filtrado; a planilha exportada pode ser corrigida e importada de volta.",
          "Os aparelhos cadastrados antes aparecem como 'Incompleto' até ganharem os campos que faltam. Dá para completar aos poucos.",
          "A página do projeto mostra os bens em uso nele. Projeto com bem não pode ser excluído.",
          "O Kontrol é a entrada do patrimônio: o que muda aqui aparece no Patrimônio do Prumo, que se atualiza todo dia de manhã. 'Conexão com o Prumo' abre o Patrimônio e atualiza na hora, para quem tem acesso ao Prumo. A baixa aprovada no Prumo volta para cá e o bem fica como Descartado.",
        ],
      },
      {
        titulo: "Consumo mensal",
        itens: [
          "O consumo mensal fica na ficha do insumo: clique no nome do insumo em Estoque → Saldo e lotes. Na ficha, 'Estimativa manual e histórico de revisões' abre o registro da estimativa.",
          "O Kontrol soma sozinho as saídas de cada mês completo dos últimos 12 meses. Ajustes de inventário não contam como consumo.",
          "A confiança sobe com o histórico: alta com 6 meses ou mais, saída em pelo menos 4 deles e consumo parecido de um mês para outro.",
          "O consumo de referência é o calculado quando a confiança é alta. Antes disso, vale a estimativa manual em embalagens por mês, se alguém a registrou.",
          "Uma nova estimativa manual não apaga as anteriores. Os limites do cálculo ficam em Parâmetros.",
          "Quando o insumo tem prazo de compra e as unidades conferem, o painel mostra quanto falta para cobrir o prazo com o consumo de referência (inclusive a estimativa manual), já descontando o disponível e os pedidos abertos.",
        ],
      },
      {
        titulo: "Saldo e lotes e custo do estoque",
        itens: [
          "Saldo e lotes mostra cada insumo com Disponível, Reservado, A caminho, Mínimo, com as mesmas regras e palavras da Situação do estoque e da ficha do insumo. Os filtros acima da tabela separam o que precisa de atenção.",
          "Em mãos, cobertura, prazo de compra, lotes e consumo de cada insumo ficam na ficha dele. Na ficha, 'Pedir reposição' abre um pedido em rascunho só daquele insumo, quando a previsão sugere comprar.",
          "Custo do estoque (aba na barra do Estoque) é o relatório dos insumos em que o custo do cadastro e o dos lotes liberados divergem.",
        ],
      },
      {
        titulo: "Conferir saldo e estoque físico",
        itens: [
          "Saldo registrado zero significa que o sistema mostra zero naquele registro. Saldo não conferido ou indisponível significa que ainda não dá para afirmar a quantidade. Nenhum dos dois substitui a contagem do estoque físico.",
          "Para conferir o material no local, vá a Estoque → Inventário. Registre a contagem do item ou lote e compare com o saldo do sistema, conforme seu acesso.",
        ],
      },
    ],
    termos: ["ficha do insumo", "ficha", "como está o insumo", "a caminho", "saldo", "lote", "validade", "fefo", "calibração", "manutenção", "equipamento", "patrimônio", "patrimonial", "bem", "bens", "proprietário", "planilha", "importar", "exportar", "garantia", "consumo mensal", "estimativa", "confiança", "reposição", "repor", "mínimo", "ponto de reposição", "rastreio", "entrada", "saída", "dar baixa", "baixa avulsa", "perda", "quebra", "descarte", "vencido", "número do lote", "planilha", "excel", "importar"],
  },
  {
    id: "projetos",
    titulo: "Projetos",
    grupo: "Projetos",
    href: "/projetos",
    resumo: "Cada projeto com o coordenador, os orçamentos, os planos, os pedidos e as compras.",
    intro:
      "Projetos é o segundo item do menu, logo abaixo de Início. A lista mostra cada projeto com o coordenador e o que está em andamento; a página do projeto junta, num lugar só, os orçamentos, os planejamentos, os pedidos e as compras dele.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Ver de uma vez quem coordena cada projeto e quantos pedidos e compras estão em andamento.",
          "Acompanhar o que foi orçado (aprovado) e o que já está comprometido em compras.",
          "Chegar ao Planejamento do que o projeto vai usar, na aba ao lado.",
        ],
      },
      {
        titulo: "Como usar",
        itens: [
          "Clique no nome do projeto para abrir a página dele: no topo, Orçado (aprovado), Comprometido em compras, Planejamentos e Orçamentos; abaixo, as listas de cada um, com 'Ver todos'.",
          "'Cadastrar / editar projetos', no topo da lista, abre o cadastro de projetos (Cadastros → Comercial → Projetos). Na página do projeto, 'Editar cadastro' abre o mesmo cadastro já no projeto.",
          "Com a função ligada em Governança → Configurações, 'Resumir o projeto' escreve um parágrafo com os números do painel: gasto, prazo e pedidos em andamento. O texto não fica guardado. Para o provedor vão os totais, sem o nome do projeto, do cliente nem de pessoas.",
          "Em 'Quem atua neste projeto', o Administrador liga ou desliga cada pessoa. O Coordenador de projeto só altera o projeto e aprova os pedidos dele se estiver ligado ou for o coordenador cadastrado.",
        ],
      },
      {
        titulo: "Projeto sem coordenador (trava)",
        itens: [
          "O coordenador do projeto dá a última aprovação dos pedidos. Sem coordenador, os pedidos do projeto não seguem para aprovação.",
          "A lista e a página do projeto avisam em amarelo; 'Indicar coordenador' abre o cadastro no campo certo. Se a pessoa ainda não tem usuário, use 'Cadastrar nova pessoa' logo abaixo do campo (só o Administrador).",
          "Pedido sem projeto é aprovado pela Supervisão.",
        ],
      },
    ],
    termos: ["projeto", "coordenador", "coordenação", "orçado", "comprometido", "quem atua", "vínculo", "sem coordenador", "resumo", "resumir", "inteligência artificial"],
  },
  {
    id: "planejamento",
    titulo: "Planejamento",
    grupo: "Projetos",
    href: "/planejamento",
    resumo: "Consumo previsto, reservas e faltas de insumos.",
    intro:
      "O Planejamento projeta o consumo de insumos a partir das análises que você pretende executar. Com base no número de amostras, controles e repetições, o sistema calcula o consumo previsto, cria reservas no estoque e ajuda a antecipar compras — evitando tanto a falta quanto o excesso.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Transformar um conjunto de análises previstas em consumo concreto de insumos.",
          "Reservar estoque para o que está planejado, evitando consumo conflitante.",
          "Antecipar compras com base no consumo previsto.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Clique em 'Novo plano', no topo da lista, informe projeto e período e adicione as análises (só as ativas aparecem) com nº de amostras, controles e repetições.",
          "Na lista, 'Ver' e 'Editar' ficam à vista; excluir ou cancelar um plano fica no menu '…' da linha e dentro do próprio plano, sempre com motivo.",
          "Clique em 'Reservar insumos': os lotes ficam separados, mas o saldo ainda não sai do estoque.",
          "Separe o material e escaneie os lotes para conferir com a reserva.",
          "'Retirar insumos e iniciar' tira do estoque as embalagens reservadas e registra quem retirou; sobras não voltam ao almoxarifado. 'Concluir análise' encerra a execução.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Mantenha o plano realista — superestimar reserva trava estoque desnecessariamente.",
          "Libere reservas que não serão usadas para devolver saldo ao estoque.",
          "Com falta de insumo, 'Gerar pedido' abre um pedido com os itens em falta.",
          "Na coluna de falta aparece 'Mesmo tipo com saldo' quando outra marca ou apresentação do mesmo tipo técnico tem estoque. Trocar o insumo da análise é decisão sua; o aviso só mostra que existe a alternativa.",
        ],
      },
      {
        titulo: "Falta que outro plano segura (disputa de reserva)",
        itens: [
          "Se o plano reservado ficou com falta e outro plano reservado segura o mesmo insumo, use 'Pedir reserva de outro plano' na página do plano e diga o motivo.",
          "Coordenador, Supervisor ou Administrador decide na aba 'Disputas de reserva' do Planejamento: transferir (escolhendo o plano que cede) ou negar, sempre com o motivo. A aba mostra quantas disputas esperam a sua decisão, o mesmo número do sino.",
          "A transferência move a reserva lote por lote, validade mais curta primeiro; embalagem fechada vai inteira. O plano que cede fica com a falta e precisa repor ou reservar de novo antes de iniciar.",
          "Se duas pessoas decidirem ao mesmo tempo, só a primeira vale. Quem pediu recebe o aviso da decisão, e tudo fica na Auditoria.",
        ],
      },
    ],
    termos: ["demanda", "reserva", "previsão", "plano", "consumo", "disputa", "transferir reserva", "falta"],
  },
  {
    id: "pedido",
    titulo: "Pedidos",
    grupo: "Compras",
    href: "/pedido",
    resumo: "Do pedido ao pagamento, num acompanhamento só.",
    intro:
      "Pedidos é onde a equipe registra o que precisa comprar (materiais, serviços ou equipamentos) e acompanha cada pedido até o pagamento. Cada pedido tem número próprio, passa por três aprovações e por seis etapas, e a tela sempre mostra com quem ele está, o que falta e o motivo de qualquer bloqueio.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Registrar a necessidade de materiais, serviços e equipamentos e acompanhar até o pagamento.",
          "Organizar a fila com numeração sequencial única (Nº 0001, 0002…), que nunca se repete.",
          "Conduzir cada pedido pelas seis etapas: Solicitação, Aprovação, Administrativo, Cotação, Fechamento de compra e Pagamento.",
          "Na lista, os cartões das etapas mostram quantos pedidos há em cada uma; clique num cartão para ver só os pedidos dela (passe o mouse para ler o que acontece na etapa). 'Em andamento', 'Concluídos', 'Cancelados' e 'Todos' trocam o conjunto.",
          "Os pedidos em andamento aparecem sempre todos. Dos concluídos e cancelados a lista traz os 300 mais recentes; quando há mais, ela avisa e 'Mostrar todos' traz o resto.",
          "Cada linha mostra a barra das etapas (verde = cumprida, amarelo = atual), o status por escrito e o próximo passo, com quem está.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Quem pede clica em 'Novo pedido', preenche título, projeto (ou 'sem projeto'), laboratório ou campo, tipo de material, objetivo e justificativa, adiciona os itens e anexa o orçamento prévio (e o termo de referência, quando houver). 'Enviar para aprovação' manda para a primeira aprovação.",
          "A coordenação do laboratório (Genética, LQA, LHM, LAPOA) ou do campo aprova com 'Aprovar pelo laboratório ou campo'.",
          "O financeiro (função Administrativo) escolhe a fonte de pagamento (Ineo, Funpar, ATGC, CNPq ou outra cadastrada) e o projeto da verba, e aprova com 'Aprovar com esta fonte'. A rubrica é opcional.",
          "'Projeto da verba' é o projeto que paga. Vem com o projeto que quem pediu indicou; se o dinheiro sai de outro, o financeiro troca ali. O pedido passa a ser desse projeto: a aprovação seguinte vai para o coordenador dele, e o termo de referência e o custo seguem o mesmo projeto. O topo do pedido mostra 'Aberto para', com o projeto indicado por quem pediu.",
          "O coordenador do projeto da verba (sem projeto, a Supervisão) dá a última das três aprovações com 'Aprovar pedido'.",
          "O pedido volta para quem pediu fazer a cotação: no quadro 'Cotação: 3 orçamentos', registra 3 orçamentos de fornecedores diferentes, cada um com o documento, e usa 'Enviar cotação ao financeiro'. Sem escolha, fica o de menor valor.",
          "Com a inteligência artificial ligada, escolha o documento e clique em 'Ler e preencher': o Kontrol preenche fornecedor, valor, prazo, validade e condições, e avisa se falta item, se a quantidade difere, se o frete é à parte ou se a soma não bate. Confira com o documento e corrija antes de registrar. Para o provedor vão o arquivo e a lista de itens do pedido (nome e quantidade).",
          "Com dois ou mais orçamentos com documento, 'Comparar' lê cada um e põe os fornecedores lado a lado, item por item: valor, preço por unidade, menor preço, item que falta, quantidade ou produto diferente e frete. A leitura fica guardada no pedido e todos que veem o pedido veem a tabela. Ela ajuda a conferir; quem escolhe o orçamento continua sendo a pessoa.",
          "O financeiro confere a cotação e usa 'Liberar a compra'; pode trocar o escolhido, com justificativa, ou usar 'Devolver a cotação' para quem pediu corrigir (as três aprovações continuam valendo). Liberar cria a compra.",
          "O financeiro faz a compra com o fornecedor ou com a instituição, fora do sistema, e registra no pedido com 'Registrar compra feita'. Quando o material chega, 'Registrar chegada'; serviço pede 'Confirmar entrega (serviço prestado)'.",
          "O pagamento vem depois da entrega: quem paga anexa a nota fiscal e conclui a compra.",
          "Com a inteligência artificial ligada, 'Conferir com o pedido' compara a nota com o orçamento escolhido e com os itens: fornecedor, valor, quantidade e preço. Lê PDF, foto e o XML da NF-e. A conferência mostra onde olhar; ela não trava nem conclui a compra.",
        ],
      },
      {
        titulo: "Aprovar, devolver ou reprovar",
        itens: [
          "Em cada uma das três aprovações há três botões: Aprovar (verde) passa para a próxima; 'Devolver ao solicitante' (amarelo) volta para quem pediu corrigir, sem recomeçar; Reprovar (vermelho) encerra o pedido e avisa quem pediu. O campo do motivo abre depois do clique e é obrigatório para devolver. Na conferência da cotação, o financeiro tem 'Liberar a compra', 'Devolver a cotação' e Reprovar.",
          "Devolvido e corrigido sem mudar itens, valor, justificativa e projeto, o pedido volta direto para quem devolveu. Se algo mudou, passa de novo pelas três aprovações. O pedido avisa antes, por escrito, o que vai acontecer.",
          "O pedido enviado aparece para quem aprova em 'Aguardando você' (Início, sino do topo e visão geral de Compras e de Pedidos), em Notificações e por e-mail.",
          "Na página do pedido, logo abaixo do cabeçalho, ficam a trilha das seis etapas e o quadro 'O que falta agora', com o próximo passo, com quem está e o selo 'Sua vez' quando depende de você. Os botões ficam ali mesmo; os itens para conferir vêm logo abaixo.",
          "O quadro 'Quem aprova' mostra as três aprovações lado a lado e a situação de cada uma; o '?' explica o detalhe. Se o projeto não tem coordenador ou o laboratório não tem coordenação, o envio trava e o quadro diz o que falta.",
          "O 'Quadro de aprovações', na lista de Pedidos, mostra um pedido por linha com as três bolinhas (laboratório ou campo, financeiro e projeto) e a da cotação. Clique na bolinha para ver quem decidiu e o motivo; quem decide aprova, devolve ou reprova ali mesmo. A cotação e a conferência do financeiro abrem o pedido, onde estão os 3 orçamentos.",
          "Na ausência de quem aprova, o Administrador ou quem tem 'Conduzir a compra inteira' decide no lugar, e isso fica registrado. Na ausência de quem pediu, eles também fazem a cotação.",
          "Quem pediu não dá a aprovação final do próprio pedido, a não ser que coordene o projeto ou tenha 'Conduzir a compra inteira'.",
        ],
      },
      {
        titulo: "Regras e exceções em resumo",
        itens: [
          "Ciclo de compras: vale a data em que o financeiro libera a compra, depois de conferir a cotação. Liberada até o dia 10, entra no ciclo do mês; depois, no ciclo seguinte. Dia 10 no sábado ou no domingo vale até a segunda. Feriado ainda não entra na conta. A etiqueta do ciclo fica no topo do pedido; o '?' ao lado dá a frase inteira.",
          "Pedido do ciclo seguinte fica em 'Aprovado para compra' e a compra só fecha a partir do dia 1 do mês do ciclo. Urgência Alta ou Crítica, com justificativa, fura o ciclo; quem tem 'Conduzir a compra inteira' também segue antes, e a passagem fica registrada no pedido, em 'Aprovações e decisões'.",
          "Quem pede não define a urgência: o pedido nasce Normal. Quem tem a permissão 'Definir urgência do pedido' (a função Administrativo e o Administrador) muda pelo botão 'Definir urgência', no topo do pedido, com justificativa. A mudança fica registrada no pedido, em 'Aprovações e decisões'.",
          "Pedido gerado pelo Kontrol por falta de estoque (reposição de insumo crítico ou falta para iniciar um planejamento) nasce urgente, com o motivo escrito; o administrativo pode baixar a urgência.",
          "Todo pedido precisa de 3 orçamentos de fornecedores diferentes, registrados por quem pede na cotação, depois das três aprovações, e conferidos pelo financeiro. Não há dispensa por tipo de despesa (inclusive FUNPAR e Petrobras).",
          "Se o escolhido não é o de menor valor, a justificativa é obrigatória (prazo, qualidade, exclusividade). Quem escolheu, quando e por quê ficam registrados, e o fornecedor escolhido vai para a compra.",
          "Pagamento: produto depois da entrega, serviço depois da prestação, diária antes da viagem. Outra exceção só com acordo registrado no pedido ('Registrar exceção (pagar antes)').",
          "Produto controlado (clorofórmio, acetona) só pela FUNPAR, em projeto com recurso na fundação.",
          "\"A caminho\" conta só o que foi comprado ou autorizado. Pedido que ainda espera aprovação aparece à parte e não garante entrega.",
        ],
      },
      {
        titulo: "Criar e editar o pedido",
        itens: [
          "Os itens entram no próprio formulário: preencha um item e use 'Adicionar item'; ele vai para a lista, onde dá para editar ou remover. Para enviar, o pedido precisa de ao menos um item com especificação, quantidade e unidade.",
          "Com a inteligência artificial ligada, dá para escrever tudo de uma vez em 'Escreva o que precisa' (ex.: '2 caixas de ponteira de 200 µL e 1 kit de extração') e clicar em 'Montar itens'. O Kontrol põe os itens na lista, liga ao insumo do cadastro quando é claramente o mesmo e avisa o que conferir: quantidade não dita, embalagem diferente, item novo e o que já há no estoque ou a caminho. Para o provedor vão o texto e os nomes dos insumos, sem preços nem projeto.",
          "Ao escolher um insumo existente, o pedido mostra o disponível, o reservado para planos, o que já está pedido e a caminho (com atraso, se houver) e onde o insumo está guardado. Confira antes de pedir de novo.",
          "Item que o laboratório nunca comprou: se não estiver em 'Insumo existente', escreva em 'Especificação'. Ele entra como 'Item novo'; quem pede não precisa cadastrar nada.",
          "O item novo precisa virar insumo antes da aprovação financeira: quem tem 'Editar insumos' usa 'Cadastrar insumo' no item (ou 'Ligar a este', se ele já existe com outro nome). Até lá, 'Aprovar com esta fonte' fica desabilitado e diz o motivo. O insumo nasce sem lote e aparece no Estoque como 'Nunca recebido'.",
          "Com a inteligência artificial ligada, 'Cadastrar insumo' também lê a foto do rótulo ou a descrição e preenche o cadastro; confira antes de cadastrar.",
          "O orçamento prévio e o termo de referência são de quem pede e entram no próprio 'Novo pedido': tipo, título, arquivo, link ou referência externa e observação (onde vai, por exemplo, o valor estimado). Tudo é opcional; 'Adicionar outro documento' abre mais um. Arquivo: PDF, imagem, DOCX, XLSX ou XML, até 3,5 MB somando todos.",
          "'Enviar para aprovação' grava o pedido e já o envia. 'Guardar rascunho' guarda para terminar depois. Fechar o formulário com algo preenchido pede confirmação antes de descartar.",
          "Itens ficam livres para alteração em rascunho ou devolvido para ajuste; coordenador ou superior também os altera nas outras etapas, até o pedido ser concluído ou cancelado.",
          "No topo do pedido, 'Editar' altera os dados gerais. 'Apagar' (no topo e na lista) tira o pedido do Kontrol em qualquer etapa, com itens, documentos, orçamentos e a compra ligada; quem pediu recebe um aviso. Exige a permissão 'Aprovar pedidos'. Se já chegou material no estoque, não apaga: use 'Cancelar', que guarda o histórico. Para apagar muitos de uma vez, tudo ou um período, veja 'Apagar o histórico de compras' na ajuda de Compras com fornecedor.",
          "Na lista, o botão da coluna 'Itens', com a quantidade, abre um resumo rápido do pedido; o número da coluna 'Nº' abre o pedido inteiro.",
        ],
      },
      {
        titulo: "Compra, chegada e pagamento",
        itens: [
          "A compra é conduzida no pedido, no quadro 'Compra': fornecedor, situação, previsão de entrega, chegada, pendência e 'Imprimir / PDF'. A tela da compra, em Compras com fornecedor, fica para consulta.",
          "O fechamento é sempre do financeiro (função Administrativo); na ausência, o Administrador ou quem tem 'Conduzir a compra inteira'. O Kontrol não envia nada ao fornecedor nem à instituição: o financeiro faz o contato e depois usa 'Registrar compra feita', dizendo como a compra foi feita. A forma já vem pela fonte de pagamento (Funpar e Ineo, pela instituição) e pode ser trocada.",
          "Direto com o fornecedor, a compra fica como enviada, com a previsão de entrega (o prazo do orçamento escolhido ou, sem ele, o do cadastro). Pela fundação, universidade ou outra instituição são dois momentos: o registro, com o nome da instituição e o protocolo, e, quando ela fizer o pedido, 'Instituição enviou ao fornecedor'.",
          "Se o orçamento escolhido trouxe só o nome do fornecedor, o quadro 'Compra' avisa e deixa escolher o fornecedor do cadastro (ou cadastrar).",
          "Faltou algo na entrega: 'Encerrar com pendência' e escolha o destino do que faltou: comprar de novo, desistir ou já atendido de outra forma.",
          "Pagamento só depois da entrega: materiais e equipamentos precisam da chegada registrada; serviço, de 'Confirmar entrega (serviço prestado)'. Diária é paga antes da viagem. Pagar antes só com 'Registrar exceção (pagar antes)', que pede o acordo por escrito.",
          "Documentos, comunicações e o quadro 'Aprovações e decisões' (quem fez o quê e quando) ficam dentro do pedido.",
        ],
      },
      {
        titulo: "Produtos controlados (clorofórmio, acetona)",
        itens: [
          "A ATGC não tem licença para comprar produto controlado. A compra só sai pela FUNPAR, em projeto com recurso na fundação.",
          "Essa trava é uma regra operacional do laboratório. Ela não comprova o atendimento às exigências legais do produto: isso continua com a FUNPAR e com os responsáveis.",
          "O pedido mostra a faixa 'Produto controlado' quando algum item é controlado: o insumo marcado em Cadastros > Insumos ou, sem insumo escolhido, um item com clorofórmio ou acetona no nome.",
          "Pedido com controlado precisa de projeto, e a fonte de pagamento tem que ser a FUNPAR.",
          "Não pode ser compra direta: em 'Registrar compra feita', a opção 'Direto com o fornecedor' fica bloqueada e a instituição tem que ser a FUNPAR.",
        ],
      },
      {
        titulo: "Pessoas que aprovam e ainda não têm usuário",
        itens: [
          "Coordenador que ainda não tem usuário: em Cadastros, no projeto ou em Laboratórios e áreas, use 'Cadastrar nova pessoa' logo abaixo do campo. A pessoa é criada com uma senha provisória e já vem escolhida no campo. Só o Administrador cadastra.",
          "Pessoa pré-aprovada que ainda não entrou aparece no fim da lista do campo, como '(pré-aprovado)'. Ao escolher, o Kontrol abre o cadastro com nome e e-mail preenchidos; confirmado, a conta é criada e a pessoa fica no campo.",
          "Para trocar o nome ou a função de quem está pré-aprovado antes de entrar: Governança > Usuários, ⋯ na linha da pessoa, Editar.",
        ],
      },
      {
        titulo: "Pedidos da ordem antiga (enviados antes de 27/11/2026)",
        itens: [
          "Os pedidos que já estavam no caminho em 27/11 terminam na ordem antiga: primeiro o coordenador do projeto aprova ('Aprovar pedido'); material de consumo de laboratório passa depois pela coordenação do laboratório.",
          "Depois, o administrativo usa 'Formalizar em compras', define fonte e rubrica e autoriza. Em seguida vêm os 3 orçamentos no quadro 'Orçamentos' ('Marcar cotações recebidas' só libera com os 3), a escolha e a aprovação final ('Aprovar compra final').",
          "Nessa ordem, o ciclo do dia 10 conta da aprovação da coordenação, e o pedido do ciclo seguinte espera em 'Validado' até o dia 1. Daí em diante (compra, chegada e pagamento) as duas ordens são iguais.",
        ],
      },
    ],
    termos: ["solicitação", "demanda interna", "material", "serviço", "compra", "numeração", "itens", "editar", "apagar", "excluir", "pagamento", "entrega", "exceção", "orçamentos", "cotação", "cotações", "fornecedor", "ciclo", "dia 10", "ciclo seguinte", "trava", "urgência", "devolução", "devolver", "reprovar", "reenviar", "ajuste", "controlado", "clorofórmio", "acetona", "funpar", "financeiro", "fonte de pagamento", "projeto da verba", "verba", "quem aprova", "ordem antiga"],
  },
  {
    id: "compras",
    titulo: "Compras com fornecedor",
    grupo: "Compras",
    href: "/compras",
    resumo: "A compra de cada pedido: fornecedor, envio e chegada.",
    intro:
      "A compra é o registro do que foi comprado do fornecedor. Ela nasce de um pedido aprovado (ou da reposição automática) e segue com ele. A compra que nasceu de um pedido é conduzida no próprio pedido, no quadro 'Compra'; esta lista reúne todas e a tela da compra serve para consulta e impressão. Fica em Compras → Compras com fornecedor.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Acompanhar a compra depois que o pedido foi aprovado: fornecedor, envio e recebimento.",
          "Reunir as compras, inclusive as geradas por reposição automática.",
          "Registrar a entrada de itens, que já ficam disponíveis no Estoque.",
          "Em Estoque → Situação, o quadro 'A caminho' lista as compras feitas e não recebidas: quanto foi pedido, recebido e falta receber, a previsão (informada na compra ou estimada pelo prazo) e os atrasos.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "A compra nasce no pedido, quando o financeiro confere a cotação e usa 'Liberar a compra' (nos pedidos da ordem antiga, pelo botão 'Formalizar em compras'). Em Compras → Compras com fornecedor, a linha abre o pedido, já no quadro 'Compra'. Não há compra avulsa: se faltar o pedido, crie um em 'Novo pedido'.",
          "No pedido, o financeiro confere o fornecedor no quadro 'Compra', faz a compra e usa 'Registrar compra feita': direto com o fornecedor, a compra já fica como enviada, com a previsão de entrega.",
          "Ao chegar, clique em 'Registrar chegada' na linha do item, em Compras → Recebimento, no pedido ou na compra. É o mesmo registro nos três lugares: dá entrada no estoque e marca o item do pedido como recebido. Confira o 'Preço na nota': ao confirmar, ele vira o preço do cadastro do insumo, usado nos próximos orçamentos.",
          "Se faltar algo, use 'Encerrar com pendência' no quadro 'Compra' do pedido e escolha, nos cartões, o destino do que faltou: comprar de novo, desistir ou já atendido de outra forma. O '?' explica cada um.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "A compra ligada a um pedido é aprovada junto com ele, sem segunda aprovação aqui.",
          "A compra sem pedido (a nova compra de uma pendência ou a reposição automática) segue na própria tela, com 'Aprovar', 'Marcar enviado' e 'Encerrar com pendência'.",
          "'Cancelar compra' fica na tela da compra, enquanto nada chegou.",
          "Aproveite os rascunhos automáticos para não esquecer reposições críticas.",
          "Receba sempre pela compra ou pelo pedido, assim o rastreio do lote fica completo.",
          "O 'Preço na nota' já vem com o preço da compra; corrija se a nota veio diferente. Em branco, o cadastro não muda. Se a chegada for estornada, o cadastro volta ao preço de antes. Proposta já emitida não muda.",
          "Cheque divergências de quantidade no recebimento antes de fechar o pedido.",
          "Registrou um recebimento por engano? Use 'Estornar' ao lado do item. O app mostra o que será desfeito e pede confirmação: o lote sai do estoque e o item volta a ficar pendente.",
        ],
      },
      {
        titulo: "Apagar o histórico de compras (só o administrador)",
        itens: [
          "A lixeira no topo de Pedidos e de Compras com fornecedor abre a tela. Escolha 'Tudo' ou 'Um período' (vale o dia em que o pedido foi aberto) e confira a lista; desmarque o que quiser guardar.",
          "O pedido e as compras ligadas a ele saem juntos, com itens, orçamentos, aprovações, documentos e chegadas. Para confirmar, é preciso digitar APAGAR. Não dá para desfazer.",
          "O que está em andamento fica de fora. Para apagar também, marque 'Incluir o que está em andamento'.",
          "O material que já entrou no estoque continua lá, com o mesmo saldo e o mesmo custo; o lote só deixa de mostrar de que compra veio. Lote que era teste se apaga na página do próprio lote, em Estoque.",
          "O valor dessas compras sai das contas dos projetos, e elas deixam de contar em Prazos de compra.",
          "Antes de apagar, o Kontrol guarda uma cópia. Em 'Limpezas feitas', na mesma tela, ficam quem apagou, quando, o motivo, os lotes que ficaram no estoque e a cópia em planilha.",
        ],
      },
      {
        titulo: "Prazos de compra (ATGC, Funpar e outros caminhos)",
        itens: [
          "Em Compras → Prazos de compra, veja quanto tempo as compras levaram, do envio do pedido para aprovação até a chegada.",
          "O prazo aparece por caminho (Funpar, compra direta ATGC, universidade...), por categoria e por insumo, com o número de compras medidas e a confiança.",
          "Curto: metade das compras chegou até ali. Intermediário: 3 de cada 4. Conservador: 9 de cada 10. Para insumo crítico, planeje pelo conservador.",
          "Pedido aberto, atrasado ou cancelado não entra na conta. Informe a instituição ou a modalidade no pedido para o caminho sair certo.",
        ],
      },
    ],
    termos: ["fornecedor", "recebimento", "aprovação", "pedido de compra", "prazo", "funpar", "lead time", "tempo de compra"],
  },

  // ───────────────────────────── Orçamentos ────────────────────────────
  {
    id: "orcamento-demandas",
    titulo: "Criar e revisar um orçamento",
    grupo: "Orçamentos",
    href: "/orcamento/demandas",
    resumo: "Pedidos de cliente em andamento, antes da proposta emitida.",
    intro:
      "Este é o estágio inicial do funil comercial: registrar o pedido do cliente e completar o orçamento até que a proposta possa ser emitida. Serve para não perder oportunidades e para reunir as informações necessárias (escopo, prazo, contato).",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Registrar o pedido do cliente assim que ele chega (Orçamentos → Novo orçamento).",
          "Completar escopo, prazo e dados de contato.",
          "Servir de origem para o orçamento de Análises/Lab. ou de Projetos.",
        ],
      },
      {
        titulo: "Criar e revisar antes de emitir",
        itens: [
          "Registre o que o cliente solicitou e o contexto.",
          "Complemente com escopo e prazo para calcular o orçamento.",
          "O formulário pede primeiro título, cliente, descrição, amostras e análises. Projeto, prioridade, responsável, datas e observações ficam em 'Mais dados'.",
          "Sob as abas das etapas ficam o custo, o total e o que falta para emitir. Clique em 'Faltam itens para emitir' para ver a lista e ir direto ao ponto.",
          "Criar o orçamento não emite a proposta. Revise os custos e, quando a etapa se aplicar, confira os Parâmetros econômicos antes de seguir para Proposta final.",
          "Na Proposta final, 'Editar' ao lado da descrição abre o texto que o cliente lê. Com a função ligada em Configurações, 'Rascunhar a descrição' escreve uma primeira versão a partir das análises e do número de amostras. Leia, ajuste e salve: antes disso nada muda, e 'Voltar ao texto anterior' desfaz.",
          "A emissão é uma ação separada na etapa Proposta final. Para consultar uma versão já emitida, use o Histórico de orçamentos.",
        ],
      },
      {
        titulo: "Começar de um orçamento anterior",
        itens: [
          "Em Novo orçamento, escolha em 'Começar de um orçamento anterior', ou use o ícone de cópia na lista e no orçamento aberto.",
          "Vêm título, modalidade, empresa emissora, descrição, tipos de amostra, análises e quantidades. Cliente, projeto, responsável, datas e observações ficam em branco.",
          "Os custos do projeto e os textos editados da proposta não vêm. Os preços são calculados com os custos de hoje.",
        ],
      },
      {
        titulo: "Conferir um salvamento sem confirmação",
        itens: [
          "Ao editar em 'Dados do orçamento', se a tela avisar que não foi possível confirmar o salvamento, os campos continuam nesta aba. Confira o registro em outra aba antes de tentar novamente: a falta de confirmação não diz se a alteração foi gravada.",
          "Se aparecer 'Alterações não enviadas' por falta de conexão, não houve envio. Mantenha o formulário aberto e tente novamente quando houver conexão.",
        ],
      },
    ],
    termos: ["lead", "cliente", "proposta", "demanda comercial", "copiar orçamento", "duplicar orçamento", "falta para emitir", "criar orçamento sem emitir", "salvamento não confirmado"],
  },
  {
    id: "orcamento-analises",
    titulo: "Orçamento de Análises/Lab.",
    grupo: "Orçamentos",
    href: "/orcamento",
    resumo: "Propostas com análises e quantidades; o preço fica registrado na emissão.",
    intro:
      "Aqui você monta a proposta comercial com base nas análises e seus preços. Na emissão, a proposta guarda o custo e o preço daquele momento, para que mudanças posteriores de custo não alterem o que foi enviado ao cliente. Ao ser aprovada, pode gerar um planejamento de execução.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Elaborar propostas com análises e quantidades, usando o preço do Custeio.",
          "Registrar custo e preço no momento da emissão.",
          "Conectar a venda à execução, gerando planejamento na aprovação.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Inclua as análises e as quantidades desejadas na proposta.",
          "O custo é o da quantidade pedida: uma corrida incompleta custa o mesmo que a cheia. A tela mostra quantas corridas são e quantas amostras ainda cabem.",
          "Se a corrida vai ser completada com amostras de outros trabalhos, marque 'Dividir a corrida' na análise e salve: o orçamento passa a cobrar só os lugares que usa. Exemplo: 5 amostras numa corrida de 24 pagam 5/24 do kit e da bancada. Se os outros trabalhos não vierem, a diferença fica com o laboratório.",
          "Marcou os custos de laboratório como revisados e precisa mudar algo? No custo das análises, em 'Revisão técnica dos custos', use 'Reabrir revisão'. A proposta que já foi emitida não muda: revise de novo e emita outra versão.",
          "Se aparecer 'Custo incompleto', abra a receita indicada e ligue os insumos ao cadastro, ou cadastre o preço; depois use 'Recalcular preços'.",
          "Revise os parâmetros econômicos (margens, impostos) antes de emitir. Imposto e lucro nascem em branco: preencha em cada orçamento. Sem eles o orçamento não é emitido; em 0%, a emissão pede confirmação.",
          "Na aba 'Documento do cliente', escolha como a tabela sai: 'Por serviço' mostra uma linha por análise e uma só para a execução do projeto; 'Item a item' abre pessoal, material e viagens. O total é o mesmo.",
          "Emita a proposta. Depois da aprovação, o Coordenador recebe um aviso e cria o planejamento pelo botão 'Gerar planejamento desta proposta'; nada é criado sozinho.",
          "Escolha quem assina a proposta na aba 'Documento do cliente', na seção Aceite. A lista de pessoas, com cargo e registro profissional, fica em Orçamentos → Configurações → Documento da proposta.",
          "A emissão dá o número à proposta: 106/2026, 107/2026 e assim por diante. A segunda versão do mesmo orçamento sai como 106/2026-v2.",
          "Na proposta emitida, 'Enviar por e-mail' abre a mensagem pronta: confira o endereço e o texto e envie. O cliente recebe o link para ler, aprovar ou pedir um ajuste, e a proposta passa a 'Enviada ao cliente'. Nada sai sem você apertar o botão. A conta que envia aparece em Configurações, na tela Documento da proposta, com o botão 'Conferir'.",
          "Se preferir WhatsApp ou o seu próprio e-mail, abra 'Link de aprovação do cliente' e crie o link: a mesma mensagem aparece pronta para copiar.",
          "Pelo mesmo link o cliente aprova, pede um ajuste ou diz que não vai seguir. A resposta aparece no alto da proposta e a coordenação recebe um aviso. Para atender a um ajuste, mude o orçamento e emita uma nova versão; para encerrar, use 'Registrar como recusada'.",
          "Com a proposta aprovada, não se emite outra por cima. Para mudar o combinado, use 'Reformular (reabrir)' nos custos de projeto: a nova versão, quando aprovada, substitui a anterior. Ou cancele a aprovação na própria proposta e emita de novo.",
        ],
      },
      {
        titulo: "Apagar um orçamento",
        itens: [
          "Na lista de orçamentos, a lixeira em 'Ações' apaga o orçamento com os custos e as propostas dele, depois de uma confirmação. Uma cópia fica guardada.",
          "Proposta que já foi ao cliente (enviada, aprovada, recusada ou com link criado) só pode ser apagada pelas pessoas que a direção autorizou. Para as outras, a lixeira mostra quem pode.",
          "Orçamento com planejamento aberto não pode ser apagado: cancele ou exclua o planejamento antes.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Confira a proposta antes de enviar — o preço registrado é o que vale para o cliente.",
          "Garanta que os parâmetros econômicos estejam atualizados antes de emitir em lote.",
        ],
      },
    ],
    termos: ["proposta", "preço", "snapshot", "aprovação", "venda", "número", "numeração", "assinatura", "quem assina", "enviar", "e-mail", "link", "apagar", "excluir", "lixeira"],
  },
  {
    id: "orcamento-projetos",
    titulo: "Orçamento de Projetos",
    grupo: "Orçamentos",
    href: "/orcamento/demandas",
    resumo: "Custos próprios do projeto por rubrica, dentro da proposta.",
    intro:
      "Os custos de projeto são uma etapa do orçamento: abra o orçamento em Orçamentos e vá para a etapa \"Custos do projeto\". Lá você lança os itens por rubrica (PE Pessoal, MC Material de consumo, MP Material permanente, ST Serviços de terceiros, VD Viagens e diárias, OU Outros), marca os meses do pessoal, informa as viagens e inclui análises laboratoriais dentro do projeto. Os valores são custo técnico; os parâmetros econômicos entram na etapa seguinte.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Montar os custos próprios do projeto por rubrica, a partir do catálogo ou de itens manuais.",
          "Calcular o pessoal por meses marcados (valor mensal × meses) e as viagens pelas entradas de campo.",
          "Exportar os custos do projeto em XLSX ou DOCX.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "Em Orçamentos, abra o orçamento e vá para a etapa \"Custos do projeto\". Se ainda não houver custos de projeto, use \"Criar orçamento de projeto\".",
          "Em cada rubrica, adicione itens do catálogo (com busca) ou manuais; edite e remova pela própria linha.",
          "No Pessoal, marque os meses na grade (paginada por ano) e clique em \"Salvar meses\". Em Viagens, preencha as entradas e clique em \"Salvar e recalcular\".",
          "Um coordenador (ou superior) usa \"Concluir revisão dos custos\": os custos ficam travados e a proposta libera parâmetros e emissão.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Confira os totais por rubrica antes de concluir a revisão: ela trava a edição. Para mudar depois, use \"Reabrir revisão\".",
          "Em \"Anexos\", guarde as cotações e os documentos que explicam os custos. São internos: não entram na proposta do cliente.",
          "Nas viagens, salvar as entradas recalcula as quantidades automáticas e substitui ajustes manuais dessas linhas.",
        ],
      },
      {
        titulo: "Catálogo ligado a Insumos e Técnicos",
        itens: [
          "Em Orçamentos → Modelos e catálogo, o botão de corrente (\"Ligar ao cadastro\") liga um item de Material de consumo a um insumo, ou um item de Pessoal a um técnico. A lista sugere os nomes parecidos; você escolhe um a um e pode desfazer.",
          "Diga se o valor do insumo é por embalagem (caixa, fardo, frasco) ou por unidade; no técnico, por mês ou por hora.",
          "Ligado, o valor do catálogo vem do cadastro e acompanha as mudanças dele. Insumo ou técnico sem custo no cadastro não substitui o valor do catálogo; a tela avisa.",
          "No orçamento, o item ligado aparece com \"Do cadastro de Insumos\" ou \"Do cadastro de Técnicos\". Mudar o valor na linha vale só para aquela proposta: o catálogo continua com o valor do cadastro, e a planilha do catálogo também não muda esse valor.",
          "Orçamentos já feitos não mudam. Ligar pessoal exige \"Ver salário dos técnicos\"; sem \"Valores de pessoal no orçamento\", o valor continua XXX.",
        ],
      },
    ],
    termos: ["projeto", "rubrica", "pessoal", "meses", "viagens", "diárias", "catálogo", "revisão", "ligar ao cadastro", "vínculo", "insumo", "técnico", "embalagem"],
  },
  {
    id: "orcamento-historico",
    titulo: "Consultar uma proposta já emitida",
    grupo: "Orçamentos",
    href: "/orcamento/historico",
    resumo: "Localize a versão emitida, abra o documento e compare com a anterior.",
    intro:
      "Consulte os custos, parâmetros e valores gravados na emissão. Não recalcule esses valores com os cadastros atuais: eles podem ter mudado desde então.",
    secoes: [
      {
        titulo: "Passo a passo",
        itens: [
          "Em 'Histórico de orçamentos', busque por 'Número, título ou cliente' e clique em 'Filtrar'. Confira a versão (v1, v2…) e a data de emissão.",
          "Clique no número da proposta ou abra 'Detalhes' → 'Abrir / PDF' para consultar a emissão.",
          "Se houver uma versão anterior disponível, abra 'Detalhes' → 'Comparar com a anterior' para ver as duas lado a lado.",
        ],
      },
      {
        titulo: "Se não encontrar a proposta",
        itens: [
          "Use 'Limpar' se houver filtros ativos. Confira os dados da busca, se a proposta chegou a ser emitida e se você tem acesso a ela.",
        ],
      },
      {
        titulo: "Ajustar taxas de uma proposta já enviada",
        itens: [
          "A versão enviada não muda: valores, taxas e memória de cálculo ficam congelados na emissão, e nem o banco aceita alterá-los.",
          "Para mudar impostos, incubação, fundos ou lucro, ajuste os parâmetros na própria proposta e emita de novo. Sai uma nova versão (v2, v3…) e a anterior fica como 'substituída', com o link antigo desativado.",
          "Use 'Comparar com a anterior' para mostrar ao cliente o que mudou entre as versões.",
        ],
      },
    ],
    termos: ["histórico", "proposta emitida", "versão anterior", "segunda via", "PDF", "nova versão", "ajustar taxa", "reemitir"],
  },
  {
    id: "orcamento-parametros",
    titulo: "Parâmetros econômicos",
    grupo: "Orçamentos",
    href: "/orcamento/parametros",
    resumo: "Margens, impostos e fundos aplicados aos orçamentos.",
    intro:
      "Os parâmetros econômicos definem as regras financeiras que o sistema aplica ao calcular preços: margens de lucro, impostos e fundos institucionais. Imposto e margem daqui formam só a tabela de preços das análises: em cada orçamento, os dois são preenchidos na hora. Por afetarem todos os novos orçamentos, devem ser revisados com cuidado, especialmente antes de campanhas comerciais ou mudanças de política de preço.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Centralizar margens, impostos e fundos usados no cálculo de preço.",
          "Fica em Orçamentos → Configurações, ao lado de Documento da proposta e Modelos e catálogo.",
          "Garantir consistência de preços entre todos os orçamentos.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Revise os parâmetros antes de emitir orçamentos em lote.",
          "Lembre-se: mudanças aqui afetam novos orçamentos, não as propostas já emitidas.",
          "Para uma proposta só, ajuste as taxas dentro dela, na etapa de parâmetros. Se ela já foi enviada, a mudança vale na próxima versão emitida.",
          "Documente o motivo de alterações relevantes — elas ficam na Auditoria.",
        ],
      },
    ],
    termos: ["margem", "imposto", "fundo", "preço", "parâmetro"],
  },

  // ────────────────────────────── Cadastros ────────────────────────────
  {
    id: "cadastros",
    titulo: "Cadastros",
    grupo: "Cadastros",
    href: "/cadastros",
    resumo: "Bases de apoio: projetos, clientes, insumos, equipamentos e mais.",
    intro:
      "Os Cadastros são as bases de apoio que sustentam todo o app: projetos, clientes, insumos, equipamentos, fornecedores, fontes de pagamento, técnicos, laboratórios e áreas, locais e overhead. Como praticamente todos os outros módulos consultam esses dados, mantê-los corretos e sem duplicidade é essencial para a confiabilidade de estoque, custeio e orçamentos.",
    secoes: [
      {
        titulo: "O que você cadastra aqui",
        itens: [
          "Projetos (com o coordenador, que dá a última aprovação dos pedidos) e clientes que aparecem em pedidos e orçamentos.",
          "Insumos e suas políticas de reposição, usados por estoque e custeio.",
          "Equipamentos, fornecedores, fontes de pagamento (Ineo, Funpar, ATGC, CNPq…), técnicos, laboratórios e áreas (com a coordenação que aprova primeiro), locais e custos fixos (overhead), como a incubação UFPR mensal.",
        ],
      },
      {
        titulo: "Visão geral dos cadastros",
        itens: [
          "A primeira tela de Cadastros mostra o que falta preencher (Qualidade dos cadastros) e a lista de todos os cadastros, por grupo.",
          "Os alertas de estoque saíram daqui: ficam em Estoque → Situação do estoque. Quem acessa o Estoque vê em Cadastros um cartão com a contagem, que abre o painel.",
        ],
      },
      {
        titulo: "Passo a passo",
        itens: [
          "A barra de Cadastros tem 4 grupos: Materiais (insumos, tipos técnicos, equipamentos, previsão de equipamentos e locais; equipamentos e previsão abrem em Estoque → Equipamentos), Pessoas e áreas (técnicos, laboratórios e áreas, responsáveis por etapa), Comercial (clientes, projetos, fornecedores e fontes de pagamento) e Custos (overhead). O grupo abre o primeiro cadastro; as abas logo abaixo levam aos outros.",
          "Os mesmos grupos aparecem em 'Todos os cadastros', na primeira tela de Cadastros, e a busca (Ctrl+K) abre qualquer cadastro pelo nome.",
          "Crie ou edite o registro com os campos solicitados.",
          "Revise periodicamente para corrigir duplicidades e dados desatualizados.",
        ],
      },
      {
        titulo: "Insumos, lotes e planilha",
        itens: [
          "Na ficha do insumo, 'Lotes em estoque' mostra cada lote com seu número, validade e saldo.",
          "'Registrar chegada' cria um lote novo com o número do lote do fabricante; 'Dar baixa' retira material com motivo (consumo, perda ou quebra, vencimento).",
          "'Planilha' (no topo de cada cadastro) baixa a lista em Excel; a importação é o botão 'Importar XLSX', no topo da visão geral de Cadastros.",
        ],
      },
      {
        titulo: "Categoria, embalagem e fornecedor do insumo",
        itens: [
          "'Natureza/Rubrica' é a categoria curta do insumo e vem de uma lista fixa: Consumíveis, Reagente molecular, Reagente de uso geral, Plástico, EPI, Produto de limpeza e Exclusivos. É por ela que o insumo é filtrado no cadastro, no estoque e no pedido de compra. Não há mais 'Categoria de compra'.",
          "'Tipo de embalagem' diz como a embalagem fechada é chamada (pacote, caixa, kit, frasco, unidade…). Aparece no pedido ('Disponível: 6 pacote(s) de 200 Un'), no estoque, na chegada e na coluna 'Unid.' do termo de referência. Sem escolher, o Kontrol escreve só 'embalagem'.",
          "'Fornecedor' é um campo só: escolha na lista de fornecedores cadastrados; se ainda não estiver no Kontrol, escreva a empresa e o contato na linha logo abaixo.",
        ],
      },
      {
        titulo: "Insumo e termo de referência com inteligência artificial",
        itens: [
          "Aparece para quem pode editar insumos e usar a inteligência artificial, com a função ligada em Governança → Configurações.",
          "Em 'Novo insumo', escolha uma foto do rótulo (no celular, dá para tirar na hora) ou a ficha em PDF, ou descreva o insumo, e clique em 'Ler e preencher'. O Kontrol preenche nome, marca, código, categoria e embalagem, e mostra os insumos parecidos que já existem, para não cadastrar duas vezes.",
          "'Redigir textos' escreve um rascunho da descrição, da justificativa, das especificações e do critério de aceitabilidade do termo de referência. Diga para que o insumo serve no laboratório: o texto fica melhor. O que faltar aparece em 'Confirmar'.",
          "O que você já escreveu não é trocado, e nada é salvo sozinho: confira, corrija e use 'Salvar'. Preço, estoque e fornecedor continuam à mão.",
          "Para o provedor vão a foto, a ficha ou a descrição e, nos textos do termo, os dados do produto e para que ele serve. A comparação com o cadastro é feita no próprio Kontrol.",
        ],
      },
      {
        titulo: "Insumos que parecem repetidos",
        itens: [
          "Em Cadastros → Qualidade dos cadastros, o quadro 'Insumos que parecem repetidos' lista os pares com o mesmo código do fabricante ou o mesmo nome. Eles contam nas pendências.",
          "'Procurar parecidos' usa a inteligência artificial para achar o que só parece igual para quem lê: português e inglês, sigla, marca escrita de outro jeito. Aparece para quem edita insumos.",
          "Se for o mesmo produto, escolha um cadastro para ficar e, na ficha do outro, desmarque 'Ativo'. O histórico dos dois continua guardado.",
          "Se não for, use o sinal de diferente: o par sai da lista para todos. Em 'pares conferidos como diferentes', a seta traz de volta.",
          "Nada é juntado nem apagado sozinho. Para o provedor vão nome, marca, código e embalagem, sem preço nem saldo.",
        ],
      },
      {
        titulo: "Número do patrimônio do equipamento",
        itens: [
          "Ao criar ou editar um equipamento, 'Número do patrimônio' abre um campo para cada unidade, seguindo a Quantidade: com quantidade 3, são três números no mesmo cadastro.",
          "Cada número vira uma unidade em Estoque → Equipamentos → Unidades, onde ficam manutenção, calibração e reserva. A coluna 'Patrimônio' da lista mostra os números.",
          "Apagar o número deixa a unidade sem patrimônio, sem apagar a unidade. O mesmo número não pode estar em duas unidades.",
        ],
      },
      {
        titulo: "Laboratório dono, almoxarifados e controlados",
        itens: [
          "O estoque é um só. Na ficha do insumo, 'Laboratório dono' diz de qual laboratório ele é, e 'Local' diz onde está guardado (laboratório, Almoxarifado geral ou Almoxarifado do LGA).",
          "Marque 'Produto controlado (só pela FUNPAR)' nos insumos que exigem licença, como clorofórmio e acetona. O pedido com esse insumo só segue pela FUNPAR.",
          "Os locais ficam em Cadastros > Locais, com o tipo Laboratório ou Almoxarifado.",
        ],
      },
      {
        titulo: "Previsão de equipamentos",
        itens: [
          "Em Estoque → Equipamentos → Previsão de compra, liste o que o laboratório pretende comprar, com prioridade (1 alta, 2 média, 3 baixa), quantidade, valor estimado, justificativa e 'Patrimônio de' (de quem o equipamento será).",
          "Quem tem a permissão 'Aprovar pedidos' cadastra e edita; todos veem.",
          "Ao ligar a previsão a um pedido, ela passa a 'Pedido'. Pedido concluído vira 'Comprado'; pedido cancelado volta a 'Previsto'.",
        ],
      },
      {
        titulo: "Técnicos e salário",
        itens: [
          "Salário e custo-hora de cada técnico só aparecem para quem tem a permissão 'Ver salário dos técnicos'.",
          "Padrão: somente administrador. Para mudar: Governança → Privilégios (por papel) ou Usuários → Editar (por pessoa).",
          "Sem a permissão, o valor aparece mascarado; nome, horas e dedicação continuam visíveis.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Evite duplicar fornecedores, insumos ou clientes — isso polui relatórios.",
          "Mantenha as políticas de reposição dos insumos atualizadas para a sugestão de compra funcionar.",
          "Confira Qualidade dos cadastros, no cartão do topo de Cadastros: ele mostra quantas pendências existem e a tela lista o que falta e pode distorcer custo ou compra.",
        ],
      },
    ],
    termos: ["cadastro", "projeto", "cliente", "fornecedor", "equipamento", "técnico", "local", "overhead", "salário", "remuneração", "lote", "planilha", "excel", "importar", "almoxarifado", "laboratório dono", "controlado", "previsão de equipamentos", "patrimônio", "número do patrimônio", "categoria", "categoria curta", "natureza", "rubrica", "tipo de embalagem", "embalagem", "pacote", "frasco", "kit", "foto", "rótulo", "inteligência artificial", "termo de referência"],
  },

  // ───────────────────────────── Governança ────────────────────────────
  {
    id: "auditoria",
    titulo: "Auditoria",
    grupo: "Governança",
    href: "/auditoria",
    resumo: "Trilha de alterações e eventos do sistema (Supervisor e Administrador).",
    intro:
      "A Auditoria é a trilha completa de quem alterou o quê e quando, em toda a base. Ela existe para garantir rastreabilidade e conformidade: qualquer criação, edição ou exclusão relevante fica registrada com o usuário responsável. É a primeira parada quando algo muda e ninguém sabe explicar por quê.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Mostrar o histórico de alterações e eventos do sistema.",
          "Associar cada mudança ao usuário que a executou.",
          "Apoiar investigações e exigências de conformidade.",
        ],
      },
      {
        titulo: "Como usar",
        itens: [
          "Filtre pelo tipo de cadastro (os botões) e pelo período (De e Até, em dias de Brasília); a busca da tabela acha o usuário ou o registro.",
          "A tela traz 200 registros por vez, do mais recente para o mais antigo; 'Ver registros mais antigos' segue adiante dentro do mesmo filtro.",
          "Use a trilha para reconstruir a sequência de mudanças de um registro.",
          "Para orçamentos, Governança → Regras do orçamento mostra quem pode fazer cada ação sensível e quem alterou cada campo.",
        ],
      },
    ],
    termos: ["log", "trilha", "histórico", "evento", "alteração"],
  },
  {
    id: "backups",
    titulo: "Backups",
    grupo: "Governança",
    href: "/governanca/backups",
    resumo: "Cópias do app local e do banco em nuvem (admin).",
    intro:
      "O módulo de Backups concentra as cópias de segurança da aplicação e do banco. É a sua rede de proteção contra perdas: mantenha uma rotina de backup e, principalmente, gere uma cópia antes de qualquer mudança grande ou migração.",
    secoes: [
      {
        titulo: "Para que serve",
        itens: [
          "Acompanhar e gerar backups do banco e da aplicação.",
          "Reduzir o risco de perda de dados em falhas ou mudanças.",
        ],
      },
      {
        titulo: "Boas práticas",
        itens: [
          "Faça backup antes de migrações, atualizações ou operações em massa.",
          "Verifique periodicamente se as cópias estão sendo geradas como esperado.",
        ],
      },
      {
        titulo: "Restaurar e testar a cópia",
        itens: [
          "Uma cópia só vale se restaurar. Teste de vez em quando num banco descartável, nunca em cima da produção.",
          "Ao restaurar, as tabelas do Kontrol, as regras de acesso e o histórico voltam. Agendamentos automáticos do banco e segredos guardados no cofre do Supabase precisam ser recriados à parte.",
          "Confira depois da restauração: número de insumos, lotes, movimentações e registros da Auditoria.",
        ],
      },
    ],
    termos: ["backup", "cópia", "restauração", "restaurar", "segurança", "recuperar"],
  },
  {
    id: "usuarios",
    titulo: "Usuários",
    grupo: "Governança",
    href: "/usuarios",
    resumo: "Quem acessa o Kontrol, em que função, com assinatura e senha provisória.",
    intro:
      "Aqui você gerencia quem acessa o sistema, a função de cada pessoa, assinaturas e senhas. O que cada função pode fazer fica em Governança → Privilégios; aqui você só ajusta uma pessoa específica.",
    secoes: [
      {
        titulo: "Funções",
        itens: [
          "Solicitante: operação do dia a dia (análises, retiradas, baixas, pedidos e recebimentos). Antes se chamava Laboratório e, antes disso, Técnico.",
          "Administrativo: organização, planejamento geral, compras e financeiro (aprovação financeira com a fonte de pagamento, fechamento da compra, pagamento, custos, orçamentos e fundos). Não é o Administrador do sistema: não mexe em usuários, privilégios nem backups. Sem responsável indicado em Responsáveis por etapa, quem tem esta função recebe a aprovação financeira, o fechamento da compra e o pagamento dos pedidos. É também quem define a urgência do pedido (permissão 'Definir urgência do pedido').",
          "Coordenador de projeto: dá a última aprovação dos pedidos dos projetos que coordena e faz orçamentos.",
          "Coordenador de campo / laboratório: coordena a operação do campo ou de um laboratório (pedidos internos, planejamento, lotes, análises e insumos), sem emitir orçamentos nem aprovar compras. Quem está indicado em Cadastros > Laboratórios e áreas aprova primeiro os pedidos daquela área.",
          "Supervisor: acima dos coordenadores; tudo do Coordenador de projeto mais parâmetros econômicos, fundos, modelos e Auditoria, sem precisar estar ligado aos projetos.",
          "Compra, Cadastro e Gestor deixaram de existir em 15/12/2026: quem estava em Compra ou Cadastro passou a Administrativo e quem era Gestor passou a Supervisor, cada um com as mesmas permissões que tinha.",
          "Administrador: controle total, incluindo usuários, privilégios e backups.",
        ],
      },
      {
        titulo: "Quem atua em cada projeto",
        itens: [
          "O Coordenador de projeto só altera um projeto e só aprova os pedidos dele se estiver ligado ao projeto ou for o coordenador cadastrado.",
          "Na página do projeto, em 'Quem atua neste projeto', o Administrador liga ou desliga cada pessoa.",
          "Em Cadastros > Laboratórios e áreas, o Administrador indica a coordenação de cada laboratório e o substituto.",
          "Quem cria um projeto já fica ligado a ele. Ver os projetos continua igual para todos.",
        ],
      },
      {
        titulo: "Como usar",
        itens: [
          "Clique em 'Novo usuário', no topo da lista, e escolha a função; a pessoa entra com senha provisória e troca no primeiro acesso.",
          "Para trocar a função de alguém (ex.: de Solicitante para Administrativo), escolha a nova na coluna Função e confirme. A pessoa passa ao padrão da nova função.",
          "A lixeira de cada linha remove quem não faz mais parte da equipe: o login é bloqueado e a pessoa sai da lista, mas pedidos, movimentações, aprovações e auditoria continuam com o nome dela. 'Mostrar removidos' e Reativar desfazem. Pré-aprovado que nunca entrou tem a pré-aprovação retirada.",
          "Use os três pontinhos para ajustar permissões só daquela pessoa, enviar a assinatura, alterar a senha ou suspender. 'Apagar de vez' é só para conta criada por engano.",
          "Para mudar o que uma função inteira pode fazer, use Governança → Privilégios.",
          "Toda segunda-feira, coordenadores, Supervisor e Administrador recebem em Notificações (e por e-mail, quando configurado) o resumo da semana: insumos abaixo do mínimo ou vencidos, pedidos aguardando aprovação, manutenções de equipamento a vencer sem encaminhamento e propostas sem resposta do cliente que vencem em até 7 dias.",
        ],
      },
    ],
    termos: ["usuário", "função", "categoria", "papel", "perfil", "acesso", "assinatura", "senha", "administrativo", "remover", "excluir", "lixeira", "trocar função"],
  },
  {
    id: "notificacoes",
    titulo: "Avisos e e-mails",
    grupo: "Governança",
    href: "/notificacoes",
    resumo: "O que chega no sino de Notificações e por e-mail, e para quem.",
    intro:
      "O Kontrol avisa quando algo pede atenção: etapa esperando sua decisão, insumo abaixo do mínimo, lote vencendo, falta para um planejamento, incidente e outros avisos do sistema. Cada aviso vai para uma pessoa, para quem tem um privilégio ou para uma função e as acima dela.",
    secoes: [
      {
        titulo: "Onde ver",
        itens: [
          "O sino, no topo de qualquer tela, mostra o que está aguardando você e os avisos sem ler; o número soma os dois. A tela Notificações lista todos os avisos, com link para o registro de origem.",
          "Aprovações pendentes aparecem primeiro; depois faltas, reposições e vencimentos.",
          "Marque como lido quando tratar o aviso. Ele continua no histórico.",
        ],
      },
      {
        titulo: "Pedido: quem é avisado em cada passagem",
        itens: [
          "Enviado para aprovação: a coordenação do laboratório ou do campo (ou o substituto cadastrado).",
          "Aprovado pelo laboratório ou campo: o financeiro, isto é, o responsável do administrativo, para escolher a fonte de pagamento.",
          "Aprovado pelo financeiro: o coordenador do projeto (sem projeto, a Supervisão), para a última das três aprovações.",
          "Aprovado pelo coordenador do projeto: quem pediu, para fazer a cotação com os 3 orçamentos.",
          "Cotação enviada: o financeiro, para conferir e liberar a compra. Se ele devolver a cotação, quem pediu é avisado para corrigir.",
          "Aprovado para compra: o responsável do administrativo, para fazer a compra e registrar no pedido ('Registrar compra feita').",
          "Entrega registrada: o responsável do pagamento, para pagar e anexar a nota fiscal.",
          "Quem pediu é avisado quando o pedido volta para corrigir, é aprovado para compra, está a caminho, é concluído, cancelado ou reprovado.",
          "Os responsáveis do administrativo e do pagamento (e os substitutos) são escolhidos pelo Administrador em Cadastros > Pessoas e áreas > Responsáveis por etapa. Sem ninguém indicado, os avisos vão para quem tem a função Administrativo; sem ninguém nela, para o Administrador.",
          "Pedidos da ordem antiga avisam primeiro o coordenador do projeto e, depois, o administrativo em cada passo (formalizar, autorizar, orçamentos, escolha e aprovação final).",
          "'Aguardando você', no Início e no sino, mostra só o que cabe a você decidir.",
        ],
      },
      {
        titulo: "E-mails",
        itens: [
          "Os avisos também saem por e-mail para as mesmas pessoas, com link direto para a tela certa. Nas passagens do pedido o e-mail sai logo depois da ação; os demais saem no envio diário.",
          "Cada aviso é enviado uma vez só, mesmo que o envio seja repetido.",
          "Toda segunda-feira, coordenadores, Supervisor e Administrador recebem um resumo da semana: insumos abaixo do mínimo ou vencendo, pedidos aguardando aprovação, equipamentos com calibração ou manutenção vencida e propostas sem resposta do cliente que vencem em até 7 dias.",
        ],
      },
    ],
    termos: ["notificação", "aviso", "sino", "e-mail", "email", "resumo semanal", "alerta", "lembrete", "responsável do pagamento", "administrativo"],
  },
  {
    id: "incidentes",
    titulo: "Incidentes",
    grupo: "Governança",
    href: "/governanca/incidentes",
    resumo: "Registrar o que atrapalhou o trabalho, avisar quem foi afetado e dizer o que fazer.",
    intro:
      "Um incidente é algo que atrapalha o uso do app ou do laboratório: sistema fora do ar, dado errado, equipamento parado, falta de energia. Todos veem os incidentes; coordenadores, Supervisor e Administrador registram e acompanham.",
    secoes: [
      {
        titulo: "Como registrar",
        itens: [
          "Em Governança → Incidentes, preencha o que aconteceu, quem ou o que foi afetado e o que as pessoas devem fazer enquanto isso.",
          "Escolha quem recebe o aviso: todas as pessoas, ou só uma função e as acima dela. O aviso chega no sino de Notificações.",
          "Se a causa ainda não foi confirmada, deixe o campo em branco: a tela mostra 'Causa ainda desconhecida'. Não escreva palpite como causa.",
        ],
      },
      {
        titulo: "Acompanhamento",
        itens: [
          "Cada incidente tem a lista de passos: aberto, em andamento, resolvido (e reaberto, se voltar).",
          "Cada passo avisa as mesmas pessoas e pode trazer a causa confirmada ou uma nova orientação.",
          "Enquanto houver incidente em aberto, uma faixa vermelha no topo de todas as telas mostra o mais recente e o que fazer.",
          "Tudo fica na Auditoria; nada é apagado.",
        ],
      },
    ],
    termos: ["incidente", "problema", "falha", "pane", "fora do ar", "aviso", "ocorrência"],
  },
  {
    id: "privilegios",
    titulo: "Privilégios",
    grupo: "Governança",
    href: "/governanca/privilegios",
    resumo: "O que cada uma das seis funções pode ver e fazer, módulo por módulo.",
    intro:
      "Uma tabela com uma caixinha por função e privilégio, separada por módulo (Projetos, Compras, Estoque, Análises e custeio, Orçamentos, Cadastros e Governança) em faixas alternadas. Caixinha marcada é pode; vazia é não pode.",
    secoes: [
      {
        titulo: "Como usar",
        itens: [
          "Marque ou desmarque as caixinhas e clique em Salvar alterações. Vale para todos da função.",
          "O administrador sempre tem tudo; a coluna dele não muda.",
          "Ajuste individual (Usuários → Editar) vale acima do padrão da função.",
        ],
      },
      {
        titulo: "Privilégios que merecem atenção",
        itens: [
          "'Ver salário dos técnicos': mostra salário e custo-hora dos técnicos. Padrão: somente administrador.",
          "'Editar análises': criar, duplicar, inativar e alterar análises. Padrão: coordenador ou acima.",
          "'Acessar Compras' e 'Acessar Recebimento': além da tela, liberam ver preços, fornecedores e valores pagos das compras. Sem nenhuma caixinha de compras (padrão da função Cadastro), a pessoa não vê compras nem pela tela nem pelo sistema.",
          "'Editar insumos' e 'Corrigir estoque' também permitem excluir insumos e lotes. Deixe marcadas só para quem pode apagar.",
          "Compras: cada etapa do pedido segue uma caixinha. A primeira aprovação é da coordenação do laboratório ou do campo, a segunda do financeiro e a última de quem coordena o projeto. Quem pediu não dá a aprovação final do próprio pedido, a não ser que coordene o projeto.",
          "“Conduzir a compra inteira” deixa a pessoa fazer todas as etapas sem parar. Ela aprova no lugar do laboratório ou campo, do financeiro e do coordenador do projeto, faz a cotação na ausência de quem pediu, aprova o próprio pedido e segue para compras antes do ciclo do dia 10 abrir. Tudo fica registrado com o nome dela. A função Compra nasce com essa caixinha e o Administrador também a tem. Para tirar, desmarque em Privilégios (pela função) ou em Usuários (por pessoa).",
          "Para testar compras sozinha, a pessoa cria um projeto de teste, se põe como coordenadora e faz o caminho inteiro. Lembre que a chegada cria lote de verdade no estoque; um pedido de teste sem chegada pode ser apagado depois.",
          "'Corrigir estoque' é a caixinha que o banco pede para estornar uma chegada; sem ela, o que chegou aparece sem o botão Estornar.",
        ],
      },
    ],
    termos: ["privilégio", "permissão", "função", "categoria", "papel", "matriz", "caixinha", "remuneração", "salário"],
  },
  {
    id: "configuracoes",
    titulo: "Configurações",
    grupo: "Governança",
    href: "/governanca/configuracoes",
    resumo: "Inteligência artificial: motor, chave de API, uso e gasto (admin).",
    intro:
      "Aqui o administrador liga a inteligência artificial, escolhe o motor (DeepSeek, Anthropic ou OpenAI), guarda a chave de API de cada um e acompanha quantas consultas foram feitas e quanto custaram. A IA só preenche formulários e escreve o resumo do projeto: quem confere e salva é a pessoa.",
    secoes: [
      {
        titulo: "Como usar",
        itens: [
          "Crie a chave no site do provedor. No DeepSeek, ponha saldo antes: sem saldo, as consultas são recusadas.",
          "Na linha do motor, clique na chave, cole e guarde. Depois clique em Testar (a tomada).",
          "Marque Ligada, escolha o motor e clique em Salvar.",
          "Em Privilégios, marque “Usar inteligência artificial” nas funções que podem usar. Até lá, só o Administrador usa.",
          "Para ver se a leitura de orçamento acerta, clique em 'Testar com um orçamento' e escolha o PDF de um fornecedor. A tela mostra tudo o que a IA leu e nada é gravado, só o uso.",
        ],
      },
      {
        titulo: "Onde a inteligência artificial aparece",
        itens: [
          "O símbolo colorido de brilho marca todo botão, título e resultado que passa pela inteligência artificial.",
          "Ler orçamento do fornecedor: no pedido, em 'Cotação: 3 orçamentos', botão 'Ler e preencher'.",
          "Comparar os orçamentos item por item: no mesmo quadro, com dois ou mais orçamentos com documento, botão 'Comparar'.",
          "Conferir a nota fiscal com o pedido: na etapa Pagamento e em 'Documentos' do pedido, depois de anexar a nota, botão 'Conferir com o pedido'.",
          "Ler o rótulo na chegada do material: em 'Registrar chegada' (Recebimento, pedido, compra e Saldo e lotes), botão 'Ler rótulo'.",
          "Cadastrar insumo por foto ou descrição: em Cadastros → Insumos, 'Novo insumo', e em 'Cadastrar insumo', no item novo do pedido.",
          "Procurar insumos repetidos no cadastro: em Cadastros → Qualidade dos cadastros, botão 'Procurar parecidos'.",
          "Redigir textos do termo de referência: na ficha do insumo, botão 'Redigir textos'.",
          "Pedir em texto livre: em 'Novo pedido', botão 'Montar itens'.",
          "Resumir o projeto: no alto da página do projeto, botão 'Resumir o projeto'.",
          "Responder perguntas: na busca do topo (lupa ou Ctrl+K), escreva a pergunta e termine com '?'.",
          "Rascunhar a descrição da proposta: na prévia do documento, em Editar a descrição. Só os nomes das análises e o número de amostras são enviados. Começa desligada; ligue na tabela de funções.",
          "Resumir o que pedir primeiro: em Estoque → Situação.",
          "Cada botão só aparece com a função ligada, a chave guardada e o privilégio 'Usar inteligência artificial'.",
        ],
      },
      {
        titulo: "Trocar de motor",
        itens: [
          "Cada motor guarda a sua chave. Para trocar, escolha outro em Motor e salve.",
          "Cada função pode ter um motor só dela, na tabela de funções.",
        ],
      },
      {
        titulo: "Uso e gasto",
        itens: [
          "O quadro mostra as consultas e o gasto estimado do mês, por função, por motor e por pessoa. No DeepSeek, mostra também o saldo da conta.",
          "O gasto é uma estimativa; vale a fatura do provedor. Ainda não há limite de gasto no Kontrol.",
        ],
      },
      {
        titulo: "Atenção",
        itens: [
          "A chave fica num cofre criptografado. Depois de guardada, ninguém mais a vê: a tela mostra só os 4 últimos caracteres. Nunca mande a chave por conversa ou e-mail.",
          "O que a função envia sai do Kontrol para o provedor escolhido. O DeepSeek guarda os dados em servidores na China.",
          "Se a IA falhar ou estiver desligada, todas as telas continuam funcionando à mão.",
        ],
      },
    ],
    termos: ["configuração", "inteligência artificial", "ia", "deepseek", "anthropic", "claude", "openai", "chave", "api", "motor", "gasto", "saldo"],
  },

];

// Na ordem do menu lateral (29/11/2026): Início, Projetos, Cadastros,
// Estoque, Compras, Análises e custeio, Orçamentos e Governança.
export const AJUDA_GRUPOS = [
  "Início",
  "Projetos",
  "Cadastros",
  "Estoque",
  "Compras",
  "Análises e custeio",
  "Orçamentos",
  "Governança",
] as const;
