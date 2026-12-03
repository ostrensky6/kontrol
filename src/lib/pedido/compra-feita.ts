/**
 * "Registrar compra feita" (ajuste 6 do relatório de 02/12/2026; decisão de
 * Antonio em 03/12/2026): o contato com o fornecedor ou com a instituição é do
 * financeiro, fora do sistema. O pedido guarda só por onde a compra foi feita.
 * A forma já vem sugerida pela fonte de pagamento e pode ser trocada.
 */

export type FormaCompraFeita = "compra_direta" | "fundacao" | "universidade" | "outra";

export const FORMAS_COMPRA_FEITA: ReadonlyArray<{ valor: FormaCompraFeita; rotulo: string }> = [
  { valor: "compra_direta", rotulo: "Direto com o fornecedor" },
  { valor: "fundacao", rotulo: "Pela fundação" },
  { valor: "universidade", rotulo: "Pela universidade" },
  { valor: "outra", rotulo: "Por outra instituição" },
];

const FUNDACAO = /funpar|funda[cç][aã]o/i;
const UNIVERSIDADE = /ufpr|universidade/i;
const OUTRA_INSTITUICAO = /ineo|instituto/i;

/**
 * Forma sugerida pela fonte de pagamento: Funpar compra pela fundação, Ineo
 * pela instituição; ATGC, CNPq e fonte desconhecida, direto com o fornecedor.
 * Produto controlado só sai pela FUNPAR (D9, 0174): o banco também trava.
 */
export function formaDaCompraPelaFonte(
  fonte: string | null | undefined,
  controlado = false,
): { forma: FormaCompraFeita; instituicao: string | null } {
  const nome = String(fonte ?? "").trim();
  if (controlado) return { forma: "fundacao", instituicao: "FUNPAR" };
  if (FUNDACAO.test(nome)) return { forma: "fundacao", instituicao: nome };
  if (UNIVERSIDADE.test(nome)) return { forma: "universidade", instituicao: nome };
  if (OUTRA_INSTITUICAO.test(nome)) return { forma: "outra", instituicao: nome };
  return { forma: "compra_direta", instituicao: null };
}
