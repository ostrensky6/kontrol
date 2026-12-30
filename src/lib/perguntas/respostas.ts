import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { STATUS_PROJETO } from "@/app/projetos/_lib/status";
import { ancoraDaSecao, hrefAjuda } from "@/lib/ajuda/secao";
import { validadeDoLote } from "@/lib/cadastros/painel-decisao";
import { hrefFichaInsumo } from "@/lib/estoque/ficha-insumo-rota";
import { contarSituacaoEstoque } from "@/lib/estoque/situacao-dados";
import { JANELA_VENCIMENTO_PADRAO_DIAS, somarDiasIso } from "@/lib/estoque/situacao-insumo";
import { formatCurrency, formatDate, formatPercent, formatQuantidade } from "@/lib/formatters";
import { unidadeDoLote } from "@/lib/inventario/contagem";
import { STATUS_PEDIDO_ENCERRADO } from "@/lib/pedido/etapas";
import { pedidoInternoNumero, pedidoInternoSituacao } from "@/lib/pedido/status";
import { quantos } from "@/lib/plural";
import { lerDadosDoPainel } from "@/lib/projetos/painel-leitura";
import { numerosPorProjeto, usoDoPrevisto } from "@/lib/projetos/painel";
import { novaLeitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import type { createClient } from "@/lib/supabase/server";
import { lerACaminho } from "@/lib/suprimentos/a-caminho";
import { procurar, secaoDeAjuda, type Assunto, type PerguntaLida } from "./pergunta";

export type LinhaResposta = { chave: string; texto: string; detalhe: string | null; href: string | null };
export type Resposta = {
  /** o que o Kontrol entendeu da pergunta */
  titulo: string;
  resumo: string;
  linhas: LinhaResposta[];
  mais: { rotulo: string; href: string } | null;
};
type Responder = (supabase: SupabaseClient, pergunta: PerguntaLida, hoje: string) => Promise<Resposta | null>;

const MAXIMO_DE_LINHAS = 8;
const um = <T,>(valor: T | T[] | null | undefined): T | null => (Array.isArray(valor) ? (valor[0] ?? null) : (valor ?? null));
const de = (termo: string | null) => (termo ? `: ${termo}` : "");
const naoAchei = (titulo: string, resumo: string, mais: Resposta["mais"]): Resposta => ({ titulo, resumo, linhas: [], mais });
/** "8 de 23": a tela mostra as primeiras e o botão abre a lista inteira. */
const cortar = (linhas: LinhaResposta[]) => linhas.slice(0, MAXIMO_DE_LINHAS);
const mostrando = (total: number) => (total > MAXIMO_DE_LINHAS ? ` Mostro ${MAXIMO_DE_LINHAS}.` : "");
const parecidos = (exato: boolean, termo: string | null) => (exato || !termo ? "" : `Não achei “${termo}” com esse nome. Os mais parecidos: `);

type Insumo = { id: number; especificacao: string; nome_item: string | null; sinonimos: string | null; fabricante: string | null; codigo_fabricante: string | null; unidade: string | null; tipo_embalagem?: string | null };
const textosDoInsumo = (insumo: Partial<Insumo> | null) => [insumo?.especificacao, insumo?.nome_item, insumo?.sinonimos, insumo?.fabricante, insumo?.codigo_fabricante];
const CAMPOS_INSUMO = "id, especificacao, nome_item, sinonimos, fabricante, codigo_fabricante, unidade, tipo_embalagem";

const lerInsumos = (supabase: SupabaseClient) =>
  lerTudo<Insumo>((inicio, fim) => supabase.from("insumos").select(CAMPOS_INSUMO).eq("ativo", true).order("id").range(inicio, fim));

const saldo: Responder = async (supabase, { termo }) => {
  const mais = { rotulo: "Abrir o estoque", href: "/estoque" };
  const titulo = `Saldo em estoque${de(termo)}`;
  if (!termo) return naoAchei(titulo, "Escreva o nome do insumo na pergunta. Ex.: quanto temos de etanol?", mais);
  const insumos = await lerInsumos(supabase);
  if (insumos.error) return null;
  const { achados, exato } = procurar(insumos.data, termo, textosDoInsumo);
  if (!achados.length) return naoAchei(titulo, `Não achei “${termo}” entre os insumos ativos.`, mais);
  const ids = achados.slice(0, MAXIMO_DE_LINHAS).map((insumo) => insumo.id);
  const [saldos, lotes] = await Promise.all([
    supabase.from("v_estoque_saldo").select("insumo_id, disponivel, em_maos, unidade_saldo, unidade").in("insumo_id", ids),
    supabase.from("lotes_estoque").select("insumo_id, validade, validade_apos_abertura").in("insumo_id", ids).not("status", "in", "(consumido,descartado)").gt("quantidade_atual", 0),
  ]);
  if (saldos.error || lotes.error) return null;
  const linhas = achados.slice(0, MAXIMO_DE_LINHAS).map((insumo): LinhaResposta => {
    const doInsumo = (saldos.data ?? []).find((linha) => Number(linha.insumo_id) === insumo.id);
    const unidade = doInsumo?.unidade_saldo ?? doInsumo?.unidade ?? insumo.unidade ?? "";
    const validade = (lotes.data ?? []).filter((lote) => Number(lote.insumo_id) === insumo.id).map(validadeDoLote).filter((data) => data !== null).sort()[0];
    const detalhe = [
      doInsumo?.disponivel == null ? "sem saldo registrado" : `${formatQuantidade(doInsumo.disponivel, unidade)} disponíveis`,
      doInsumo?.em_maos != null && Number(doInsumo.em_maos) !== Number(doInsumo.disponivel) && `${formatQuantidade(doInsumo.em_maos, unidade)} em mãos`,
      validade && `primeira validade ${formatDate(validade)}`,
    ];
    return { chave: `i${insumo.id}`, texto: insumo.especificacao, detalhe: detalhe.filter(Boolean).join(" · "), href: hrefFichaInsumo(insumo.id) };
  });
  return { titulo, resumo: `${parecidos(exato, termo)}${quantos(achados.length, "insumo")}.${mostrando(achados.length)}`, linhas, mais };
};

type LoteLido = { id: number; insumo_id: number; codigo_lote: string | null; quantidade_atual: number | string; modelo_quantidade?: string | null; conteudo_embalagem_snapshot?: number | string | null; unidade_fisica_snapshot?: string | null; validade: string | null; validade_apos_abertura: string | null; insumos: Insumo | Insumo[] | null };

const validade: Responder = async (supabase, { termo, ate }, hoje) => {
  const limite = ate ?? somarDiasIso(hoje, JANELA_VENCIMENTO_PADRAO_DIAS);
  const titulo = `Validade até ${formatDate(limite)}${de(termo)}`;
  const mais = { rotulo: "Abrir a situação por lote", href: "/estoque/situacao?ver=lote" };
  const lotes = await lerTudo<LoteLido>((inicio, fim) =>
    supabase
      .from("lotes_estoque")
      .select(`id, insumo_id, codigo_lote, quantidade_atual, modelo_quantidade, conteudo_embalagem_snapshot, unidade_fisica_snapshot, validade, validade_apos_abertura, insumos(${CAMPOS_INSUMO})`)
      .not("status", "in", "(consumido,descartado)")
      .gt("quantidade_atual", 0)
      .order("id")
      .range(inicio, fim),
  );
  if (lotes.error) return null;
  const noPrazo = lotes.data
    .map((lote) => ({ lote, insumo: um(lote.insumos), data: validadeDoLote(lote) }))
    .filter((linha): linha is typeof linha & { data: string } => linha.data !== null && linha.data <= limite);
  const { achados, exato } = procurar(noPrazo, termo, ({ insumo }) => textosDoInsumo(insumo));
  if (!achados.length) return naoAchei(titulo, `Nenhum lote${termo ? ` de “${termo}”` : ""} com saldo vence até essa data.`, mais);
  achados.sort((a, b) => a.data.localeCompare(b.data));
  const vencidos = achados.filter(({ data }) => data < hoje).length;
  const aVencer = achados.length - vencidos;
  const partes = [aVencer && `${quantos(aVencer, "lote")} com saldo ${aVencer === 1 ? "vence" : "vencem"} até ${formatDate(limite)}`, vencidos && `${quantos(vencidos, "lote")} já ${vencidos === 1 ? "venceu" : "venceram"}`];
  return {
    titulo,
    resumo: `${parecidos(exato, termo)}${partes.filter(Boolean).join("; ")}.${mostrando(achados.length)}`,
    linhas: cortar(
      achados.map(({ lote, insumo, data }) => ({
        chave: `l${lote.id}`,
        texto: insumo?.especificacao ?? `Insumo ${lote.insumo_id}`,
        detalhe: `${data < hoje ? "venceu" : "vence"} em ${formatDate(data)} · ${formatQuantidade(lote.quantidade_atual, unidadeDoLote(lote, insumo?.unidade, insumo?.tipo_embalagem))}` + (lote.codigo_lote ? ` · lote ${lote.codigo_lote}` : ""),
        href: `/estoque/lotes/${lote.id}`,
      })),
    ),
    mais,
  };
};

const QUADROS_DE_REPOSICAO = ["em-falta", "acaba-antes", "compra-atrasada", "abaixo-minimo", "repor"];

const repor: Responder = async (supabase, { termo }, hoje) => {
  const titulo = `O que repor${de(termo)}`;
  const mais = { rotulo: "Abrir a situação do estoque", href: "/estoque/situacao" };
  const { resumo, linhas } = await contarSituacaoEstoque(supabase, hoje);
  if (!resumo) return null;
  // o mesmo insumo pode estar em dois quadros: vale o mais grave, que vem primeiro
  const vistos = new Set<string>();
  const daReposicao = linhas.filter((linha) => QUADROS_DE_REPOSICAO.includes(linha.alerta) && !vistos.has(linha.href) && vistos.add(linha.href));
  const { achados, exato } = procurar(daReposicao, termo, (linha) => [linha.titulo]);
  if (!achados.length) return naoAchei(titulo, termo ? `“${termo}” não está entre os insumos que pedem reposição.` : "Nenhum insumo pede reposição agora.", mais);
  return {
    titulo,
    resumo: `${parecidos(exato, termo)}${quantos(achados.length, "insumo pede reposição", "insumos pedem reposição")}.${mostrando(achados.length)}`,
    linhas: cortar(achados.map((linha) => ({ chave: linha.chave, texto: linha.titulo, detalhe: `${linha.quadro} · ${linha.detalhe}`, href: linha.href }))),
    mais,
  };
};

const aCaminho: Responder = async (supabase, { termo }, hoje) => {
  const titulo = `Compras a caminho${de(termo)}`;
  const mais = { rotulo: "Abrir as compras", href: "/compras" };
  const { itens, erro } = await lerACaminho(supabase, hoje);
  if (erro) return null;
  const { achados, exato } = procurar(itens, termo, (item) => [item.especificacao, item.fornecedor]);
  if (!achados.length) return naoAchei(titulo, termo ? `Nenhuma compra de “${termo}” está a caminho.` : "Nenhuma compra está a caminho.", mais);
  achados.sort((a, b) => (a.previsao ?? "9999").localeCompare(b.previsao ?? "9999"));
  return {
    titulo,
    resumo: `${parecidos(exato, termo)}${quantos(achados.length, "item")} ainda não ${achados.length === 1 ? "chegou" : "chegaram"}.${mostrando(achados.length)}`,
    linhas: cortar(
      achados.map((item) => ({
        chave: `c${item.itemId}`,
        texto: item.especificacao,
        detalhe: [
          item.situacao,
          item.previsao ? `${item.previsaoInformada ? "prevista" : "estimada"} para ${formatDate(item.previsao)}` : "sem previsão",
          item.diasAtraso && `${quantos(item.diasAtraso, "dia")} de atraso`,
          item.fornecedor,
        ].filter(Boolean).join(" · "),
        href: `/compras/${item.compraId}`,
      })),
    ),
    mais,
  };
};

type ItemComprado = { id: number; pedido_id: number; insumo_id: number; quantidade: number | string; quantidade_em: string | null; custo_unitario_estimado: number | string | null };
type CompraLida = { id: number; status: string | null; data_solicitacao: string | null; fornecedores: { nome: string | null } | { nome: string | null }[] | null };

const compras: Responder = async (supabase, { termo }) => {
  const titulo = `Compras anteriores${de(termo)}`;
  const mais = { rotulo: "Abrir as compras", href: "/compras" };
  if (!termo) return naoAchei(titulo, "Escreva o nome do insumo na pergunta. Ex.: quanto custou o último etanol?", mais);
  const insumos = await lerInsumos(supabase);
  if (insumos.error) return null;
  const { achados, exato } = procurar(insumos.data, termo, textosDoInsumo);
  const porId = new Map(achados.slice(0, 50).map((insumo) => [insumo.id, insumo]));
  const nenhuma = naoAchei(titulo, `Não achei compra de “${termo}”.`, mais);
  if (!porId.size) return nenhuma;
  const itens = await supabase
    .from("pedidos_compra_itens")
    .select("id, pedido_id, insumo_id, quantidade, quantidade_em, custo_unitario_estimado")
    .in("insumo_id", [...porId.keys()])
    .order("id", { ascending: false })
    .limit(60);
  if (itens.error) return null;
  const linhasLidas = (itens.data ?? []) as ItemComprado[];
  if (!linhasLidas.length) return nenhuma;
  const daCompra = await supabase.from("pedidos_compra").select("id, status, data_solicitacao, fornecedores(nome)").in("id", [...new Set(linhasLidas.map((item) => item.pedido_id))]);
  if (daCompra.error) return null;
  const comprasLidas = new Map(((daCompra.data ?? []) as unknown as CompraLida[]).map((compra) => [compra.id, compra]));
  const validas = linhasLidas
    .flatMap((item) => {
      const compra = comprasLidas.get(item.pedido_id);
      return compra && compra.status !== "cancelado" ? [{ item, compra }] : [];
    })
    .sort((a, b) => String(b.compra.data_solicitacao).localeCompare(String(a.compra.data_solicitacao)));
  if (!validas.length) return nenhuma;
  return {
    titulo,
    resumo: `${parecidos(exato, termo)}${quantos(validas.length, "compra")}, da mais recente para a mais antiga.${mostrando(validas.length)}`,
    linhas: cortar(
      validas.map(({ item, compra }) => ({
        chave: `p${item.id}`,
        texto: porId.get(item.insumo_id)?.especificacao ?? "Insumo",
        detalhe: [
          Number(item.custo_unitario_estimado) > 0 ? `${formatCurrency(Number(item.custo_unitario_estimado))} por ${item.quantidade_em === "embalagem" ? "embalagem" : "unidade"}` : "sem preço registrado",
          um(compra.fornecedores)?.nome,
          compra.data_solicitacao && formatDate(compra.data_solicitacao),
        ].filter(Boolean).join(" · "),
        href: `/compras/${compra.id}`,
      })),
    ),
    mais,
  };
};

type PedidoLido = {
  id: number;
  titulo: string | null;
  status: string;
  natureza: string | null;
  solicitante: string | null;
  criado_em: string;
  aprovacao_area_em: string | null;
  projetos: { nome: string | null } | { nome: string | null }[] | null;
  pedidos_internos_itens: { especificacao: string | null }[] | null;
  pedidos_internos_aprovacoes: { decisao: string | null }[] | null;
};

const pedidos: Responder = async (supabase, { termo, situacao }) => {
  const nome = { em_andamento: "Pedidos em andamento", encerrados: "Pedidos encerrados", todos: "Pedidos" }[situacao];
  const titulo = `${nome}${de(termo)}`;
  const mais = { rotulo: "Abrir os pedidos", href: "/pedido" };
  const lidos = await lerTudo<PedidoLido>((inicio, fim) =>
    supabase
      .from("pedidos_internos")
      .select("id, titulo, status, natureza, solicitante, criado_em, aprovacao_area_em, projetos(nome), pedidos_internos_itens(especificacao), pedidos_internos_aprovacoes(decisao)")
      .order("id", { ascending: false })
      .range(inicio, fim),
  );
  if (lidos.error) return null;
  const doPedido = lidos.data.filter(({ status }) => situacao === "todos" || STATUS_PEDIDO_ENCERRADO.includes(status) === (situacao === "encerrados"));
  const { achados, exato } = procurar(doPedido, termo, (pedido) => [
    pedido.titulo, pedido.solicitante, um(pedido.projetos)?.nome, pedidoInternoNumero(pedido.id), ...(pedido.pedidos_internos_itens ?? []).map((item) => item.especificacao),
  ]);
  if (!achados.length) return naoAchei(titulo, termo ? `Não achei pedido com “${termo}”.` : "Nenhum pedido nessa situação.", mais);
  return {
    titulo,
    resumo: `${parecidos(exato, termo)}${quantos(achados.length, "pedido")}.${mostrando(achados.length)}`,
    linhas: cortar(
      achados.map((pedido) => ({
        chave: `n${pedido.id}`,
        texto: `${pedidoInternoNumero(pedido.id)} ${pedido.titulo ?? ""}`.trim(),
        detalhe: [pedidoInternoSituacao(pedido, pedido.pedidos_internos_aprovacoes).label, pedido.solicitante, `desde ${formatDate(pedido.criado_em)}`].filter(Boolean).join(" · "),
        href: `/pedido/${pedido.id}`,
      })),
    ),
    mais,
  };
};

type ProjetoLido = { id: number; nome: string; status: string; data_fim: string | null };

const projetos: Responder = async (supabase, { termo }) => {
  const titulo = `Gasto dos projetos${de(termo)}`;
  const mais = { rotulo: "Abrir os projetos", href: "/projetos" };
  const leitura = novaLeitura("perguntas");
  const [lidos, dados] = await Promise.all([
    supabase.from("projetos").select("id, nome, status, data_fim").order("nome"),
    lerDadosDoPainel(supabase as unknown as Awaited<ReturnType<typeof createClient>>, leitura),
  ]);
  if (lidos.error || leitura.falhas.length) return null;
  const todos = (lidos.data ?? []) as ProjetoLido[];
  // sem nome na pergunta, só os que estão em andamento
  const { achados, exato } = procurar(termo ? todos : todos.filter((projeto) => projeto.status === "ativo"), termo, (projeto) => [projeto.nome]);
  if (!achados.length) return naoAchei(titulo, termo ? `Não achei projeto com “${termo}”.` : "Nenhum projeto em andamento.", mais);
  const numeros = numerosPorProjeto(dados.propostas, dados.lancamentos, dados.consumos);
  const linhas = achados
    .map((projeto) => ({ projeto, numero: numeros.get(projeto.id) ?? { custoPrevisto: 0, comprometido: 0 } }))
    .sort((a, b) => b.numero.comprometido - a.numero.comprometido)
    .map(({ projeto, numero }): LinhaResposta => {
      const uso = usoDoPrevisto(numero);
      const gasto = `${formatCurrency(numero.comprometido)} comprometidos`;
      return {
        chave: `j${projeto.id}`,
        texto: projeto.nome,
        detalhe: [
          uso === null ? `${gasto}, sem custo previsto` : `${gasto} de ${formatCurrency(numero.custoPrevisto)} previstos (${formatPercent(uso * 100, 0)})`,
          STATUS_PROJETO[projeto.status]?.label,
          projeto.data_fim && `até ${formatDate(projeto.data_fim)}`,
        ].filter(Boolean).join(" · "),
        href: `/projetos/${projeto.id}`,
      };
    });
  return { titulo, resumo: `${parecidos(exato, termo)}${quantos(achados.length, "projeto")}. Comprometido é o que está em pedidos e compras.${mostrando(achados.length)}`, linhas: cortar(linhas), mais };
};

const ajuda: Responder = async (_supabase, { secaoAjuda }) => {
  const achada = secaoDeAjuda(secaoAjuda);
  if (!achada) return null;
  const { topico, secao, indice } = achada;
  return {
    titulo: `${topico.titulo}: ${secao.titulo}`,
    resumo: "Da Ajuda do Kontrol.",
    linhas: secao.itens.map((item, i) => ({ chave: String(i), texto: item, detalhe: null, href: null })),
    mais: { rotulo: "Abrir na Ajuda", href: `${hrefAjuda(topico.id)}#${ancoraDaSecao(topico.id, indice)}` },
  };
};

const RESPONDER: Record<Assunto, Responder> = { saldo, validade, repor, a_caminho: aCaminho, compras, pedidos, projetos, ajuda };

/** Null quando o banco não respondeu: a tela avisa, nunca diz "nenhum". */
export function responder(supabase: SupabaseClient, pergunta: PerguntaLida, hoje: string): Promise<Resposta | null> {
  return RESPONDER[pergunta.assunto](supabase, pergunta, hoje);
}
