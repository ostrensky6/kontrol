/**
 * O custo de cada análise precisa ficar gravado com a origem de cada insumo
 * (unidade, conversão, preço e referência) para a proposta emitida poder ser
 * conferida depois. Aqui se acha quem não tem essa origem completa.
 */
type OrcamentoComCusto = {
  custo_snapshot?: unknown;
  orcamento_itens?: { codigo_analise: string; valor_snapshot?: unknown }[] | null;
};

function registro(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

/** Linha da receita com quantidade zero não consome nem custa nada: não precisa de origem. */
function semConsumo(value: unknown) {
  const quantidade = registro(value)?.quantidade_consumo;
  return quantidade != null && quantidade !== "" && Number(quantidade) === 0;
}

function origensCompletas(value: unknown, exigida: boolean) {
  if (!Array.isArray(value)) return false;
  const consumidas = value.filter((linha) => !semConsumo(linha));
  return (!exigida || consumidas.length > 0) && consumidas.every(origemCompleta);
}

function origemCompleta(value: unknown) {
  const proveniencia = registro(value);
  if (!proveniencia) return false;
  const textos = [
    proveniencia.unidade_estoque,
    proveniencia.unidade_consumo,
    proveniencia.fonte_custo,
    proveniencia.referencia_custo,
  ];
  const valores = [
    proveniencia.fator_conversao,
    proveniencia.custo_unitario_estoque,
    proveniencia.custo_unitario_consumo,
    proveniencia.quantidade_consumo,
    proveniencia.quantidade_estoque,
  ];
  if (textos.some((item) => typeof item !== "string" || !item.trim())
    || valores.some((item) => item == null || item === "")) return false;

  const insumoId = Number(proveniencia.insumo_id);
  const [fator, custoEstoque, custoConsumo, quantidadeConsumo, quantidadeEstoque] = valores.map(Number);
  const aproximadamenteIgual = (atual: number, esperado: number) => (
    Math.abs(atual - esperado) <= 1e-9 * Math.max(1, Math.abs(atual), Math.abs(esperado))
  );
  return Number.isInteger(insumoId) && insumoId > 0
    && Number.isFinite(fator) && fator > 0
    && Number.isFinite(custoEstoque) && custoEstoque >= 0
    && Number.isFinite(custoConsumo) && custoConsumo >= 0
    && Number.isFinite(quantidadeConsumo) && quantidadeConsumo > 0
    && Number.isFinite(quantidadeEstoque) && quantidadeEstoque > 0
    && aproximadamenteIgual(custoConsumo, custoEstoque / fator)
    && aproximadamenteIgual(quantidadeEstoque, quantidadeConsumo / fator);
}

/** Códigos das análises cujo custo gravado está incompleto (sem repetir). */
export function analisesComCustoIncompleto(orcamentos: OrcamentoComCusto[]): string[] {
  const codigos = new Set<string>();
  for (const orcamento of orcamentos) {
    const itens = orcamento.orcamento_itens ?? [];
    const linhas = registro(orcamento.custo_snapshot)?.linhas;
    if (!Array.isArray(linhas)) {
      for (const item of itens) codigos.add(item.codigo_analise);
      if (itens.length === 0) codigos.add("custos laboratoriais");
      continue;
    }
    for (const bruta of linhas) {
      const linha = registro(bruta);
      const exigida = Number(linha?.reagentes ?? linha?.materiais ?? 0) > 0;
      if (!linha || !origensCompletas(linha.proveniencia_dimensional, exigida)) {
        codigos.add(String(linha?.codigo_analise ?? "análise sem código"));
      }
    }
    for (const item of itens) {
      const valor = registro(item.valor_snapshot);
      const exigida = Number(registro(valor?.composicao)?.reagentes ?? 0) > 0;
      if (!origensCompletas(valor?.proveniencia_dimensional, exigida)) codigos.add(item.codigo_analise);
    }
  }
  return [...codigos];
}

export function mensagemCustoIncompleto(codigos: string[]): string {
  return `O custo gravado está incompleto em: ${codigos.join(", ")}. Abra os custos laboratoriais e use “Recalcular preços”; se continuar, confira na receita da análise se cada insumo está ligado ao cadastro, com unidade e preço.`;
}
