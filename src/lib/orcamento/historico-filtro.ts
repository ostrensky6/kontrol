import { contemBusca, contemBuscaEm } from "@/lib/busca";
import { hojeIso } from "@/lib/formatters";
import { normalizarModalidadeOrcamento } from "@/lib/orcamento/orcamento-economico";
import { rotuloStatusVersaoFinal } from "@/lib/orcamento/rotulos-status";

/** Dados do orçamento que aparecem na lista: os congelados na emissão ou, na falta, os atuais. */
export type DadosDaVersao = {
  titulo?: string | null;
  cliente_nome?: string | null;
  responsavel_interno?: string | null;
  modalidade?: string | null;
};

export type VersaoFiltravel = {
  numero: string;
  status: string;
  criado_em: string;
  criado_por: string | null;
  valido_ate: string | null;
  total_final: number;
};

export type FiltrosHistorico = {
  texto?: string;
  status?: string;
  cliente?: string;
  responsavel?: string;
  modalidade?: string;
  emitido_de?: string;
  emitido_ate?: string;
  validade_de?: string;
  validade_ate?: string;
  valor_min?: string;
  valor_max?: string;
};

/** Situação do filtro que junta o que espera a resposta do cliente. */
export const STATUS_AGUARDANDO = "aguardando";
/** Proposta viva: emitida, enviada ou reenviada (a vencida já chega aqui como "vencido"). */
export const STATUS_COM_O_CLIENTE: readonly string[] = ["emitido", "enviado", "alterado_reenviado"];

/** Opções do filtro de situação do Histórico, com as mesmas palavras da tabela. */
export const OPCOES_STATUS_HISTORICO: ReadonlyArray<readonly [string, string]> = [
  ["", "Todas as situações"],
  [STATUS_AGUARDANDO, "Aguardando o cliente"],
  ...["emitido", "enviado", "alterado_reenviado", "aprovado", "rejeitado", "recusado", "vencido", "substituido", "cancelado", "convertido_projeto"].map(
    (status) => [status, rotuloStatusVersaoFinal(status)] as const,
  ),
];

export function dadosDaVersao(congelados?: DadosDaVersao | null, atuais?: DadosDaVersao | null): DadosDaVersao {
  return {
    titulo: congelados?.titulo ?? atuais?.titulo,
    cliente_nome: congelados?.cliente_nome ?? atuais?.cliente_nome,
    responsavel_interno: congelados?.responsavel_interno ?? atuais?.responsavel_interno,
    modalidade: congelados?.modalidade ?? atuais?.modalidade,
  };
}

/** Mesma regra na tela e na planilha: o que se filtra é o que se exporta. */
export function versaoAtendeFiltros(versao: VersaoFiltravel, dados: DadosDaVersao, filtros: FiltrosHistorico): boolean {
  // o dia da emissão é o de São Paulo: às 22h, a data em UTC já é a de amanhã
  const emitida = hojeIso(new Date(versao.criado_em));
  const total = Number(versao.total_final ?? 0);
  const semLimite = (valor?: string) => valor === undefined || valor === "";
  const validadeFora =
    versao.valido_ate !== null &&
    ((!semLimite(filtros.validade_de) && versao.valido_ate < filtros.validade_de!) ||
      (!semLimite(filtros.validade_ate) && versao.valido_ate > filtros.validade_ate!));
  return (
    contemBuscaEm(
      [
        versao.numero,
        dados.titulo,
        dados.cliente_nome,
        dados.responsavel_interno,
        dados.modalidade,
        versao.status,
        rotuloStatusVersaoFinal(versao.status),
      ],
      filtros.texto,
    ) &&
    (semLimite(filtros.status) ||
      (filtros.status === STATUS_AGUARDANDO ? STATUS_COM_O_CLIENTE.includes(versao.status) : versao.status === filtros.status)) &&
    contemBusca(dados.cliente_nome, filtros.cliente) &&
    contemBusca(dados.responsavel_interno ?? versao.criado_por, filtros.responsavel) &&
    (semLimite(filtros.modalidade) || normalizarModalidadeOrcamento(dados.modalidade) === filtros.modalidade) &&
    (semLimite(filtros.emitido_de) || emitida >= filtros.emitido_de!) &&
    (semLimite(filtros.emitido_ate) || emitida <= filtros.emitido_ate!) &&
    !validadeFora &&
    (semLimite(filtros.valor_min) || total >= Number(filtros.valor_min)) &&
    (semLimite(filtros.valor_max) || total <= Number(filtros.valor_max))
  );
}

export type ParametroCongelado = { key?: string; label?: string; amount?: number };

/**
 * Reparte o preço congelado entre impostos e taxas, lucro e fundos. O que sobra
 * do preço só vira "lucro" nas versões antigas, que não guardaram os percentuais:
 * com eles guardados, lucro zero é zero, e não a soma dos fundos.
 */
export function repartirPreco(args: { totalFinal: number; subtotalCustos: number; parametros: ParametroCongelado[] }) {
  const { totalFinal, subtotalCustos, parametros } = args;
  const somar = (termos: string[]) =>
    parametros
      .filter((parametro) => {
        const chave = `${parametro.key ?? ""} ${parametro.label ?? ""}`.toLocaleLowerCase("pt-BR");
        return termos.some((termo) => chave.includes(termo));
      })
      .reduce((total, parametro) => total + Number(parametro.amount ?? 0), 0);
  const taxasImpostos = somar(["taxa", "imposto", "incubacao", "admin"]);
  return {
    taxasImpostos,
    margemLucro:
      parametros.length > 0
        ? somar(["margem", "lucro", "markup"])
        : Math.max(0, totalFinal - subtotalCustos - taxasImpostos),
    fundosInvestimentos: somar(["fundo", "invest", "equip", "reserva"]),
  };
}
