import { formatCurrency, formatNumber } from "@/lib/formatters";
import { inteiroLido, listaLida, numeroLido, objetoLido, opcaoLida, textoLido } from "@/lib/ia/esquema";
import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { FRETES, MOEDAS, type ItemPedidoParaLeitura } from "@/lib/pedido/leitura-orcamento";
import type { Orcamento } from "@/lib/pedido/orcamentos";
import { mesmaQuantidade, quantidadeEscrita, quantidadeOrcada } from "@/lib/pedido/quantidade-orcada";
import { quantos } from "@/lib/plural";

/**
 * Comparação dos orçamentos do pedido item por item. A IA só copia o que está em
 * cada documento e aponta a que item do pedido cada linha responde; o preço por
 * unidade, o menor preço, o que falta e o que difere são contas daqui.
 */
export type ItemComparado = ItemPedidoParaLeitura & { id: number; tipoEmbalagem?: string | null };

type LinhaLida = {
  descricao: string | null;
  quantidade: number | null;
  unidade: string | null;
  valor: number | null;
  itemId: number | null;
  diferenca: string | null;
};

/** O que fica guardado de cada documento (pedidos_internos_leituras.dados). */
export type LeituraOrcamento = {
  moeda: (typeof MOEDAS)[number];
  total: number | null;
  frete: (typeof FRETES)[number];
  valorFrete: number | null;
  linhas: LinhaLida[];
  /** Itens do pedido na hora da leitura: item que entrou depois pede nova leitura. */
  itens: number[];
};

const positivo = (valor: unknown) => {
  const lido = numeroLido(valor);
  return lido !== null && lido > 0 ? lido : null;
};

/** Da resposta do motor para o que se guarda. O número do item vira o id: a ordem da lista pode mudar. */
export function leituraDoMotor(dados: Record<string, unknown>, itens: readonly { id: number }[]): LeituraOrcamento {
  return {
    moeda: opcaoLida(dados.moeda, MOEDAS, "BRL"),
    total: positivo(dados.valor_total),
    frete: opcaoLida(dados.frete, FRETES, "nao_informado"),
    valorFrete: positivo(dados.valor_frete),
    linhas: listaLida(dados.itens).map((linha) => ({
      descricao: textoLido(linha.descricao, 160),
      quantidade: positivo(linha.quantidade),
      unidade: textoLido(linha.unidade, 20),
      valor: positivo(linha.valor_total),
      itemId: itens[(inteiroLido(linha.item_do_pedido) ?? 0) - 1]?.id ?? null,
      diferenca: textoLido(linha.diferenca, 160),
    })),
    itens: itens.map((item) => item.id),
  };
}

/** Do banco para a tela. Null quando o guardado não serve para comparar. */
export function leituraGuardada(valor: unknown): LeituraOrcamento | null {
  const dados = objetoLido(valor);
  if (!Array.isArray(dados.linhas) || !Array.isArray(dados.itens)) return null;
  return {
    moeda: opcaoLida(dados.moeda, MOEDAS, "BRL"),
    total: positivo(dados.total),
    frete: opcaoLida(dados.frete, FRETES, "nao_informado"),
    valorFrete: positivo(dados.valorFrete),
    linhas: listaLida(dados.linhas).map((linha) => ({
      descricao: textoLido(linha.descricao, 160),
      quantidade: positivo(linha.quantidade),
      unidade: textoLido(linha.unidade, 20),
      valor: positivo(linha.valor),
      itemId: inteiroLido(linha.itemId),
      diferenca: textoLido(linha.diferenca, 160),
    })),
    itens: dados.itens.map(Number).filter(Number.isInteger),
  };
}

/** Falta ler: sem leitura guardada, ou entrou item no pedido depois dela. */
export function precisaLer(leitura: LeituraOrcamento | null | undefined, itens: readonly { id: number }[]): boolean {
  return !leitura || itens.some((item) => !leitura.itens.includes(item.id));
}

export type CelulaComparada =
  | { situacao: "sem_leitura" }
  | { situacao: "faltando" }
  | {
      situacao: "lido";
      /** valor do item, em reais ou na moeda do documento */
      valor: string | null;
      /** "R$ 10,00 por pacote" */
      porUnidade: string | null;
      /** "2 pct", quando difere do pedido ou não dá para comparar */
      quantidadeDiferente: string | null;
      diferencas: string[];
      menor: boolean;
    };

export type ColunaComparada = {
  id: number;
  fornecedor: string;
  /** o registrado no pedido, conferido por uma pessoa */
  total: string;
  frete: string | null;
  prazo: string | null;
  /** itens do pedido encontrados no documento; null sem leitura */
  atendidos: number | null;
  foraDoPedido: string[];
  escolhido: boolean;
};

export type Comparacao = {
  colunas: ColunaComparada[];
  linhas: { id: number; nome: string; rotulo: string; celulas: CelulaComparada[] }[];
  /** o que olhar antes de escolher, em frases curtas */
  destaques: string[];
};

const emMoeda = (valor: number, moeda: LeituraOrcamento["moeda"]) =>
  moeda === "BRL" ? formatCurrency(valor) : `${formatNumber(valor)} ${moeda === "outra" ? "(outra moeda)" : moeda}`;

/** Total com o frete cobrado à parte, se o valor registrado ainda não o inclui. */
function comFrete(orcamento: Orcamento, leitura: LeituraOrcamento): number {
  if (leitura.frete !== "a_parte" || leitura.valorFrete === null) return orcamento.valor_total;
  const jaInclui = leitura.total !== null && Math.abs(orcamento.valor_total - leitura.total - leitura.valorFrete) <= 0.05;
  return jaInclui ? orcamento.valor_total : orcamento.valor_total + leitura.valorFrete;
}

export function compararOrcamentos(
  itens: readonly ItemComparado[],
  orcamentos: readonly Orcamento[],
  leituras: ReadonlyMap<number, LeituraOrcamento>,
): Comparacao {
  const documentos = orcamentos.map((orcamento) => ({
    orcamento,
    leitura: (orcamento.anexo_id !== null && leituras.get(orcamento.anexo_id)) || null,
  }));

  const linhas = itens.map((item) => {
    const apurados = documentos.map(({ leitura }) => {
      if (!leitura || !leitura.itens.includes(item.id)) return null;
      const achadas = leitura.linhas.filter((linha) => linha.itemId === item.id);
      const valor = achadas.length && achadas.every((linha) => linha.valor !== null) ? achadas.reduce((soma, linha) => soma + (linha.valor ?? 0), 0) : null;
      const quantidade = quantidadeOrcada(achadas, item);
      const unitario = valor !== null && quantidade ? valor / quantidade : null;
      return { achadas, valor, quantidade, unitario, moeda: leitura.moeda };
    });
    const precos = apurados.flatMap((a) => (a?.moeda === "BRL" && a.unitario !== null ? [a.unitario] : []));
    // com um preço só, não há o que chamar de menor
    const menorPreco = precos.length > 1 ? Math.min(...precos) : null;
    const medida = item.conteudo ? nomeEmbalagem(item.tipoEmbalagem, 1) : (item.unidade ?? "").trim() || "unidade";
    return {
      id: item.id,
      nome: item.nome,
      rotulo: item.rotulo,
      celulas: apurados.map((apurado): CelulaComparada => {
        if (!apurado) return { situacao: "sem_leitura" };
        const { achadas, valor, quantidade, unitario, moeda } = apurado;
        if (!achadas.length) return { situacao: "faltando" };
        return {
          situacao: "lido",
          valor: valor === null ? null : emMoeda(valor, moeda),
          porUnidade: unitario === null ? null : `${emMoeda(unitario, moeda)} por ${medida}`,
          quantidadeDiferente: mesmaQuantidade(quantidade, item) ? null : quantidadeEscrita(achadas) || "não informada",
          diferencas: achadas.flatMap(({ diferenca }) => (diferenca ? [diferenca.charAt(0).toUpperCase() + diferenca.slice(1)] : [])),
          menor: moeda === "BRL" && unitario !== null && menorPreco !== null && unitario - menorPreco < 0.005,
        };
      }),
    };
  });

  const colunas = documentos.map(({ orcamento, leitura }, coluna): ColunaComparada => ({
    id: orcamento.id,
    fornecedor: orcamento.fornecedor_nome,
    total: formatCurrency(orcamento.valor_total),
    frete: !leitura
      ? null
      : leitura.frete === "incluso"
        ? "Incluso"
        : leitura.valorFrete !== null
          ? `${leitura.frete === "a_parte" ? "À parte: " : ""}${emMoeda(leitura.valorFrete, leitura.moeda)}`
          : leitura.frete === "a_parte"
            ? "À parte, sem valor"
            : "Não informado",
    prazo: orcamento.prazo_entrega_dias === null ? null : quantos(orcamento.prazo_entrega_dias, "dia"),
    atendidos: leitura ? linhas.filter((linha) => linha.celulas[coluna].situacao === "lido").length : null,
    foraDoPedido: leitura ? leitura.linhas.flatMap((linha) => (linha.itemId === null && linha.descricao ? [linha.descricao] : [])) : [],
    escolhido: orcamento.escolhida,
  }));

  return { colunas, linhas, destaques: destacar(documentos, colunas, itens.length) };
}

function destacar(documentos: { orcamento: Orcamento; leitura: LeituraOrcamento | null }[], colunas: ColunaComparada[], itens: number): string[] {
  const lidos = documentos.flatMap(({ orcamento, leitura }, i) =>
    leitura ? [{ nome: orcamento.fornecedor_nome, registrado: orcamento.valor_total, total: comFrete(orcamento, leitura), faltam: itens - (colunas[i].atendidos ?? 0) }] : [],
  );
  if (lidos.length < 2) return [];
  const destaques: string[] = [];
  const menor = (lista: typeof lidos, campo: "registrado" | "total") => lista.reduce((a, b) => (b[campo] < a[campo] ? b : a));
  const maisBarato = menor(lidos, "registrado");
  const completos = lidos.filter((lido) => lido.faltam <= 0);
  if (maisBarato.faltam > 0) {
    destaques.push(`${maisBarato.nome} tem o menor total, mas não achei ${quantos(maisBarato.faltam, "item", "itens")} do pedido no documento.`);
  }
  if (completos.length === 0) return [...destaques, "Não achei todos os itens do pedido em nenhum dos orçamentos."];
  const melhor = menor(completos, "total");
  if (melhor !== maisBarato) {
    const comFreteDito = melhor.total !== melhor.registrado ? " com o frete" : "";
    destaques.push(
      maisBarato.faltam > 0
        ? `Entre os que trazem o pedido inteiro, o menor é ${melhor.nome}: ${formatCurrency(melhor.total)}${comFreteDito}.`
        : `Com o frete, o menor passa a ser ${melhor.nome}: ${formatCurrency(melhor.total)}.`,
    );
  }
  return destaques;
}
