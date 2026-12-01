/**
 * Quadro de aprovações (pedido de Antonio e da Rafaela, 27/11/2026): um pedido
 * por linha e as três aprovações lado a lado, na ordem que a equipe pediu:
 * coordenação do laboratório, coordenação financeira e coordenação do projeto.
 * Cores que Antonio definiu (27/11, 15:05): verde aprovado; amarelo devolvido
 * ao solicitante para corrigir (o pedido continua); vermelho reprovado (o
 * pedido acaba). A vez de cada coordenação fica com o contorno azul e o que
 * ainda não chegou lá, cinza.
 *
 * Aqui só se lê o que o fluxo já grava (pedidos_internos_aprovacoes e o
 * status). A ordem real das etapas continua a do banco; o quadro mostra cada
 * coluna como está agora.
 *
 * 0190 (ordem da Rafaela, 01/12/2026): depois das três aprovações, quem pediu
 * faz a cotação e o financeiro confere e libera a compra. A quarta coluna,
 * "Cotação", mostra essa parte.
 */
import { aguardaLaboratorio } from "./aprovadores";

export type ChaveAprovacao = "laboratorio" | "financeiro" | "projeto" | "cotacao";
export type SituacaoAprovacao = "aprovado" | "devolvido" | "reprovado" | "aguardando" | "futura" | "nao_se_aplica";

export type RegistroAprovacao = {
  etapa: string;
  decisao: string;
  responsavel?: string | null;
  comentario?: string | null;
  status_origem?: string | null;
  criado_em: string;
};

export type PedidoDoQuadro = {
  status: string;
  /** 0188: 2 = ordem nova (laboratório ou campo → financeiro → projeto) */
  fluxo?: number | null;
  aprovacao_financeiro_em?: string | null;
  aprovacao_financeiro_por?: string | null;
  natureza?: string | null;
  aprovacao_area_em?: string | null;
  aprovacao_area_por?: string | null;
  /** 0190: quem conferiu a cotação pelo financeiro e liberou a compra */
  cotacao_conferida_em?: string | null;
  cotacao_conferida_por?: string | null;
};

export type ColunaAprovacao = {
  chave: ChaveAprovacao;
  situacao: SituacaoAprovacao;
  /** texto da situação, sempre escrito: a cor nunca é o único sinal */
  rotulo: string;
  /** quem decidiu (e-mail ou nome, como o banco gravou) */
  quem: string | null;
  quando: string | null;
  /** motivo da devolução ou da reprovação, ou a observação da aprovação */
  motivo: string | null;
};

export const COLUNAS_QUADRO: ReadonlyArray<{ chave: ChaveAprovacao; titulo: string; tituloCurto: string }> = [
  { chave: "laboratorio", titulo: "Coordenação do laboratório ou campo", tituloCurto: "Laboratório ou campo" },
  { chave: "financeiro", titulo: "Coordenação financeira", tituloCurto: "Financeiro" },
  { chave: "projeto", titulo: "Coordenação do projeto", tituloCurto: "Projeto" },
  { chave: "cotacao", titulo: "Cotação e conferência do financeiro", tituloCurto: "Cotação" },
];

/** Nome de cada etapa como o banco grava em pedidos_internos_aprovacoes.etapa. */
const ETAPAS_DA_COLUNA: Record<ChaveAprovacao, readonly string[]> = {
  // a segunda de cada lista é o nome da ordem nova (0188, kontrol_private.etapa_fluxo2)
  laboratorio: ["Aprovação da coordenação do laboratório", "Aprovação do laboratório ou campo"],
  // a aprovação é a "Liberação para cotação"; a devolução fica na análise
  financeiro: ["Liberação para cotação", "Análise de fonte de recurso, rubrica e conformidade", "Aprovação financeira"],
  projeto: ["Validação das especificações técnicas", "Aprovação do coordenador do projeto"],
  // 0190: a cotação de quem pediu e a conferência do financeiro
  cotacao: ["Cotação do solicitante", "Conferência da cotação pelo financeiro"],
};

/** 0190: status em que a cotação já foi conferida (ou, na ordem antiga, a compra aprovada). */
const DEPOIS_DA_COTACAO = new Set([
  "aprovado_para_compra",
  "compra_fechada",
  "encaminhado_instituicao",
  "aguardando_pagamento_nf",
  "compra_concluida",
]);
/** Ordem antiga: a cotação era de Compras, depois da autorização administrativa. */
const COTACAO_ORDEM_ANTIGA = new Set(["aprovado_compra", "orcamentos", "orcamentos_recebidos", "aguardando_aprovacao_final"]);

/** 0188: ordem nova, uma coluna por status de espera (as três aprovações). */
type ChaveDasTres = Exclude<ChaveAprovacao, "cotacao">;
const VEZ_FLUXO_NOVO: Record<ChaveDasTres, string> = {
  laboratorio: "aguardando_area",
  financeiro: "aguardando_financeiro",
  projeto: "aguardando_projeto",
};
const ORDEM_FLUXO_NOVO: readonly ChaveDasTres[] = ["laboratorio", "financeiro", "projeto"];

const DECISOES = new Set(["aprovado", "devolvido", "reprovado"]);
/** Status de onde sai um envio ou reenvio: uma devolução anterior a ele já foi respondida. */
const ORIGENS_DE_ENVIO = new Set(["rascunho", "ajuste_solicitante", "ajuste_compras"]);

const DEPOIS_DO_PROJETO = new Set([
  "validado",
  "formalizado",
  "analise_administrativa",
  "ajuste_compras",
  "aprovado_compra",
  "orcamentos",
  "orcamentos_recebidos",
  "aguardando_aprovacao_final",
  "aprovado_para_compra",
  "compra_fechada",
  "encaminhado_instituicao",
  "aguardando_pagamento_nf",
  "compra_concluida",
]);
const DEPOIS_DO_LABORATORIO = new Set([...DEPOIS_DO_PROJETO].filter((s) => s !== "validado"));
const DEPOIS_DO_FINANCEIRO = new Set([
  "aprovado_compra",
  "orcamentos",
  "orcamentos_recebidos",
  "aguardando_aprovacao_final",
  "aprovado_para_compra",
  "compra_fechada",
  "encaminhado_instituicao",
  "aguardando_pagamento_nf",
  "compra_concluida",
]);
/** Etapa Administrativo, antes da autorização (validado só quando não espera o laboratório). */
const VEZ_DO_FINANCEIRO = new Set(["validado", "formalizado", "analise_administrativa"]);

const ROTULO: Record<SituacaoAprovacao, string> = {
  aprovado: "Aprovado",
  devolvido: "Devolvido",
  reprovado: "Reprovado",
  aguardando: "Aguardando",
  futura: "Ainda não chegou",
  nao_se_aplica: "Não se aplica",
};

function coluna(chave: ChaveAprovacao, situacao: SituacaoAprovacao, extra: Partial<ColunaAprovacao> = {}): ColunaAprovacao {
  return { chave, situacao, rotulo: ROTULO[situacao], quem: null, quando: null, motivo: null, ...extra };
}

function maisRecente<T extends { criado_em: string }>(lista: T[]): T | null {
  return lista.reduce<T | null>((acc, r) => (!acc || r.criado_em > acc.criado_em ? r : acc), null);
}

/**
 * As três colunas de um pedido. Uma devolução vale enquanto o pedido não foi
 * reenviado depois dela; reenviado, a coluna volta a seguir o status.
 */
export function colunasAprovacao(
  pedido: PedidoDoQuadro,
  registros: readonly RegistroAprovacao[] | null | undefined,
): Record<ChaveAprovacao, ColunaAprovacao> {
  const lista = [...(registros ?? [])];
  const ultimoEnvio = maisRecente(lista.filter((r) => ORIGENS_DE_ENVIO.has(String(r.status_origem ?? ""))));
  const status = pedido.status;
  const cancelado = status === "cancelado";
  if (Number(pedido.fluxo ?? 1) === 2) return colunasFluxoNovo(pedido, lista, ultimoEnvio);

  function decisao(chave: ChaveAprovacao) {
    const ultima = maisRecente(
      lista.filter((r) => ETAPAS_DA_COLUNA[chave].includes(r.etapa) && DECISOES.has(r.decisao)),
    );
    if (!ultima) return null;
    // devolução já respondida por um reenvio não pinta mais a coluna
    if (ultima.decisao === "devolvido" && ultimoEnvio && ultimoEnvio.criado_em > ultima.criado_em) return null;
    return ultima;
  }

  function pelaDecisao(chave: ChaveAprovacao, r: RegistroAprovacao): ColunaAprovacao {
    const situacao: SituacaoAprovacao =
      r.decisao === "aprovado" ? "aprovado" : r.decisao === "reprovado" ? "reprovado" : "devolvido";
    return coluna(chave, situacao, {
      quem: r.responsavel ?? null,
      quando: r.criado_em,
      motivo: r.comentario?.trim() ? r.comentario.trim() : null,
    });
  }

  // Coordenação do laboratório: hoje só para material de consumo de laboratório (0169)
  const laboratorio = (() => {
    const r = decisao("laboratorio");
    if (aguardaLaboratorio(pedido)) return coluna("laboratorio", "aguardando");
    if (r) return pelaDecisao("laboratorio", r);
    if (pedido.aprovacao_area_em) {
      return coluna("laboratorio", "aprovado", { quem: pedido.aprovacao_area_por ?? null, quando: pedido.aprovacao_area_em });
    }
    if (pedido.natureza !== "material_consumo_lab" || cancelado || DEPOIS_DO_LABORATORIO.has(status)) {
      return coluna("laboratorio", "nao_se_aplica");
    }
    return coluna("laboratorio", "futura");
  })();

  const projeto = (() => {
    if (status === "em_validacao") return coluna("projeto", "aguardando");
    const r = decisao("projeto");
    if (r) return pelaDecisao("projeto", r);
    if (DEPOIS_DO_PROJETO.has(status)) return coluna("projeto", "aprovado");
    return coluna("projeto", cancelado ? "nao_se_aplica" : "futura");
  })();

  const financeiro = (() => {
    if (VEZ_DO_FINANCEIRO.has(status) && !aguardaLaboratorio(pedido)) return coluna("financeiro", "aguardando");
    const r = decisao("financeiro");
    if (r) return pelaDecisao("financeiro", r);
    if (DEPOIS_DO_FINANCEIRO.has(status)) return coluna("financeiro", "aprovado");
    return coluna("financeiro", cancelado ? "nao_se_aplica" : "futura");
  })();

  // ordem antiga: a cotação era de Compras, depois da autorização administrativa
  const cotacao = COTACAO_ORDEM_ANTIGA.has(status)
    ? coluna("cotacao", "aguardando", { rotulo: "Com Compras" })
    : DEPOIS_DA_COTACAO.has(status)
      ? coluna("cotacao", "aprovado", { rotulo: "Feita" })
      : coluna("cotacao", cancelado ? "nao_se_aplica" : "futura");

  return { laboratorio, financeiro, projeto, cotacao };
}

/**
 * 0188: ordem nova. O status diz de quem é a vez; o que vem antes dela foi
 * aprovado (com quem e quando, se o registro existir) e o que vem depois
 * ainda não chegou, mesmo que um envio anterior tenha passado por lá.
 */
function colunasFluxoNovo(
  pedido: PedidoDoQuadro,
  lista: RegistroAprovacao[],
  ultimoEnvio: RegistroAprovacao | null,
): Record<ChaveAprovacao, ColunaAprovacao> {
  const status = pedido.status;

  function registro(chave: ChaveAprovacao, decisoes: readonly string[]) {
    return maisRecente(lista.filter((r) => ETAPAS_DA_COLUNA[chave].includes(r.etapa) && decisoes.includes(r.decisao)));
  }

  // 0190: na cotação e na conferência, as três aprovações já foram dadas; reprovado
  // na conferência (ou na cotação), também
  const reprovadoNaCotacao = status === "cancelado" && Boolean(registro("cotacao", ["reprovado"]));
  const naCotacao = status === "aguardando_cotacao" || status === "aguardando_conferencia" || reprovadoNaCotacao;
  const vez = naCotacao ? ORDEM_FLUXO_NOVO.length : ORDEM_FLUXO_NOVO.findIndex((c) => VEZ_FLUXO_NOVO[c] === status);
  const antesDoEnvio = status === "rascunho";
  const parado = status === "ajuste_solicitante" || status === "cancelado";
  const depoisDeTodas = vez < 0 && !antesDoEnvio && !parado;

  // devolvido ou reprovado: a coluna que parou o pedido (depois do último envio)
  const parouEm = parado
    ? ORDEM_FLUXO_NOVO.map((chave) => ({ chave, r: registro(chave, ["devolvido", "reprovado"]) }))
        .filter((x) => x.r && (!ultimoEnvio || x.r.criado_em > ultimoEnvio.criado_em))
        .sort((a, b) => (a.r!.criado_em > b.r!.criado_em ? -1 : 1))[0] ?? null
    : null;
  const indiceParada = parouEm ? ORDEM_FLUXO_NOVO.indexOf(parouEm.chave) : -1;

  function pelaDecisao(chave: ChaveAprovacao, r: RegistroAprovacao): ColunaAprovacao {
    const situacao: SituacaoAprovacao =
      r.decisao === "aprovado" ? "aprovado" : r.decisao === "reprovado" ? "reprovado" : "devolvido";
    return coluna(chave, situacao, {
      quem: r.responsavel ?? null,
      quando: r.criado_em,
      motivo: r.comentario?.trim() ? r.comentario.trim() : null,
    });
  }

  const marcas: Record<ChaveDasTres, { em?: string | null; por?: string | null }> = {
    laboratorio: { em: pedido.aprovacao_area_em, por: pedido.aprovacao_area_por },
    financeiro: { em: pedido.aprovacao_financeiro_em, por: pedido.aprovacao_financeiro_por },
    projeto: {},
  };

  const resultado = {} as Record<ChaveAprovacao, ColunaAprovacao>;
  ORDEM_FLUXO_NOVO.forEach((chave, indice) => {
    const aprovou = () => {
      const r = registro(chave, ["aprovado"]);
      return r
        ? pelaDecisao(chave, r)
        : coluna(chave, "aprovado", { quem: marcas[chave].por ?? null, quando: marcas[chave].em ?? null });
    };
    if (indice === vez) resultado[chave] = coluna(chave, "aguardando");
    else if ((vez >= 0 && indice < vez) || depoisDeTodas) resultado[chave] = aprovou();
    else if (parouEm && indice < indiceParada) resultado[chave] = aprovou();
    else if (parouEm && indice === indiceParada) resultado[chave] = pelaDecisao(chave, parouEm.r!);
    else resultado[chave] = coluna(chave, status === "cancelado" ? "nao_se_aplica" : "futura");
  });
  resultado.cotacao = colunaCotacaoFluxoNovo(pedido, lista, registro, pelaDecisao, depoisDeTodas);
  return resultado;
}

/**
 * 0190: a quarta coluna da ordem nova. Com quem pediu (cotação), com o
 * financeiro (conferência) ou conferida; devolvida pelo financeiro fica em
 * amarelo até quem pediu reenviar a cotação.
 */
function colunaCotacaoFluxoNovo(
  pedido: PedidoDoQuadro,
  lista: RegistroAprovacao[],
  registro: (chave: ChaveAprovacao, decisoes: readonly string[]) => RegistroAprovacao | null,
  pelaDecisao: (chave: ChaveAprovacao, r: RegistroAprovacao) => ColunaAprovacao,
  depoisDeTodas: boolean,
): ColunaAprovacao {
  const status = pedido.status;
  if (status === "aguardando_cotacao") {
    const devolvida = registro("cotacao", ["devolvido"]);
    const ultimoEnvio = maisRecente(lista.filter((r) => r.etapa === "Cotação do solicitante" && r.decisao === "registrado"));
    if (devolvida && (!ultimoEnvio || devolvida.criado_em > ultimoEnvio.criado_em)) {
      return { ...pelaDecisao("cotacao", devolvida), rotulo: "Devolvida" };
    }
    return coluna("cotacao", "aguardando", { rotulo: "Com quem pediu" });
  }
  if (status === "aguardando_conferencia") return coluna("cotacao", "aguardando", { rotulo: "Com o financeiro" });
  if (status === "cancelado") {
    const reprovada = registro("cotacao", ["reprovado"]);
    return reprovada ? pelaDecisao("cotacao", reprovada) : coluna("cotacao", "nao_se_aplica");
  }
  if (depoisDeTodas || DEPOIS_DA_COTACAO.has(status)) {
    const conferida = registro("cotacao", ["aprovado"]);
    return conferida
      ? { ...pelaDecisao("cotacao", conferida), rotulo: "Conferida" }
      : coluna("cotacao", "aprovado", {
          // pedido liberado na ordem da 0189 (sem a conferência do financeiro)
          rotulo: pedido.cotacao_conferida_em ? "Conferida" : "Feita",
          quem: pedido.cotacao_conferida_por ?? null,
          quando: pedido.cotacao_conferida_em ?? null,
        });
  }
  return coluna("cotacao", "futura", { rotulo: "Depois das três" });
}

/** Termo de referência do pedido (o mais recente com arquivo), para a coluna "Termo". */
export function termoDeReferencia<T extends { id: number; tipo: string }>(anexos: readonly T[] | null | undefined): T | null {
  const termos = (anexos ?? []).filter((a) => a.tipo === "termo_referencia");
  return termos.reduce<T | null>((acc, a) => (!acc || a.id > acc.id ? a : acc), null);
}

/** Itens numa linha curta: até três nomes e "+N". */
export function resumoItens(itens: ReadonlyArray<{ especificacao?: string | null }> | null | undefined, maximo = 3): string {
  const nomes = (itens ?? []).map((i) => (i.especificacao ?? "").trim()).filter(Boolean);
  if (!nomes.length) return "Sem itens";
  const mostrados = nomes.slice(0, maximo).join("; ");
  return nomes.length > maximo ? `${mostrados} +${nomes.length - maximo}` : mostrados;
}
