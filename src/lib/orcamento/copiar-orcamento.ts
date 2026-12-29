import { normalizarModalidadeOrcamento } from "./orcamento-economico";

type DadosCopiados = {
  titulo: string | null;
  modalidade: string | null;
  instituicao: string | null;
  descricao: string | null;
  matriz_amostra: string | null;
  quantidade_amostras_estimada: number | null;
  prazo_tecnico_dias: number | null;
};
type Grupo = {
  identificacao: string;
  tipo_matriz: string | null;
  quantidade_amostras: number;
  unidade: string;
  observacao: string | null;
};
type Analise = { codigo_analise: string; quantidade_amostras: number; origem_quantidade: string };

export type OrigemCopia = {
  demanda: DadosCopiados & { escopo_preliminar: string | null };
  grupos: Array<Grupo & { id: number }>;
  analises: Array<Analise & { grupo_amostra_id: number | null }>;
  /** itens dos orçamentos laboratoriais não cancelados */
  itensLaboratorio: Array<{ codigo_analise: string; n_amostras: number }>;
  /** códigos que o catálogo oferece hoje */
  ofertaveis: string[];
  /** códigos de matriz cadastrados: o grupo só aceita um deles */
  matrizes: string[];
};

const SUFIXO = " (cópia)";

function somar(itens: Array<[string, number]>) {
  const total = new Map<string, number>();
  for (const [codigo, n] of itens) total.set(codigo, (total.get(codigo) ?? 0) + Number(n));
  return total;
}

/**
 * Ponto de partida de um orçamento novo a partir de outro: serviço, grupos e
 * quantidades. Cliente, projeto, responsável, datas e observações ficam em
 * branco, porque são do trabalho anterior; os preços são calculados de novo.
 */
export function copiarOrcamento(origem: OrigemCopia) {
  const { titulo, modalidade, instituicao, descricao, escopo_preliminar, matriz_amostra, quantidade_amostras_estimada, prazo_tecnico_dias } =
    origem.demanda;
  const nome = titulo?.trim() ?? "";
  const demanda: DadosCopiados = {
    titulo: nome && !nome.endsWith(SUFIXO) ? nome + SUFIXO : nome || null,
    modalidade: normalizarModalidadeOrcamento(modalidade),
    instituicao,
    descricao: [...new Set([descricao?.trim(), escopo_preliminar?.trim()])].filter(Boolean).join("\n\n") || null,
    matriz_amostra,
    quantidade_amostras_estimada,
    prazo_tecnico_dias,
  };

  const doLaboratorio = somar(origem.itensLaboratorio.map((i) => [i.codigo_analise, i.n_amostras]));
  const dosDados = somar(origem.analises.map((a) => [a.codigo_analise, a.quantidade_amostras]));
  // o laboratório pode ter sido ajustado depois: aí ele é o orçamento de verdade
  const laboratorioMudou =
    doLaboratorio.size > 0 &&
    (doLaboratorio.size !== dosDados.size || [...doLaboratorio].some(([codigo, n]) => dosDados.get(codigo) !== n));

  let grupos: Grupo[] = origem.grupos.map((g) => ({
    identificacao: g.identificacao,
    tipo_matriz: g.tipo_matriz,
    quantidade_amostras: g.quantidade_amostras,
    unidade: g.unidade,
    observacao: g.observacao,
  }));
  if (laboratorioMudou || grupos.length === 0) {
    grupos = [
      {
        identificacao: "Grupo A",
        tipo_matriz: grupos[0]?.tipo_matriz ?? (matriz_amostra && origem.matrizes.includes(matriz_amostra) ? matriz_amostra : null),
        quantidade_amostras: (laboratorioMudou ? Math.max(...doLaboratorio.values()) : quantidade_amostras_estimada) || 1,
        unidade: grupos[0]?.unidade ?? "amostras",
        observacao: null,
      },
    ];
  }

  const nomeDoGrupo = new Map(origem.grupos.map((g) => [g.id, g.identificacao]));
  const todas = laboratorioMudou
    ? [...doLaboratorio].map(([codigo, n]) => ({
        grupo_identificacao: grupos[0].identificacao,
        codigo_analise: codigo,
        quantidade_amostras: n,
        origem_quantidade: n === grupos[0].quantidade_amostras ? "padrao" : "manual",
      }))
    : origem.analises.map((a) => ({
        grupo_identificacao: (a.grupo_amostra_id != null && nomeDoGrupo.get(a.grupo_amostra_id)) || grupos[0].identificacao,
        codigo_analise: a.codigo_analise,
        quantidade_amostras: a.quantidade_amostras,
        origem_quantidade: a.origem_quantidade,
      }));

  const ofertaveis = new Set(origem.ofertaveis);
  return {
    demanda,
    grupos,
    analises: todas.filter((a) => ofertaveis.has(a.codigo_analise)),
    fora: [...new Set(todas.map((a) => a.codigo_analise).filter((codigo) => !ofertaveis.has(codigo)))],
  };
}
