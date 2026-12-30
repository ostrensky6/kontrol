/** Linha de `v_previsao_suprimentos` que a tela de Compras lê. */
export type LinhaPrevisao = {
  insumo_id: number | null;
  especificacao?: string | null;
  disponivel?: number | string | null;
  qtd_sugerida_compra?: number | string | null;
  unidade?: string | null;
  unidade_saldo?: string | null;
  categoria_compra?: string | null;
};

export type SugestaoReposicao = {
  insumoId: number | null;
  nome: string;
  /** ficha do insumo; null quando a previsão veio sem o número dele */
  href: string | null;
  disponivel: number;
  sugerido: number;
  /** unidade do saldo (frascos para insumo contado em frascos) */
  unidade: string;
  critico: boolean;
};

/** O que há para repor, na ordem em que veio, até o limite da tela. */
export function sugestoesDeReposicao(linhas: readonly LinhaPrevisao[] | null | undefined, limite: number): SugestaoReposicao[] {
  return (linhas ?? [])
    .filter((linha) => Number(linha.qtd_sugerida_compra ?? 0) > 0)
    .slice(0, limite)
    .map((linha) => {
      const nome = linha.especificacao?.trim();
      return {
        insumoId: linha.insumo_id,
        nome: nome || (linha.insumo_id ? `Insumo nº ${linha.insumo_id}` : "Insumo sem nome"),
        href: linha.insumo_id ? `/estoque/insumos/${linha.insumo_id}` : null,
        disponivel: Number(linha.disponivel ?? 0),
        sugerido: Number(linha.qtd_sugerida_compra ?? 0),
        unidade: linha.unidade_saldo ?? linha.unidade ?? "",
        critico: linha.categoria_compra === "critico",
      };
    });
}
