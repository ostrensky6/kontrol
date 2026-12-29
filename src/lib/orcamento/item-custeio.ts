import type { BreakdownOrcamento } from "@/lib/costing/engine";
import type { FonteCustoInsumos } from "@/lib/costing/loader";

/**
 * Custo congelado de uma análise no momento em que entra (ou muda) no orçamento.
 * Recebe o custo já calculado para a quantidade pedida: corrida incompleta custa
 * a corrida inteira, e o valor por amostra sai do total dividido pelas amostras.
 * A escolha de dividir a corrida com outros trabalhos fica gravada junto.
 */
export function itemDoCusteio(b: BreakdownOrcamento, fonteCustoInsumos: FonteCustoInsumos) {
  return {
    n_amostras: b.nAmostras,
    custo_unitario: b.custoTotal,
    preco_unitario: b.preco,
    valor_snapshot: {
      lote_padrao: b.lote,
      numero_execucoes: b.numeroExecucoes,
      corrida_dividida: b.corridaDividida,
      composicao: {
        reagentes: b.reagentes,
        equipamento: b.equipamento,
        pessoal: b.pessoal,
        overhead: b.overhead,
        custo_total: b.custoTotal,
        preco: b.preco,
      },
      composicao_totais: {
        reagentes: b.totais.reagentes,
        equipamento: b.totais.equipamento,
        pessoal: b.totais.pessoal,
        overhead: b.totais.overhead,
        custo_total: b.totais.custoTotal,
        preco: b.totais.preco,
      },
      proveniencia_dimensional: b.provenienciaDimensional ?? [],
      fonte_custo_insumos: fonteCustoInsumos,
      insumos_sem_custo: b.insumosSemCusto ?? [],
      insumos_sem_vinculo: b.insumosSemVinculo ?? [],
    },
  };
}

/** O item foi custeado dividindo a corrida? Item antigo, sem a escolha gravada, é corrida inteira. */
export function corridaDivididaNoItem(valorSnapshot: unknown): boolean {
  return typeof valorSnapshot === "object" && valorSnapshot !== null && "corrida_dividida" in valorSnapshot
    && valorSnapshot.corrida_dividida === true;
}

/** "1 corrida de 20 · cabem mais 15": explica por que pedido pequeno sai mais caro por amostra. */
export function resumoCorridas(amostras: number, lote: number | null | undefined, dividida = false): string {
  if (!lote || lote <= 0 || amostras <= 0) return "";
  const corridas = Math.ceil(amostras / lote);
  const vagas = corridas * lote - amostras;
  if (dividida && vagas > 0) {
    const cheias = corridas - 1;
    const lugares = `${lote - vagas} de ${lote} lugares da ${cheias > 0 ? "outra" : "corrida"}`;
    const antes = cheias > 0 ? `${cheias} ${cheias === 1 ? "corrida cheia" : "corridas cheias"} e ` : "";
    return `${antes}${lugares} · dividida com outros trabalhos`;
  }
  const base = `${corridas} ${corridas === 1 ? "corrida" : "corridas"} de ${lote}`;
  if (vagas > 0) return `${base} · cabem mais ${vagas}`;
  return `${base} ${corridas === 1 ? "cheia" : "cheias"}`;
}
