"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createClientUntyped } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/auth/roles";
import { pode } from "@/lib/auth/permissao-efetiva";
import { computarDemandaPlano } from "@/lib/costing/demanda";
import { unidadeEmEmbalagens } from "@/lib/estoque/tipo-embalagem";
import { falha, mensagemDoBanco, type EstadoAcao } from "@/lib/erros";
import { avisoDeLeitura, garantirLeitura } from "@/lib/supabase/conferir-leitura";
import type { FormState } from "./cadastros";
import { dataIsoEmDias } from "@/lib/formatters";
import { COMPRA_ACEITA_FORNECEDOR } from "@/lib/pedido/compra-do-pedido";
import { quantos } from "@/lib/plural";

const SEM_PERMISSAO: FormState = {
  ok: false,
  message: "Seu perfil não tem permissão para esta ação. Peça ao administrador para liberar em Usuários.",
};
const MSG_VALIDADE_CRITICO = "Validade é obrigatória para receber insumo crítico.";
const MSG_INSUMO_INATIVO = "Insumo inativo. Reative o cadastro para iniciar uma nova operação.";
const UUID_RECEBIMENTO = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function leadTimeEfetivo(
  leadTimeInsumo: unknown,
  prazoFornecedor: unknown,
): number | null {
  const lead = Number(leadTimeInsumo);
  if (Number.isFinite(lead) && lead > 0) return lead;
  const prazo = Number(prazoFornecedor);
  return Number.isFinite(prazo) && prazo > 0 ? prazo : null;
}

function dataPrevistaPorPrazo(prazoDias: number | null): string | null {
  if (!(prazoDias && prazoDias > 0)) return null;
  return dataIsoEmDias(prazoDias);
}

export async function gerarRascunhosReposicao(_prev: FormState): Promise<FormState> {
  void _prev;
  if (!(await pode("compras.solicitar"))) return SEM_PERMISSAO;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("gerar_reposicao_automatica");
  if (error) return { ok: false, message: mensagemDoBanco(error) };

  const resultado = data as {
    pedidos_criados?: number;
    itens_criados?: number;
    notificacoes_criadas?: number;
  } | null;
  revalidatePath("/compras");
  revalidatePath("/suprimentos");
  revalidatePath("/estoque");
  revalidatePath("/estoque/situacao");
  revalidatePath("/notificacoes");
  revalidatePath("/");
  return {
    ok: true,
    message: `Gerados: ${quantos(resultado?.pedidos_criados ?? 0, "rascunho")}, ${quantos(resultado?.itens_criados ?? 0, "item", "itens")} de reposição e ${quantos(resultado?.notificacoes_criadas ?? 0, "aviso")}.`,
  };
}

/**
 * 2.3 — Falta do plano → pedido interno. A falta operacional nasce como
 * demanda rastreável do laboratório/campo; a formalização em compra acontece
 * depois da aprovação do coordenador. A RPC é transacional e desconta o que já
 * está pedido para o plano (dois cliques não geram dois pedidos).
 */
export async function comprarFaltasDoPlano(_prev: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const planId = Number(formData.get("planejamento_id"));
  if (!planId) return falha("Planejamento não informado.");
  if (!(await pode("pedido.criar"))) {
    return falha("Seu perfil não tem permissão para criar pedido. Peça ao administrador para liberar em Usuários.");
  }
  const supabase = await createClientUntyped();

  let demanda: Awaited<ReturnType<typeof computarDemandaPlano>>;
  try {
    demanda = await computarDemandaPlano(supabase, planId);
  } catch (error) {
    return falha(error instanceof Error ? error.message : "Não foi possível calcular as faltas do plano.");
  }
  const faltas = demanda.filter((d) => d.falta > 0);
  if (faltas.length === 0) return falha("Este plano não tem faltas para comprar.");

  const { data: insumos, error: insumosError } = await supabase
    .from("insumos")
    .select("id, ativo, custo_unitario, tipo_embalagem, fornecedores!insumos_fornecedor_id_fkey(nome)")
    .in("id", faltas.map((f) => f.insumo_id));
  const infoMap = new Map((insumos ?? []).map((i) => [i.id, i]));
  const semInsumos = avisoDeLeitura("o cadastro dos insumos em falta", { error: insumosError });
  if (semInsumos) return falha(semInsumos);
  if (faltas.some((f) => infoMap.get(f.insumo_id)?.ativo !== true)) return falha(MSG_INSUMO_INATIVO);

  const itens = faltas.map((f) => {
    const info = infoMap.get(f.insumo_id) as {
      custo_unitario?: number | null;
      tipo_embalagem?: string | null;
      fornecedores?: { nome: string | null } | { nome: string | null }[] | null;
    } | undefined;
    const fornecedor = Array.isArray(info?.fornecedores)
      ? info?.fornecedores[0]?.nome
      : info?.fornecedores?.nome;
    const quantidadePedido = f.quantidadeCompra > 0 ? f.quantidadeCompra : f.falta;
    const minimoCompra = f.quantidadeMinimaCompra ?? f.quantidadeEmbalagem;
    const unidade = f.unidade ?? "";
    const regraCompra = minimoCompra
      ? ` Pedido ajustado para ${quantidadePedido} ${unidade} pela quantidade mínima/múltiplo de compra de ${minimoCompra} ${unidade}.`
      : "";
    const custoUnidade = f.custoUnitario ?? info?.custo_unitario ?? null;
    // Compra em embalagens fechadas (unidade oficial do estoque): a falta vem na
    // unidade física e é arredondada para embalagens inteiras (pacote, caixa, frasco...).
    const conteudo = f.quantidadeEmbalagem && f.quantidadeEmbalagem > 0 ? f.quantidadeEmbalagem : null;
    const frascos = conteudo ? Math.ceil(quantidadePedido / conteudo) : null;
    return {
      insumo_id: f.insumo_id,
      especificacao: f.especificacao,
      quantidade: frascos ?? quantidadePedido,
      unidade: frascos ? unidadeEmEmbalagens(info?.tipo_embalagem, conteudo, unidade) : f.unidade,
      quantidade_em: frascos ? "embalagem" : "unidade",
      conteudo_embalagem: conteudo,
      orcamento_previo: custoUnidade == null ? null : frascos && conteudo ? custoUnidade * conteudo : custoUnidade,
      fornecedor_sugerido: fornecedor ?? null,
      observacao: `Falta operacional gerada pelo planejamento #${planId}: falta de ${f.falta} ${unidade}.${regraCompra}`,
    };
  });

  const { data, error } = await supabase.rpc("criar_pedido_faltas_planejamento", {
    p_planejamento_id: planId,
    p_itens: itens,
  });
  if (error) return falha(mensagemDoBanco(error));
  const pedidoId = Number((data as { pedido_id?: number } | null)?.pedido_id);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
    return falha("Não foi possível criar o pedido para as faltas do planejamento.");
  }

  revalidatePath("/pedido");
  revalidatePath(`/planejamento/${planId}`);
  revalidatePath("/suprimentos");
  redirect(`/pedido/${pedidoId}`);
}

export async function adicionarItemPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedido_id = Number(formData.get("pedido_id"));
  const insumo_id = Number(formData.get("insumo_id"));
  const quantidade = Number(formData.get("quantidade"));
  const custo = formData.get("custo_unitario_estimado")
    ? Number(formData.get("custo_unitario_estimado"))
    : null;
  if (!pedido_id || !insumo_id || !(quantidade > 0)) {
    return { ok: false, message: "Escolha o insumo e informe uma quantidade maior que zero." };
  }
  const supabase = await createClient();
  // Compra em embalagens fechadas: com embalagem cadastrada, a quantidade digitada
  // é de embalagens e o conteúdo de cada uma vem do cadastro (ajustável na chegada).
  const { data: insumoRaw, error: insumoError } = await supabase
    .from("insumos")
    .select("quantidade_embalagem, ativo")
    .eq("id", insumo_id)
    .maybeSingle();
  const insumo = insumoRaw as { quantidade_embalagem: number | null; ativo: boolean } | null;
  const semInsumo = avisoDeLeitura("o cadastro deste insumo", { error: insumoError });
  if (semInsumo) return { ok: false, message: semInsumo };
  if (insumo?.ativo !== true) return { ok: false, message: MSG_INSUMO_INATIVO };
  const conteudo = Number(insumo?.quantidade_embalagem) > 0 ? Number(insumo?.quantidade_embalagem) : null;
  if (conteudo && !Number.isInteger(quantidade)) {
    return { ok: false, message: "Informe a quantidade em embalagens inteiras." };
  }
  const { error } = await supabase.from("pedidos_compra_itens").insert({
    pedido_id,
    insumo_id,
    quantidade,
    custo_unitario_estimado: custo,
    quantidade_em: conteudo ? "embalagem" : "unidade",
    conteudo_embalagem: conteudo,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível adicionar o item.") };
  revalidatePath(`/compras/${pedido_id}`);
  return { ok: true, message: "Item adicionado." };
}

export async function removerItemPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = Number(formData.get("item_id"));
  const pedido_id = Number(formData.get("pedido_id"));
  if (!id || !pedido_id) return { ok: false, message: "Item não informado." };
  const supabase = await createClient();
  // O item só sai da compra informada, e o sucesso só é dito quando uma linha saiu de fato.
  const { data, error } = await supabase
    .from("pedidos_compra_itens")
    .delete()
    .eq("id", id)
    .eq("pedido_id", pedido_id)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível remover o item.") };
  revalidatePath(`/compras/${pedido_id}`);
  if ((data ?? []).length === 0) {
    return {
      ok: false,
      message:
        "Nada foi removido: o item já não está nesta compra, a compra saiu de solicitada ou você não tem permissão para alterá-la. A tela foi atualizada.",
    };
  }
  return { ok: true, message: "Item removido." };
}

/**
 * Define o fornecedor de uma compra. A formalização do pedido interno cria a
 * compra sem fornecedor; sem ele a impressão sai incompleta.
 *
 * Enquanto a compra está solicitada, vale a escolha de quem edita (a RLS da
 * 0127 restringe a alteração a `solicitado` para quem só solicita). Depois
 * disso só se preenche o que ficou em branco: o orçamento escolhido tinha só o
 * nome digitado, e a compra foi aprovada junto com o pedido sem fornecedor
 * (compra única na tela, 17/11/2026). Nunca troca o fornecedor de uma compra
 * já aprovada, e preencher exige "Aprovar compras".
 */
export async function definirFornecedorCompra(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_id"));
  const fornecedorId = Number(formData.get("fornecedor_id"));
  // o painel "Compra" do pedido manda o pedido de origem para a tela dele se atualizar
  const pedidoInternoId = Number(formData.get("pedido_interno_id") ?? 0);
  if (!(pedidoId > 0)) return { ok: false, message: "Compra não informada." };
  if (!(fornecedorId > 0)) return { ok: false, message: "Escolha o fornecedor." };
  const [podeSolicitar, podeAprovar] = await Promise.all([pode("compras.solicitar"), pode("compras.aprovar")]);
  if (!podeSolicitar && !podeAprovar) return SEM_PERMISSAO;
  const supabase = await createClient();
  const solicitada = await supabase
    .from("pedidos_compra")
    .update({ fornecedor_id: fornecedorId })
    .eq("id", pedidoId)
    .eq("status", "solicitado")
    .select("id");
  if (solicitada.error) {
    return { ok: false, message: mensagemDoBanco(solicitada.error, "Não foi possível definir o fornecedor.") };
  }
  let gravou = (solicitada.data ?? []).length > 0;
  if (!gravou && podeAprovar) {
    const emBranco = await supabase
      .from("pedidos_compra")
      .update({ fornecedor_id: fornecedorId })
      .eq("id", pedidoId)
      .is("fornecedor_id", null)
      .in("status", COMPRA_ACEITA_FORNECEDOR.filter((status) => status !== "solicitado"))
      .select("id");
    if (emBranco.error) {
      return { ok: false, message: mensagemDoBanco(emBranco.error, "Não foi possível definir o fornecedor.") };
    }
    gravou = (emBranco.data ?? []).length > 0;
  }
  if (!gravou) {
    return {
      ok: false,
      message: podeAprovar
        ? "O fornecedor só muda enquanto a compra está solicitada. Depois disso só é possível preencher o que ficou em branco."
        : "Só é possível definir o fornecedor enquanto a compra está solicitada.",
    };
  }
  revalidatePath(`/compras/${pedidoId}`);
  revalidatePath(`/compras/${pedidoId}/imprimir`);
  revalidatePath("/compras");
  if (pedidoInternoId > 0) revalidatePath(`/pedido/${pedidoInternoId}`);
  return { ok: true, message: "Fornecedor definido." };
}

function revalidarPedidoCompra(pedidoId: number) {
  revalidatePath(`/compras/${pedidoId}`);
  revalidatePath("/compras");
  revalidatePath("/recebimento");
  revalidatePath("/suprimentos");
}

type ClienteServidor = Awaited<ReturnType<typeof createClient>>;

/** Maior prazo de entrega do fornecedor entre os itens da compra (sem itens: fornecedor do cabeçalho). */
async function prazoFornecedorDaCompra(supabase: ClienteServidor, pedido_id: number): Promise<number | null> {
  const [respostaPedido, respostaItens] = await Promise.all([
    supabase
      .from("pedidos_compra")
      .select("fornecedor_id, fornecedores(prazo_medio_dias)")
      .eq("id", pedido_id)
      .single(),
    supabase
      .from("pedidos_compra_itens")
      .select("insumos(lead_time_dias, fornecedores!insumos_fornecedor_id_fkey(prazo_medio_dias))")
      .eq("pedido_id", pedido_id),
  ]);
  garantirLeitura("o prazo de entrega do fornecedor", respostaPedido, respostaItens);
  const ped = respostaPedido.data;
  const itens = respostaItens.data;

  const prazosItens = (itens ?? [])
    .map((item) => {
      const insumo = item.insumos as unknown as {
        lead_time_dias: number | null;
        fornecedores: { prazo_medio_dias: number | null } | null;
      } | null;
      return leadTimeEfetivo(
        insumo?.lead_time_dias,
        insumo?.fornecedores?.prazo_medio_dias,
      );
    })
    .filter((prazo): prazo is number => prazo != null);

  const prazoFornecedorPedido = (ped?.fornecedores as unknown as { prazo_medio_dias: number | null } | null)
    ?.prazo_medio_dias;
  return prazosItens.length > 0
    ? Math.max(...prazosItens)
    : leadTimeEfetivo(null, prazoFornecedorPedido);
}

/** Tramitação na universidade/Fundação até o pedido chegar ao fornecedor (Parâmetros, 0130). */
async function prazoTramitacaoDias(supabase: ClienteServidor): Promise<number> {
  const parametro = await supabase
    .from("parametros")
    .select("valor")
    .eq("chave", "prazo_tramitacao_compra_dias")
    .maybeSingle();
  garantirLeitura("o prazo de tramitação da compra", parametro);
  const dias = Number(parametro.data?.valor);
  return Number.isFinite(dias) && dias > 0 ? dias : 0;
}

export async function aprovarPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("compras.aprovar"))) return SEM_PERMISSAO;
  const pedido_id = Number(formData.get("pedido_id"));
  const supabase = await createClient();

  // A aprovação vem antes da tramitação na universidade: a previsão soma a
  // tramitação ao prazo do fornecedor, como a previsão de reposição (0132).
  let prevista: string | null;
  try {
    const [prazoFornecedor, tramitacao] = await Promise.all([
      prazoFornecedorDaCompra(supabase, pedido_id),
      prazoTramitacaoDias(supabase),
    ]);
    prevista = dataPrevistaPorPrazo((prazoFornecedor ?? 0) + tramitacao);
  } catch (erro) {
    return { ok: false, message: mensagemDoBanco(erro) };
  }

  const { error } = await supabase.rpc("transicionar_pedido_compra", {
    p_pedido_id: pedido_id,
    p_status_destino: "aprovado",
    p_observacao: "Aprovação administrativa da compra.",
    p_data_prevista_entrega: prevista ?? undefined,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidarPedidoCompra(pedido_id);
  return { ok: true, message: "Pedido aprovado." };
}

export async function marcarEnviado(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("compras.aprovar"))) return SEM_PERMISSAO;
  const pedido_id = Number(formData.get("pedido_id"));
  const supabase = await createClient();
  // Saiu para o fornecedor: a tramitação acabou e a previsão passa a ser hoje +
  // prazo do fornecedor (0132). Sem prazo cadastrado, fica a data da aprovação.
  let prevista: string | null;
  try {
    prevista = dataPrevistaPorPrazo(await prazoFornecedorDaCompra(supabase, pedido_id));
  } catch (erro) {
    return { ok: false, message: mensagemDoBanco(erro) };
  }
  const { error } = await supabase.rpc("transicionar_pedido_compra", {
    p_pedido_id: pedido_id,
    p_status_destino: "enviado",
    p_observacao: "Pedido enviado ao fornecedor.",
    p_data_prevista_entrega: prevista ?? undefined,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidarPedidoCompra(pedido_id);
  return { ok: true, message: "Pedido marcado como enviado." };
}

export async function cancelarPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("compras.cancelar"))) return SEM_PERMISSAO;
  const pedido_id = Number(formData.get("pedido_id"));
  const motivo = String(formData.get("motivo") ?? "").trim();
  if (motivo.length < 3) return { ok: false, message: "Informe o motivo do cancelamento." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("transicionar_pedido_compra", {
    p_pedido_id: pedido_id,
    p_status_destino: "cancelado",
    p_observacao: `Compra cancelada: ${motivo}`,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidarPedidoCompra(pedido_id);
  return { ok: true, message: "Compra cancelada." };
}

const DESTINOS_PENDENCIA = ["nova_compra", "desistencia", "atendido_outra_forma"] as const;

/**
 * Encerra uma compra recebida em parte dando destino ao que faltou (0130):
 * nova compra (criada na hora, ligada a esta), desistência ou atendido de
 * outra forma. A quantidade não atendida fica gravada em cada item.
 */
export async function encerrarPedidoComPendencia(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await pode("compras.aprovar"))) return SEM_PERMISSAO;
  const pedido_id = Number(formData.get("pedido_id"));
  const destino = String(formData.get("destino") ?? "");
  const motivo = String(formData.get("motivo") ?? "").trim();
  if (!DESTINOS_PENDENCIA.includes(destino as (typeof DESTINOS_PENDENCIA)[number])) {
    return { ok: false, message: "Escolha o destino do que faltou." };
  }
  if (motivo.length < 3) return { ok: false, message: "Explique o motivo (pelo menos 3 letras)." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("encerrar_compra_com_pendencia", {
    p_pedido_id: pedido_id,
    p_destino: destino,
    p_motivo: motivo,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidarPedidoCompra(pedido_id);
  const novaCompra = Number((data as { nova_compra_id?: number | null } | null)?.nova_compra_id ?? 0);
  if (novaCompra) {
    revalidarPedidoCompra(novaCompra);
    return {
      ok: true,
      message: `Compra encerrada. O que faltou virou a compra #${novaCompra}, que aguarda aprovação.`,
    };
  }
  return { ok: true, message: "Compra encerrada. O que faltou ficou registrado com o destino escolhido." };
}

/** Recebe um item do pedido: cria o lote já disponível no estoque e vincula. */
export async function receberItemPedido(formData: FormData): Promise<FormState> {
  if (!(await pode("compras.receber"))) return SEM_PERMISSAO;
  const pedido_id = Number(formData.get("pedido_id"));
  const item_id = Number(formData.get("item_id"));
  const operacaoId = String(formData.get("operacao_id") ?? "").trim();
  if (!UUID_RECEBIMENTO.test(operacaoId)) {
    return { ok: false, message: "Identificador da operação de recebimento inválido." };
  }
  const validade = (formData.get("validade") as string) || null;
  const codigo = (formData.get("codigo") as string) || null;
  const quantidadeRecebida = formData.get("quantidade_recebida")
    ? Number(formData.get("quantidade_recebida"))
    : null;
  const supabase = await createClient();
  const u = await usuarioAtual();
  const responsavel = u?.nome ?? u?.email ?? null;

  const respostaItem = await supabase
    .from("pedidos_compra_itens")
    .select("insumos(categoria_compra), pedidos_internos_itens(pedido_interno_id)")
    .eq("id", item_id)
    .eq("pedido_id", pedido_id)
    .single();
  // sem o cadastro do insumo não dá para saber se a validade é obrigatória
  const semItem = avisoDeLeitura("o item desta compra", respostaItem);
  if (semItem) return { ok: false, message: semItem };
  const item = respostaItem.data;
  const insumo = item?.insumos as { categoria_compra: string | null } | null | undefined;
  const pedidoDeOrigem = (item?.pedidos_internos_itens as { pedido_interno_id: number | null } | null | undefined)
    ?.pedido_interno_id;
  if (insumo?.categoria_compra === "critico" && !validade) {
    return { ok: false, message: MSG_VALIDADE_CRITICO };
  }

  // Frasco com volume diferente do cadastro e local de guarda: valem só para
  // esta entrega (lote e livro); o item da compra não muda (EST2-6/CAD2-8).
  const conteudoInformado = Number(formData.get("conteudo_embalagem"));
  const localInformado = Number(formData.get("local_id"));

  const { error } = await supabase.rpc("receber_item_pedido_compra", {
    p_pedido_id: pedido_id,
    p_item_id: item_id,
    p_operacao_id: operacaoId,
    p_quantidade: quantidadeRecebida ?? undefined,
    p_validade: validade ?? undefined,
    p_codigo: codigo ?? undefined,
    p_responsavel: responsavel ?? undefined,
    p_conteudo_embalagem: conteudoInformado > 0 ? conteudoInformado : undefined,
    p_local_id: Number.isInteger(localInformado) && localInformado > 0 ? localInformado : undefined,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };

  revalidatePath(`/compras/${pedido_id}`);
  revalidatePath("/compras");
  revalidatePath("/recebimento");
  revalidatePath("/suprimentos");
  revalidatePath("/estoque");
  // a chegada pela compra atualiza o item do pedido de origem (0127)
  if (pedidoDeOrigem) {
    revalidatePath(`/pedido/${pedidoDeOrigem}`);
    revalidatePath("/pedido");
  }
  return {
    ok: true,
    message: "Chegada registrada. O lote já está disponível no estoque.",
  };
}
