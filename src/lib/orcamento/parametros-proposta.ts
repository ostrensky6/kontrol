import type { RatesProposta } from "@/lib/orcamento/engine-economica";

/**
 * De onde vêm os percentuais da proposta (DEC-ORC-001, seção 9):
 * - com orçamento de projeto: os do projeto (comportamento de sempre);
 * - sem projeto: os gravados na própria proposta (migration 0118);
 * - nada gravado: os padrões de Parâmetros de custeio.
 *
 * Imposto e lucro não têm padrão (dono, 29/12/2026): são preenchidos em cada
 * orçamento. Enquanto ninguém escreve, ficam "em branco" e travam a emissão.
 */
export type OrigemParametros = "projeto" | "proposta" | "padrao";

/** Os dois percentuais que não têm padrão. */
export type PercentualDoOrcamento = "imposto" | "lucro";

type Percentuais = Required<{ [K in keyof RatesProposta]: number }>;

type ProjetoRates = {
  impostos_legacy?: number | string | null;
  impostos?: number | string | null;
  incubacao?: number | string | null;
  reserva?: number | string | null;
  investimentos?: number | string | null;
  lucro?: number | string | null;
  margem_lucro?: number | string | null;
};

type PropostaRates = {
  param_impostos?: number | string | null;
  param_incubacao?: number | string | null;
  param_reserva?: number | string | null;
  param_investimentos?: number | string | null;
  param_lucro?: number | string | null;
};

/** Taxa de incubação da UFPR sobre o valor dos serviços de cada nota fiscal. */
export const TAXA_INCUBACAO_PADRAO = 2;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Padrões globais (tabela parametros) no vocabulário da proposta; imposto e lucro ficam de fora. */
export function padroesDeParametrosGlobais(
  linhas: { chave: string; valor: number | string | null }[] | null | undefined,
): Required<{ [K in keyof RatesProposta]: number }> {
  const mapa = new Map((linhas ?? []).map((l) => [l.chave, num(l.valor)]));
  return {
    impostos_legacy: 0,
    // taxa de incubação UFPR (% por nota fiscal); padrão 2% (0119)
    incubacao: mapa.get("taxa_incubacao") ?? TAXA_INCUBACAO_PADRAO,
    reserva: mapa.get("fundo_reserva") ?? 0,
    investimentos: mapa.get("fundo_investimento") ?? 0,
    lucro: 0,
  };
}

export function propostaTemParametrosGravados(proposta: PropostaRates | null | undefined) {
  if (!proposta) return false;
  return [
    proposta.param_impostos,
    proposta.param_incubacao,
    proposta.param_reserva,
    proposta.param_investimentos,
    proposta.param_lucro,
  ].some((v) => v != null && v !== "");
}

/** Percentuais gravados num orçamento de projeto (colunas novas com as antigas como reserva). */
export function ratesDoOrcamentoProjeto(projeto: ProjetoRates): Required<{ [K in keyof RatesProposta]: number }> {
  return {
    impostos_legacy: num(projeto.impostos_legacy ?? projeto.impostos),
    incubacao: num(projeto.incubacao),
    reserva: num(projeto.reserva),
    investimentos: num(projeto.investimentos),
    lucro: num(projeto.lucro ?? projeto.margem_lucro),
  };
}

export function resolverParametrosProposta(args: {
  projeto: ProjetoRates | null | undefined;
  proposta: PropostaRates | null | undefined;
  padroes: Required<{ [K in keyof RatesProposta]: number }>;
}): { rates: Percentuais; origem: OrigemParametros; emBranco: PercentualDoOrcamento[] } {
  const { projeto, proposta, padroes } = args;
  const semRegistro = (v: unknown) => v == null || v === "";
  // as colunas do projeto valem 0 sem ninguém preencher: quem guarda que o zero
  // foi escrito é a proposta (gravarPercentuaisDaDemanda grava nas duas)
  const vazios = (rates: Percentuais): PercentualDoOrcamento[] => [
    ...(rates.impostos_legacy === 0 && semRegistro(proposta?.param_impostos) ? (["imposto"] as const) : []),
    ...(rates.lucro === 0 && semRegistro(proposta?.param_lucro) ? (["lucro"] as const) : []),
  ];
  if (projeto) {
    const rates = ratesDoOrcamentoProjeto(projeto);
    return { origem: "projeto", rates, emBranco: vazios(rates) };
  }
  if (propostaTemParametrosGravados(proposta)) {
    const rates = {
      impostos_legacy: num(proposta?.param_impostos),
      incubacao: num(proposta?.param_incubacao),
      reserva: num(proposta?.param_reserva),
      investimentos: num(proposta?.param_investimentos),
      lucro: num(proposta?.param_lucro),
    };
    return { origem: "proposta", rates, emBranco: vazios(rates) };
  }
  return { origem: "padrao", rates: { ...padroes }, emBranco: vazios(padroes) };
}

export function avisoPercentuaisEmBranco(emBranco: PercentualDoOrcamento[]): string | null {
  if (emBranco.length === 0) return null;
  return `Falta informar ${emBranco.map((p) => `o ${p}`).join(" e ")}`;
}

/** Texto de cada campo na tela: o que ninguém preencheu aparece vazio, e não como 0. */
export function textosDosPercentuais(rates: Percentuais, emBranco: PercentualDoOrcamento[]): Record<keyof Percentuais, string> {
  const texto = (v: number, vazio = false) => (vazio ? "" : String(v));
  return {
    impostos_legacy: texto(rates.impostos_legacy, emBranco.includes("imposto")),
    incubacao: texto(rates.incubacao),
    reserva: texto(rates.reserva),
    investimentos: texto(rates.investimentos),
    lucro: texto(rates.lucro, emBranco.includes("lucro")),
  };
}

/** Números para a prévia; campo vazio conta como 0. */
export function ratesDosTextos(textos: Record<keyof Percentuais, string>): Percentuais {
  const n = (t: string) => num(t.replace(",", "."));
  return {
    impostos_legacy: n(textos.impostos_legacy),
    incubacao: n(textos.incubacao),
    reserva: n(textos.reserva),
    investimentos: n(textos.investimentos),
    lucro: n(textos.lucro),
  };
}

/** Imposto ou lucro em 0% costuma ser esquecimento: a emissão pede confirmação de cada um. */
export function percentuaisZerados(rates: RatesProposta): PercentualDoOrcamento[] {
  const zerados: PercentualDoOrcamento[] = [];
  if (!(num(rates.impostos_legacy) > 0)) zerados.push("imposto");
  if (!(num(rates.lucro) > 0)) zerados.push("lucro");
  return zerados;
}

export function avisoPercentuaisZerados(rates: RatesProposta): string | null {
  const zerados = percentuaisZerados(rates);
  if (zerados.length === 0) return null;
  if (zerados.length === 2) return "Imposto e lucro estão em 0%.";
  return zerados[0] === "imposto" ? "Imposto está em 0%." : "Lucro está em 0%.";
}
