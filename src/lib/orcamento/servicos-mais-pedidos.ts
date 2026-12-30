/**
 * Modelos prontos dos serviços mais vendidos, tirados do próprio histórico:
 * orçamentos com o mesmo conjunto de análises formam um serviço, e o mais
 * recente deles (aprovado, se houver) é o ponto de partida da cópia.
 */
export type OrcamentoAnterior = {
  id: number;
  status: string | null;
  demanda_analises: Array<{ codigo_analise: string }> | null;
  orcamento_final_versoes: Array<{ status: string }> | null;
};

export type ServicoMaisPedido = { copiarDe: number; codigos: string[]; vezes: number; aprovados: number };

const APROVADA = ["aprovado", "convertido_projeto"];

export function servicosMaisPedidos(anteriores: OrcamentoAnterior[], ofertaveis: string[], limite = 4): ServicoMaisPedido[] {
  const catalogo = new Set(ofertaveis);
  const servicos = new Map<string, ServicoMaisPedido & { origemAprovada: boolean }>();
  for (const orcamento of [...anteriores].sort((a, b) => b.id - a.id)) {
    if (orcamento.status === "cancelada") continue;
    const codigos = [...new Set((orcamento.demanda_analises ?? []).map((a) => a.codigo_analise))].sort();
    // análise que saiu do catálogo não viria na cópia: o modelo ficaria incompleto
    if (codigos.length === 0 || codigos.some((codigo) => !catalogo.has(codigo))) continue;
    const aprovado = orcamento.status === "aprovada" || (orcamento.orcamento_final_versoes ?? []).some((v) => APROVADA.includes(v.status));
    const chave = codigos.join("|");
    const atual = servicos.get(chave) ?? { copiarDe: orcamento.id, codigos, vezes: 0, aprovados: 0, origemAprovada: aprovado };
    if (aprovado && !atual.origemAprovada) Object.assign(atual, { copiarDe: orcamento.id, origemAprovada: true });
    atual.vezes += 1;
    if (aprovado) atual.aprovados += 1;
    servicos.set(chave, atual);
  }
  return [...servicos.values()]
    .filter((s) => s.aprovados > 0 || s.vezes > 1)
    .sort((a, b) => b.aprovados - a.aprovados || b.vezes - a.vezes || b.copiarDe - a.copiarDe)
    .slice(0, limite)
    .map(({ copiarDe, codigos, vezes, aprovados }) => ({ copiarDe, codigos, vezes, aprovados }));
}
