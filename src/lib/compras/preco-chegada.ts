import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { APP_CURRENCY, APP_LOCALE } from "@/lib/formatters";

/**
 * Preço na chegada da compra (0205). O preço da nota passa a ser o do cadastro
 * do insumo, usado nos orçamentos. Quem grava é o banco
 * (`receber_item_com_preco`); aqui ficam o rótulo, o aviso e as frases.
 */
export type MedidaDaCompra = {
  /** comprado por embalagem fechada; senão, pela unidade do cadastro (g, mL…) */
  emEmbalagens: boolean;
  tipoEmbalagem?: string | null;
  unidade?: string | null;
};

/** Preço do cadastro guardado no livro da chegada, antes e depois dela. */
export type PrecoGravado = { custo_unitario: number | null; custo_total_embalagem: number | null };

/** Telas que mostram o preço do cadastro: relidas quando uma chegada o muda ou é desfeita. */
export const TELAS_DO_PRECO = ["/cadastros/insumos", "/insumos", "/custeio", "/orcamento"] as const;

export const PRECO_INVALIDO = "O preço deve ser maior que zero. Se não souber, deixe em branco.";

/** O que o campo do preço mostra ao abrir: o preço da compra e o do cadastro. */
export type PrecosDaChegada = {
  /** preço aprovado na compra, por embalagem ou por unidade; null = compra sem preço */
  precoCompra: number | null;
  /** por unidade do cadastro (g, mL, un.) */
  custoUnitarioCadastro: number | null;
  conteudoCadastro: number | null;
};

const positivo = (valor: unknown) => (Number(valor) > 0 ? Number(valor) : null);

export function precosDaChegada(
  item: { custo_unitario_estimado?: number | string | null },
  insumo: { custo_unitario?: number | string | null; quantidade_embalagem?: number | string | null } | null | undefined,
): PrecosDaChegada {
  return {
    precoCompra: positivo(item.custo_unitario_estimado),
    custoUnitarioCadastro: positivo(insumo?.custo_unitario),
    conteudoCadastro: positivo(insumo?.quantidade_embalagem),
  };
}

// preço por grama ou mL pode ter mais de duas casas
const moeda = new Intl.NumberFormat(APP_LOCALE, { style: "currency", currency: APP_CURRENCY, maximumFractionDigits: 6 });
const emReais = (valor: number, casas: number) => moeda.format(Number(valor.toFixed(casas)));

export function rotuloPrecoNota({ emEmbalagens, tipoEmbalagem, unidade }: MedidaDaCompra) {
  return emEmbalagens
    ? `Preço de cada ${nomeEmbalagem(tipoEmbalagem, 1)} na nota (R$)`
    : `Preço por ${unidade?.trim() || "unidade"} na nota (R$)`;
}

/** O que acontece com o cadastro se a chegada for confirmada com este preço. */
export function avisoPrecoChegada({
  preco,
  emEmbalagens,
  conteudo,
  custoUnitarioCadastro,
}: {
  preco: number | null;
  emEmbalagens: boolean;
  /** conteúdo da embalagem que chegou, na unidade do cadastro */
  conteudo?: number | null;
  custoUnitarioCadastro?: number | null;
}): { texto: string; conferir: boolean } {
  if (preco == null || !(preco > 0)) return { texto: "Sem o preço, o cadastro do insumo não muda.", conferir: false };
  if (emEmbalagens && !(Number(conteudo) > 0)) {
    return { texto: "Vale só para este lote: sem o conteúdo da embalagem, o cadastro do insumo não muda.", conferir: false };
  }
  const casas = emEmbalagens ? 2 : 6;
  const novo = emReais(preco, casas);
  const atual = Number(custoUnitarioCadastro ?? 0) * (emEmbalagens ? Number(conteudo) : 1);
  if (!(atual > 0)) return { texto: `O insumo está sem preço no cadastro. Ao confirmar, passa a ${novo}.`, conferir: false };
  const antes = emReais(atual, casas);
  if (antes === novo) return { texto: "Igual ao preço do cadastro.", conferir: false };
  // erro de digitação (vírgula fora do lugar) mudaria todos os orçamentos seguintes
  const conferir = preco >= atual * 2 || preco <= atual / 2;
  return {
    texto: `No cadastro: ${antes}. Ao confirmar, passa a ${novo}.${conferir ? " A diferença é grande: confira o valor." : ""}`,
    conferir,
  };
}

/** Resposta do banco ao gravar o preço da chegada. */
export type PrecoDaChegadaGravado = { anterior?: PrecoGravado | null; novo?: PrecoGravado | null };

/** Fim da mensagem de sucesso: " Mudou o preço do cadastro de … para …." ou nada. */
export function avisoPrecoGravado(preco: PrecoDaChegadaGravado | null | undefined) {
  const frase = frasePrecoDoCadastro(preco?.anterior, preco?.novo);
  return frase ? ` Mudou o ${frase}.` : "";
}

/** Preço digitado no formulário: vazio é "não sei", e aí o cadastro não muda. */
export function lerPrecoDigitado(
  valor: FormDataEntryValue | null | undefined,
): { ok: true; preco: number | null } | { ok: false; message: string } {
  const texto = String(valor ?? "").trim();
  if (!texto) return { ok: true, preco: null };
  const preco = Number(texto);
  return preco > 0 && Number.isFinite(preco)
    ? { ok: true, preco }
    : { ok: false, message: PRECO_INVALIDO };
}

/** "preço do cadastro de R$ 1.000,00 para R$ 1.200,00"; null quando a chegada não mudou o preço. */
export function frasePrecoDoCadastro(anterior: PrecoGravado | null | undefined, novo: PrecoGravado | null | undefined) {
  if (!anterior || !novo) return null;
  const porEmbalagem = Number(novo.custo_total_embalagem) > 0;
  const escrever = (preco: PrecoGravado) => {
    const valor = Number(porEmbalagem ? preco.custo_total_embalagem : preco.custo_unitario);
    return valor > 0 ? emReais(valor, porEmbalagem ? 2 : 6) : null;
  };
  const [antes, depois] = [escrever(anterior), escrever(novo)];
  if (!depois || antes === depois) return null;
  return antes ? `preço do cadastro de ${antes} para ${depois}` : `preço do cadastro agora ${depois}`;
}
