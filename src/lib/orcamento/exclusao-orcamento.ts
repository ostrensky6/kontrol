/** Resposta de `situacao_exclusao_orcamentos()` (0204): o que esta pessoa pode apagar na lista. */
export type SituacaoExclusao = { pode: boolean; podeEnviados: boolean; autorizados: string | null; enviados: ReadonlySet<number> };

/** Resposta fora do formato vira null: sem saber o que já foi ao cliente, a lista não oferece apagar. */
export function lerSituacaoExclusao(valor: unknown): SituacaoExclusao | null {
  if (typeof valor !== "object" || valor === null) return null;
  const v = valor as Record<string, unknown>;
  if (typeof v.pode !== "boolean" || !Array.isArray(v.enviados)) return null;
  return {
    pode: v.pode,
    podeEnviados: v.pode_enviados === true,
    autorizados: typeof v.autorizados === "string" && v.autorizados.trim() ? v.autorizados.trim() : null,
    enviados: new Set(v.enviados.map(Number)),
  };
}

/** null = a pessoa não apaga orçamento nenhum, então o ícone nem aparece. */
export function apagarNaLinha(situacao: SituacaoExclusao | null, demandaId: number) {
  if (!situacao?.pode) return null;
  const foiAoCliente = situacao.enviados.has(demandaId);
  return {
    foiAoCliente,
    bloqueio:
      foiAoCliente && !situacao.podeEnviados
        ? `A proposta deste orçamento já foi ao cliente. Só ${situacao.autorizados ?? "quem a direção autorizar"} pode apagar.`
        : null,
  };
}
