import {
  PENDENCIA_LABORATORIO_FORA_DO_TIPO,
  PENDENCIA_PROJETO_FORA_DO_TIPO,
  PENDENCIA_REVISAR_LABORATORIO,
  PENDENCIA_REVISAR_PROJETO,
} from "./orcamento-final";

type StatusModulo = "pendente" | "preenchido" | "revisado" | "nao_exigido";

export type PendenciaEmissao = { texto: string; href: string };

export type EntradaPendencias = {
  demandaId: number;
  dados: { completa: boolean; pendencias: string[] };
  laboratorio: StatusModulo;
  projeto: StatusModulo;
  /** pendências de `consolidarOrcamentoFinal` */
  consolidacao: string[];
  /** aviso de imposto ou lucro ainda não informado neste orçamento */
  percentuaisEmBranco: string | null;
  /** itens com custo zero sem justificativa */
  custosZero: number;
  custoIncompleto: string | null;
  hrefLaboratorio: string;
};

const maiuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase("pt-BR") + texto.slice(1);

/** O que falta para emitir, na ordem do fluxo, cada item com o lugar em que se resolve. */
export function pendenciasDeEmissao(e: EntradaPendencias): PendenciaEmissao[] {
  const etapa = (id: string) => `/orcamento/demandas/${e.demandaId}?etapa=${id}`;
  const lista: PendenciaEmissao[] = [];

  if (!e.dados.completa) lista.push(...e.dados.pendencias.map((p) => ({ texto: maiuscula(p), href: etapa("demanda") })));

  if (e.laboratorio === "pendente") lista.push({ texto: "Incluir as análises e as quantidades", href: etapa("laboratorio") });
  if (e.custoIncompleto) lista.push({ texto: e.custoIncompleto, href: e.hrefLaboratorio });
  if (e.laboratorio === "preenchido") lista.push({ texto: "Concluir a revisão do orçamento laboratorial", href: etapa("laboratorio") });

  if (e.projeto === "pendente") lista.push({ texto: "Incluir os custos do projeto", href: etapa("projeto") });
  if (e.projeto === "preenchido") lista.push({ texto: "Concluir a revisão dos custos do projeto", href: etapa("projeto") });

  // a revisão dos módulos já entrou acima, com o texto certo para cada situação
  for (const p of e.consolidacao) {
    if (p === PENDENCIA_REVISAR_LABORATORIO || p === PENDENCIA_REVISAR_PROJETO) continue;
    const foraDoTipo = p === PENDENCIA_LABORATORIO_FORA_DO_TIPO || p === PENDENCIA_PROJETO_FORA_DO_TIPO;
    lista.push({ texto: maiuscula(p), href: etapa(foraDoTipo ? "demanda" : "parametros") });
  }

  if (e.percentuaisEmBranco) lista.push({ texto: e.percentuaisEmBranco, href: etapa("parametros") });

  if (e.custosZero > 0) {
    lista.push({
      texto: `${e.custosZero} ${e.custosZero === 1 ? "item" : "itens"} com custo zero sem justificativa`,
      href: `${etapa("final")}#bloqueios-emissao`,
    });
  }
  return lista;
}
