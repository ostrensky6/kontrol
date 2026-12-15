/**
 * Projeto da verba (0194, relatório de ajustes de 14/12/2026): quem pede indica
 * um projeto; o financeiro, ao aprovar, diz de qual projeto sai o dinheiro. A
 * aprovação seguinte é do coordenador do projeto escolhido, e o pedido passa a
 * ser desse projeto (termo de referência e custo acompanham).
 */

export type ProjetoParaVerba = { id: number; nome: string; status?: string | null };

/** Projeto concluído ou cancelado não recebe pedido novo (a mesma regra do banco). */
const ENCERRADOS = new Set(["concluido", "cancelado"]);

/**
 * Projetos que o financeiro pode indicar: os que não estão concluídos nem
 * cancelados, mais o projeto atual do pedido (mantê-lo é sempre permitido).
 */
export function projetosParaVerba<T extends ProjetoParaVerba>(projetos: readonly T[], projetoAtualId: number | null): T[] {
  return projetos.filter((projeto) => projeto.id === projetoAtualId || !ENCERRADOS.has(String(projeto.status ?? "")));
}

/** Valor do formulário para a RPC: só dígitos; vazio = mantém o projeto do pedido. */
export function projetoVerbaDoFormulario(valor: unknown): string | null {
  const texto = String(valor ?? "").trim();
  return /^[0-9]{1,18}$/.test(texto) ? texto : null;
}

export type PedidoComVerba = {
  projeto_id?: number | null;
  projeto_solicitado_id?: number | null;
  projeto_verba_definido_em?: string | null;
  projeto_verba_definido_por?: string | null;
};

/**
 * O que o cabeçalho do pedido mostra sobre a verba. null enquanto o financeiro
 * não definiu. `pedidoPara` só vem quando o financeiro escolheu outro projeto.
 */
export function resumoProjetoVerba(
  pedido: PedidoComVerba,
  nomeDoProjeto: (id: number) => string | null,
): { verba: string; pedidoPara: string | null; por: string | null; em: string | null } | null {
  if (!pedido.projeto_verba_definido_em || pedido.projeto_id == null) return null;
  const solicitado = pedido.projeto_solicitado_id;
  return {
    verba: nomeDoProjeto(pedido.projeto_id) ?? `projeto #${pedido.projeto_id}`,
    pedidoPara:
      solicitado != null && solicitado !== pedido.projeto_id
        ? nomeDoProjeto(solicitado) ?? `projeto #${solicitado}`
        : null,
    por: pedido.projeto_verba_definido_por ?? null,
    em: pedido.projeto_verba_definido_em,
  };
}
