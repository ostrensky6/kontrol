"use server";

import { STATUS_DE_AJUSTE } from "@/lib/pedido/reenvio";
import { falha, mensagemDoBanco, sucesso, type EstadoAcao } from "@/lib/erros";
import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import { conferirEscrita, semLinhasAfetadas } from "@/lib/supabase/escrita";
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createClientUntyped } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/auth/roles";
import { pode } from "@/lib/auth/permissao-efetiva";
import { registrarEvento } from "./eventos";
import { enviarAvisosDoPedidoAgora } from "@/lib/notifications/envio-imediato";
import { naturezaValida, objetivoValido } from "@/lib/pedido/natureza";
import { lerAprovadores, travaDoEnvio, usuarioDecide } from "@/lib/pedido/aprovadores";
import { recusaDoFechamento } from "@/lib/pedido/fechamento";
import { pedidoDoFluxoNovo } from "@/lib/pedido/status";
import { lerPendenciaPagamento } from "@/lib/pedido/pagamento";
import { ehUrgente, faltaJustificativaUrgencia } from "@/lib/pedido/ciclo";
import { CAMPOS_ITEM_NOVO_PEDIDO, faltaNosItens, lerItensNovoPedido } from "@/lib/pedido/itens-novo-pedido";
import { lerOrcamentos, motivoSemAprovacaoFinal, motivoSemCotacoesRecebidas, resumirOrcamentos } from "@/lib/pedido/orcamentos";
import type { FormState } from "./cadastros";
import { projetoVerbaDoFormulario } from "@/lib/pedido/projeto-verba";
import { dataIsoEmDias, hojeIso } from "@/lib/formatters";
import {
  TIPOS_DOCUMENTO_FISCAL,
  lerDocumentosNovoPedido,
  motivoArquivosRecusados,
  motivoTipoForaDaEtapa,
} from "@/lib/pedido/anexos";
import { quantos } from "@/lib/plural";

const SEM_PERMISSAO: FormState = {
  ok: false,
  message: "Seu perfil não tem permissão para esta etapa. Peça ao administrador para liberar em Usuários.",
};
const BUCKET_ANEXOS_PEDIDOS = "pedidos-internos-anexos";

function nomeArquivoSeguro(nome: string) {
  const normalizado = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return normalizado.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "documento";
}

function texto(formData: FormData, campo: string) {
  return String(formData.get(campo) ?? "").trim() || null;
}

function numero(formData: FormData, campo: string) {
  const valor = formData.get(campo);
  if (valor == null || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function comentarioObrigatorio(formData: FormData) {
  const observacao = texto(formData, "observacao");
  if (!observacao) return { ok: false as const, message: "Informe o motivo/comentário para esta decisão." };
  return { ok: true as const, observacao };
}

function hojeData() {
  return hojeIso();
}

function adicionarDiasData(dias: number | null) {
  if (!(dias && dias > 0)) return null;
  return dataIsoEmDias(dias);
}

function erroSchemaCache(error: { message?: string; code?: string } | null | undefined) {
  return Boolean(
    error &&
      (error.code === "PGRST204" ||
        error.message?.includes("schema cache") ||
        error.message?.includes("Could not find the")),
  );
}

function normalizarCoordenadorProjeto(projeto: {
  coordenador?: string | null;
  coordenador_nome?: string | null;
  coordenador_email?: string | null;
} | null | undefined) {
  const email = projeto?.coordenador_email ?? (String(projeto?.coordenador ?? "").includes("@") ? projeto?.coordenador : null) ?? null;
  return {
    nome: projeto?.coordenador_nome ?? projeto?.coordenador ?? email ?? null,
    email,
  };
}

async function resolverCoordenadorProjeto(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  projetoId: number | null,
) {
  if (!projetoId) return { nome: null as string | null, email: null as string | null };

  const { data, error } = await supabase
    .from("projetos")
    .select("coordenador, coordenador_nome, coordenador_email, coordenador_id")
    .eq("id", projetoId)
    .single();
  // D3 (0136): o coordenador cadastrado como usuário vale sobre os campos de texto antigos
  const coordenadorId = (data as { coordenador_id?: string | null } | null)?.coordenador_id;
  if (!error && coordenadorId) {
    // leitura-sem-aviso: sem o perfil valem os campos de texto do projeto, logo abaixo
    const { data: perfil } = await supabase.from("perfis").select("nome, email").eq("id", coordenadorId).maybeSingle();
    if (perfil) return { nome: perfil.nome ?? perfil.email ?? null, email: perfil.email ?? null };
  }
  if (erroSchemaCache(error)) {
    const { data: legado, error: legadoError } = await supabase
      .from("projetos")
      .select("coordenador")
      .eq("id", projetoId)
      .single();
    if (legadoError) return { nome: null, email: null };
    return normalizarCoordenadorProjeto(legado);
  }

  if (error) return { nome: null, email: null };
  return normalizarCoordenadorProjeto(data);
}

async function coordenadorProjeto(pedidoId: number) {
  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("pedidos_internos")
    .select("projeto_id")
    .eq("id", pedidoId)
    .single();
  if (error || !data?.projeto_id) {
    return { projetoId: null, nome: null, email: null };
  }
  const coordenador = await resolverCoordenadorProjeto(supabase, Number(data.projeto_id));
  return {
    projetoId: data?.projeto_id as number | null | undefined,
    nome: coordenador.nome,
    email: coordenador.email,
  };
}

async function podeAprovarComoCoordenadorProjeto(pedidoId: number) {
  const u = await usuarioAtual();
  if (!u) return { ok: false as const, message: "Usuário não autenticado." };
  const coord = await coordenadorProjeto(pedidoId);
  const usuarioEmail = u.email?.toLowerCase() ?? null;
  const coordEmail = coord.email?.toLowerCase() ?? null;
  const emailConfere = Boolean(coordEmail && usuarioEmail && coordEmail === usuarioEmail);
  // A aprovação exige a permissão (o banco também exige, 0124). Ser o
  // coordenador do projeto só fica registrado; não substitui a permissão.
  if (!(await pode("pedido.aprovar"))) {
    return {
      ok: false as const,
      message: "Sem permissão: peça ao administrador a permissão “Aprovar pedidos” em Usuários.",
    };
  }

  return {
    ok: true as const,
    usuario: u,
    coordenadorNome: coord.nome,
    coordenadorEmail: coord.email,
    diferenteDoCoordenador: Boolean(coordEmail && !emailConfere),
  };
}

/**
 * Exigências do item (0168): características indispensáveis, marca exigida por
 * protocolo (com justificativa), exclusividade e outros fornecedores. Exigência
 * técnica e exclusividade ficam em campos separados de propósito.
 */
function camposExigenciaItem(formData: FormData) {
  return {
    caracteristicas: texto(formData, "caracteristicas")?.slice(0, 2000) ?? null,
    exigencia_tecnica: texto(formData, "exigencia_tecnica")?.slice(0, 2000) ?? null,
    exclusividade: texto(formData, "exclusividade")?.slice(0, 2000) ?? null,
    outros_fornecedores: texto(formData, "outros_fornecedores")?.slice(0, 1000) ?? null,
  };
}

const STATUS_ITENS_LIVRES = ["rascunho", "ajuste_solicitante", "ajuste_compras"];
// 0188: na ordem nova, até a aprovação financeira (que confere os itens novos cadastrados)
const STATUS_ITENS_VALIDACAO = ["em_validacao", "validado", "aguardando_area", "aguardando_financeiro"];

const ITENS_FECHADOS =
  "Nesta etapa os itens não mudam. Depois da formalização, devolva o pedido para ajuste antes de alterar a lista.";

/**
 * Itens mudam em rascunho/ajuste (quem cria pedidos) e, antes da
 * formalização, também na validação (quem aprova). Depois de formalizado, o
 * pedido precisa voltar para ajuste: a compra formal acompanha a lista.
 */
async function podeMexerItens(status: string) {
  if (STATUS_ITENS_LIVRES.includes(status)) return true;
  if (STATUS_ITENS_VALIDACAO.includes(status)) return pode("pedido.aprovar");
  return false;
}

async function mudarStatus({
  pedidoId,
  para,
  permitidoDe,
  observacao,
  etapa,
  decisao = "aprovado",
  dados = {},
}: {
  pedidoId: number;
  para: string;
  permitidoDe?: string[];
  observacao?: string | null;
  etapa?: string;
  decisao?: "aprovado" | "reprovado" | "devolvido" | "registrado";
  /** dados da etapa que a RPC grava (aprovador, instituição, protocolo…); datas vêm do banco */
  dados?: Record<string, string | boolean | null>;
}) {
  const supabase = await createClient();
  void permitidoDe;
  // Transição e dados da etapa (datas, aprovador, modalidade) gravados juntos
  // pela RPC; o app não atualiza a tabela direto.
  const { error } = await supabase.rpc("registrar_etapa_pedido_interno", {
    p_pedido_id: pedidoId,
    p_status_destino: para,
    p_etapa: etapa ?? para,
    p_decisao: decisao,
    p_observacao: observacao ?? undefined,
    p_dados: dados as never,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Etapa atualizada." };
}

/**
 * "Novo pedido" (relatório de ajustes de Compras de 17/11/2026):
 * - os itens entram no próprio formulário e "Enviar para aprovação" grava o
 *   pedido, os itens e já envia (ajuste 4); "Guardar rascunho" fica para quem
 *   quer terminar depois;
 * - quem pede não define a urgência (ajuste 2): o pedido nasce Normal e o banco
 *   recusa outra coisa (0183);
 * - a fonte do recurso é do administrativo (ajuste 3): o formulário não a pede.
 *
 * Se o pedido for gravado e o envio não sair (projeto sem coordenador, por
 * exemplo), ele fica como rascunho e a pessoa cai nele com o aviso, em vez de
 * perder o que preencheu.
 */
export async function criarPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const u = await usuarioAtual();
  const enviar = texto(formData, "acao") === "enviar";
  const tituloInformado = texto(formData, "titulo");
  const titulo = tituloInformado ?? "Pedido sem título";
  const projeto_id = numero(formData, "projeto_id");
  const data_necessidade = texto(formData, "data_necessidade");
  const justificativa = texto(formData, "justificativa");
  const tipo_demanda = texto(formData, "tipo_demanda") ?? "laboratorio";
  const natureza = naturezaValida(texto(formData, "natureza"));
  // 0169: laboratório ou área (a coordenação dele aprova material de consumo de laboratório)
  const area_id = numero(formData, "area_id");
  const objetivo = objetivoValido(texto(formData, "objetivo"));

  const lidos = lerItensNovoPedido(
    texto(formData, "itens_json"),
    Object.fromEntries(CAMPOS_ITEM_NOVO_PEDIDO.map((campo) => [campo, formData.get(campo)])),
  );
  if (lidos.erro) return { ok: false, message: lidos.erro };
  if (enviar) {
    // as mesmas exigências do "Conferir e enviar" do pedido, antes de gravar qualquer coisa
    if (!tituloInformado) return { ok: false, message: "Informe o título do pedido." };
    if (!natureza) return { ok: false, message: "Escolha o tipo de material ou despesa." };
    if (!objetivo) return { ok: false, message: "Escolha o objetivo do pedido." };
    // 0188: o laboratório ou o campo é a primeira aprovação de todo pedido
    if (!area_id) return { ok: false, message: "Escolha o laboratório ou o campo: é a primeira aprovação do pedido." };
    if (!justificativa) return { ok: false, message: "Escreva a justificativa técnica antes de enviar para aprovação." };
  }
  const faltaItens = faltaNosItens(lidos.itens, enviar);
  if (faltaItens) return { ok: false, message: faltaItens };
  // ajuste de 19/11/2026: orçamento prévio e termo de referência entram com o pedido
  // (tipo, título, arquivo, link e observação, como em "Registrar documento").
  // 0189 (relatório da Rafaela, 28/11/2026): os 3 orçamentos de fornecedores
  // não vão mais no pedido; entram na cotação, depois das três aprovações (0190).
  const documentos = lerDocumentosNovoPedido(formData);
  const arquivosRecusados = motivoArquivosRecusados(
    documentos.flatMap((documento) => (documento.arquivo ? [documento.arquivo] : [])),
  );
  if (arquivosRecusados) return { ok: false, message: arquivosRecusados };

  const supabase = await createClientUntyped();
  let coordenador_projeto_nome: string | null = null;
  let coordenador_projeto_email: string | null = null;

  if (projeto_id) {
    const coordenador = await resolverCoordenadorProjeto(supabase, projeto_id);
    coordenador_projeto_nome = coordenador.nome;
    coordenador_projeto_email = coordenador.email;
  }

  const payload = {
    titulo,
    projeto_id,
    tipo_demanda,
    natureza,
    objetivo,
    area_id,
    coordenador_projeto_nome,
    coordenador_projeto_email,
    data_necessidade,
    justificativa,
    solicitante: u?.email ?? null,
  };
  let { data, error } = await supabase
    .from("pedidos_internos")
    .insert(payload)
    .select("id")
    .single();
  if (erroSchemaCache(error)) {
    const legado = {
      titulo,
      projeto_id,
      data_necessidade,
      justificativa,
      solicitante: u?.email ?? null,
    };
    const retry = await supabase.from("pedidos_internos").insert(legado).select("id").single();
    data = retry.data;
    error = retry.error;
  }
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível criar o pedido.") };
  if (!data) return { ok: false, message: "Não foi possível criar o pedido." };
  const pedidoId = Number(data.id);
  await registrarEvento("pedido_interno", pedidoId, null, "rascunho", "Pedido registrado.");

  // Daqui em diante o pedido existe: o que falhar vira aviso no próprio pedido,
  // nunca uma segunda tentativa que criaria outro pedido igual.
  let aviso: "itens" | "documentos" | "envio" | null = null;
  if (lidos.itens.length > 0) {
    const { data: gravados, error: erroItens } = await supabase
      .from("pedidos_internos_itens")
      .insert(lidos.itens.map((item) => ({ pedido_interno_id: pedidoId, ...item })))
      .select("id");
    if (erroItens || (gravados ?? []).length !== lidos.itens.length) aviso = "itens";
  }
  // os documentos vão antes do envio: se um não gravou, o pedido fica como rascunho para registrá-lo
  for (const documento of documentos) {
    const erro = await gravarAnexoPedido(supabase, {
      pedidoId,
      etapa: "rascunho",
      ...documento,
      usuario: u?.email ?? null,
    });
    if (erro && !aviso) aviso = "documentos";
  }
  // 0188: pedido da ordem nova é enviado pelo banco (enviar_pedido_interno)
  let fluxoNovo = false;
  if (enviar && !aviso) {
    const ordem = await supabase.from("pedidos_internos").select("fluxo").eq("id", pedidoId).single();
    // sem saber a ordem o pedido fica guardado como rascunho, com o aviso de que não foi enviado
    if (avisoDeLeitura("a ordem de aprovações do pedido", ordem)) aviso = "envio";
    fluxoNovo = pedidoDoFluxoNovo(ordem.data as { fluxo?: number | null } | null);
  }
  if (enviar && !aviso && fluxoNovo) {
    const envio = await enviarPedidoFluxoNovo(pedidoId, null);
    if (!envio.ok) aviso = "envio";
  } else if (enviar && !aviso) {
    // O banco também trava (0169); a mensagem fica no quadro "Conferir e enviar" do pedido.
    // 0184: quem conduz a compra inteira envia mesmo sem coordenador indicado
    const trava = (await pode("compras.conduzir")) ? null : travaDoEnvio(await lerAprovadores(supabase as never, pedidoId));
    const envio = trava
      ? { ok: false }
      : await mudarStatus({ pedidoId, para: "em_validacao", etapa: "Lista de materiais", decisao: "registrado" });
    if (!envio.ok) aviso = "envio";
  }
  revalidatePath("/pedido");
  redirect(aviso ? `/pedido/${pedidoId}?aviso=${aviso}` : `/pedido/${pedidoId}`);
}

type PedidoReposicaoState = FormState & { pedidoId?: number };

type PrevisaoReposicao = {
  insumo_id: number;
  especificacao: string | null;
  unidade: string | null;
  disponivel: number | null;
  ponto_reposicao_sugerido: number | null;
  qtd_sugerida_compra: number | null;
  qtd_pedida_aberta: number | null;
  fornecedor_nome?: string | null;
  custo_unitario: number | null;
  categoria_compra?: string | null;
  lead_time_dias?: number | null;
};

async function criarPedidoReposicao(
  itens: PrevisaoReposicao[],
  titulo: string,
  justificativa: string,
): Promise<PedidoReposicaoState> {
  const itensValidos = itens.filter((item) => Number(item.qtd_sugerida_compra ?? 0) > 0);
  if (itensValidos.length === 0) {
    return { ok: false, message: "Não há itens com reposição sugerida para gerar pedido." };
  }

  const supabase = await createClientUntyped();
  const maiorLeadTime = itensValidos.reduce((maior, item) => {
    const lead = Number(item.lead_time_dias ?? 0);
    return Number.isFinite(lead) && lead > maior ? lead : maior;
  }, 0);

  const { data, error } = await supabase.rpc("criar_pedido_reposicao_estoque" as never, {
    p_titulo: titulo,
    p_justificativa: justificativa,
    p_urgencia: itensValidos.some((item) => item.categoria_compra === "critico") ? "alta" : "normal",
    p_data_necessidade: adicionarDiasData(maiorLeadTime),
    p_itens: itensValidos.map((item) => ({
      insumo_id: item.insumo_id,
      quantidade: Number(item.qtd_sugerida_compra ?? 0),
    })),
  } as never);
  if (error) return { ok: false, message: mensagemDoBanco(error) };

  const resultado = data as unknown as { pedido_id?: number; itens?: number } | null;
  const pedidoId = Number(resultado?.pedido_id);
  const quantidadeItens = Number(resultado?.itens ?? itensValidos.length);
  if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
    return { ok: false, message: "Não foi possível criar o pedido de reposição." };
  }

  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  revalidatePath("/suprimentos");
  revalidatePath("/estoque");
  revalidatePath("/estoque/situacao");

  return {
    ok: true,
    pedidoId,
    message: `Pedido ${pedidoId} criado em rascunho com ${quantos(quantidadeItens, "item", "itens")} de reposição.`,
  };
}

export async function gerarPedidoReposicaoInsumo(
  _prev: PedidoReposicaoState,
  formData: FormData,
): Promise<PedidoReposicaoState> {
  void _prev;

  const insumoId = Number(formData.get("insumo_id"));
  if (!Number.isInteger(insumoId) || insumoId <= 0) {
    return { ok: false, message: "Insumo inválido para reposição." };
  }

  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("v_previsao_suprimentos")
    .select("insumo_id, especificacao, unidade, disponivel, ponto_reposicao_sugerido, qtd_sugerida_compra, qtd_pedida_aberta, fornecedor_nome, custo_unitario, categoria_compra, lead_time_dias")
    .eq("insumo_id", insumoId)
    .single();

  if (error) return { ok: false, message: mensagemDoBanco(error) };
  const previsao = data as PrevisaoReposicao | null;
  if (!previsao) return { ok: false, message: "Previsão de reposição não encontrada." };

  return criarPedidoReposicao(
    [previsao],
    `Reposição de estoque · ${previsao.especificacao ?? `Insumo #${insumoId}`}`,
    `Pedido gerado pela ficha do insumo porque o insumo #${insumoId} está abaixo do mínimo sugerido.`,
  );
}

export async function gerarPedidosReposicaoEstoque(
  _prev: PedidoReposicaoState,
): Promise<PedidoReposicaoState> {
  void _prev;

  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("v_previsao_suprimentos")
    .select("insumo_id, especificacao, unidade, disponivel, ponto_reposicao_sugerido, qtd_sugerida_compra, qtd_pedida_aberta, fornecedor_nome, custo_unitario, categoria_compra, lead_time_dias")
    .gt("qtd_sugerida_compra", 0)
    .order("categoria_compra", { ascending: true })
    .order("especificacao", { ascending: true });

  if (error) return { ok: false, message: mensagemDoBanco(error) };

  return criarPedidoReposicao(
    (data ?? []) as PrevisaoReposicao[],
    `Reposição automática de estoque · ${hojeData()}`,
    "Pedido gerado pela Situação do estoque com os insumos abaixo do mínimo sugerido. Revisar itens, projeto, fonte de recurso e justificativa antes de enviar para aprovação.",
  );
}

export async function atualizarPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const titulo = texto(formData, "titulo");
  if (!titulo) return { ok: false, message: "Informe o título do pedido." };

  const supabase = await createClientUntyped();
  const projeto_id = numero(formData, "projeto_id");
  let coordenador_projeto_nome: string | null = null;
  let coordenador_projeto_email: string | null = null;
  if (projeto_id) {
    const coordenador = await resolverCoordenadorProjeto(supabase, projeto_id);
    coordenador_projeto_nome = coordenador.nome;
    coordenador_projeto_email = coordenador.email;
  }
  const payload = {
    titulo,
    projeto_id,
    tipo_demanda: texto(formData, "tipo_demanda") ?? "laboratorio",
    natureza: naturezaValida(texto(formData, "natureza")),
    area_id: numero(formData, "area_id"),
    objetivo: objetivoValido(texto(formData, "objetivo")),
    coordenador_projeto_nome,
    coordenador_projeto_email,
    data_necessidade: texto(formData, "data_necessidade"),
    // Urgência (0183) e fonte do recurso não são de quem pede: ficam fora da
    // edição e o que já está gravado é preservado.
    justificativa: texto(formData, "justificativa"),
  };
  // .select(): sob RLS a gravação barrada volta sem erro e sem linha; só a linha devolvida comprova
  let { data: gravado, error } = await supabase
    .from("pedidos_internos")
    .update(payload)
    .eq("id", pedidoId)
    .select("id");
  if (erroSchemaCache(error)) {
    const legado = {
      titulo,
      projeto_id,
      data_necessidade: texto(formData, "data_necessidade"),
      justificativa: texto(formData, "justificativa"),
    };
    const retry = await supabase.from("pedidos_internos").update(legado).eq("id", pedidoId).select("id");
    error = retry.error;
    gravado = retry.data;
  }
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível salvar.") };
  const escrita = conferirEscrita(null, gravado, "O pedido não foi salvo.");
  if (!escrita.ok) return escrita;
  revalidatePath(`/pedido/${pedidoId}`);
  revalidatePath("/pedido");
  return { ok: true, message: "Pedido atualizado." };
}

/**
 * 0183 (relatório de ajustes de Compras de 17/11/2026, ajuste 2): a urgência
 * fura o ciclo do dia 10, então quem decide é quem tem a permissão "Definir
 * urgência do pedido", não quem pede. O banco confere a permissão, grava quem
 * definiu e registra o evento na linha do tempo.
 */
export async function definirUrgenciaPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  if (!(await pode("pedido.urgencia"))) {
    return {
      ok: false,
      message: "Definir a urgência exige a permissão “Definir urgência do pedido”. Peça ao administrador em Usuários.",
    };
  }
  const urgencia = texto(formData, "urgencia") ?? "normal";
  const justificativa = ehUrgente(urgencia) ? texto(formData, "urgencia_justificativa") : null;
  const faltaUrgencia = faltaJustificativaUrgencia(urgencia, justificativa);
  if (faltaUrgencia) return { ok: false, message: faltaUrgencia };

  const supabase = await createClientUntyped();
  const { data, error } = await supabase.rpc("definir_urgencia_pedido_interno", {
    p_pedido_id: pedidoId,
    p_urgencia: urgencia,
    p_justificativa: justificativa,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  const alterado = (data as { alterado?: boolean } | null)?.alterado !== false;
  return { ok: true, message: alterado ? "Urgência definida." : "A urgência já estava assim." };
}

/** Banco ainda sem a função (antes da migration): a tela explica em vez de mostrar o erro técnico. */
function funcaoAusente(error: { code?: string; message?: string } | null) {
  return Boolean(error && (error.code === "PGRST202" || (error.message ?? "").includes("Could not find the function")));
}

/**
 * Apagar pedido (Antonio, 27/11/2026: "um botão de apagar ao longo de todo o
 * processo"). Desde a 0186 vale em qualquer etapa, com a compra ligada; a
 * única trava é material que já chegou ao estoque. Antes da 0186, só rascunho
 * sem compra, como era.
 */
export async function excluirPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) {
    return { ok: false, message: "Seu perfil não tem permissão para apagar pedidos." };
  }
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const voltar = texto(formData, "voltar");
  const destino = voltar && /^\/pedido(\?[\w=&-]*)?$/.test(voltar) ? voltar : "/pedido";

  const supabase = await createClientUntyped();
  const { data, error } = await supabase.rpc("excluir_pedido_interno", {
    p_pedido_id: pedidoId,
    p_motivo: texto(formData, "motivo") ?? null,
  });
  if (error && !funcaoAusente(error)) return { ok: false, message: mensagemDoBanco(error, "Não foi possível apagar.") };

  if (error) {
    // banco antes da 0186: só rascunho sem compra
    const { data: pedido, error: pedidoError } = await supabase
      .from("pedidos_internos")
      .select("status, pedido_compra_id")
      .eq("id", pedidoId)
      .single();
    const semPedido = avisoDeLeitura("este pedido", { error: pedidoError });
    if (semPedido) return { ok: false, message: semPedido };
    const atual = pedido as { status: string; pedido_compra_id: number | null } | null;
    if (!atual || atual.status !== "rascunho" || atual.pedido_compra_id) {
      return { ok: false, message: "Por enquanto só é possível apagar rascunhos sem compra. Para pedidos em andamento, use Cancelar." };
    }
    const { data: excluidos, error: erroExclusao } = await supabase
      .from("pedidos_internos")
      .delete()
      .eq("id", pedidoId)
      .eq("status", "rascunho")
      .is("pedido_compra_id", null)
      .select("id");
    if (erroExclusao) return { ok: false, message: mensagemDoBanco(erroExclusao, "Não foi possível apagar.") };
    if (!(excluidos as unknown[] | null)?.length) {
      return { ok: false, message: "Pedido não apagado. Atualize a lista e confira a situação, a compra e sua permissão." };
    }
  } else {
    // arquivos dos documentos: o banco já apagou as linhas; o Storage sai depois, sem travar a tela
    const arquivos = ((data as { arquivos?: Array<{ bucket?: string; path?: string }> } | null)?.arquivos ?? []).filter(
      (a): a is { bucket: string; path: string } => Boolean(a.bucket && a.path),
    );
    const porBucket = new Map<string, string[]>();
    for (const a of arquivos) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) ?? []), a.path]);
    for (const [bucket, caminhos] of porBucket) {
      const { error: erroStorage } = await supabase.storage.from(bucket).remove(caminhos);
      if (erroStorage) console.warn(`Kontrol: arquivos do pedido ${pedidoId} ficaram no Storage (${bucket}):`, erroStorage.message);
    }
  }
  revalidatePath("/pedido");
  revalidatePath("/compras");
  redirect(destino);
}

/**
 * Reprovar encerra o pedido (Antonio, 27/11/2026). Vale na vez de quem decide
 * (laboratório, administrativo ou coordenador do projeto); a regra mora no
 * banco (0186). Devolver para corrigir continua sendo outro botão.
 */
export async function reprovarPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const motivo = texto(formData, "observacao");
  if (!motivo) return { ok: false, message: "Escreva o motivo da reprovação: o solicitante vê esse texto." };
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("reprovar_pedido_interno", { p_pedido_id: pedidoId, p_motivo: motivo });
  if (error) {
    return {
      ok: false,
      message: funcaoAusente(error)
        ? "Reprovar ainda não está ligado no banco. Use Devolver ao solicitante por enquanto."
        : mensagemDoBanco(error),
    };
  }
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  revalidatePath("/compras");
  return { ok: true, message: "Pedido reprovado e encerrado. O solicitante foi avisado." };
}

export async function adicionarItemPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedido_interno_id = numero(formData, "pedido_interno_id");
  const especificacao = texto(formData, "especificacao");
  const quantidade = numero(formData, "quantidade");
  if (!pedido_interno_id || !especificacao || !quantidade || quantidade <= 0) {
    return { ok: false, message: "Informe a especificação e uma quantidade maior que zero." };
  }

  const supabase = await createClient();
  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos_internos")
    .select("status")
    .eq("id", pedido_interno_id)
    .single();
  const semPedido = avisoDeLeitura("este pedido", { error: pedidoError });
  if (semPedido) return { ok: false, message: semPedido };
  if (!pedido || !["rascunho", "ajuste_solicitante", "ajuste_compras"].includes(pedido.status)) {
    return { ok: false, message: "Itens só podem ser incluídos enquanto o pedido está em rascunho ou em ajuste." };
  }

  const { error } = await supabase.from("pedidos_internos_itens").insert({
    pedido_interno_id,
    tipo: texto(formData, "tipo") ?? "material",
    insumo_id: numero(formData, "insumo_id"),
    especificacao,
    modelo: texto(formData, "modelo"),
    volume: texto(formData, "volume"),
    quantidade,
    unidade: texto(formData, "unidade"),
    orcamento_previo: numero(formData, "orcamento_previo"),
    fornecedor_sugerido: texto(formData, "fornecedor_sugerido"),
    observacao: texto(formData, "observacao"),
    ...camposExigenciaItem(formData),
  });
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível adicionar o item.") };
  revalidatePath(`/pedido/${pedido_interno_id}`);
  return { ok: true, message: "Item adicionado." };
}

export async function editarItemPedidoInterno(formData: FormData): Promise<EstadoAcao> {
  const itemId = numero(formData, "item_id");
  const pedido_interno_id = numero(formData, "pedido_interno_id");
  const especificacao = texto(formData, "especificacao");
  const quantidade = numero(formData, "quantidade");
  if (!itemId || !pedido_interno_id) return falha("Item não informado. Recarregue a página e tente de novo.");
  if (!especificacao) return falha("Informe a especificação do item.");
  if (!quantidade || quantidade <= 0) return falha("Informe uma quantidade maior que zero.");

  const supabase = await createClient();
  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos_internos")
    .select("status")
    .eq("id", pedido_interno_id)
    .single();
  const semPedido = avisoDeLeitura("este pedido", { error: pedidoError });
  if (semPedido) return falha(semPedido);
  if (!pedido || !(await podeMexerItens(pedido.status))) return falha(ITENS_FECHADOS);

  const { data: gravado, error } = await supabase
    .from("pedidos_internos_itens")
    .update({
      tipo: texto(formData, "tipo") ?? "material",
      insumo_id: numero(formData, "insumo_id"),
      especificacao,
      modelo: texto(formData, "modelo"),
      volume: texto(formData, "volume"),
      quantidade,
      unidade: texto(formData, "unidade"),
      orcamento_previo: numero(formData, "orcamento_previo"),
      fornecedor_sugerido: texto(formData, "fornecedor_sugerido"),
      observacao: texto(formData, "observacao"),
      ...camposExigenciaItem(formData),
    })
    .eq("id", itemId)
    .eq("pedido_interno_id", pedido_interno_id)
    .select("id");
  if (error) return falha(mensagemDoBanco(error, "O item não foi salvo."));
  if (!gravado?.length) return falha("O item não foi salvo: ele pode ter saído do pedido. Recarregue a página.");
  revalidatePath(`/pedido/${pedido_interno_id}`);
  return sucesso("Item salvo.");
}

export async function removerItemPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const itemId = numero(formData, "item_id");
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!itemId || !pedidoId) return { ok: false, message: "Item não informado." };
  const supabase = await createClient();
  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos_internos")
    .select("status")
    .eq("id", pedidoId)
    .single();
  const semPedido = avisoDeLeitura("este pedido", { error: pedidoError });
  if (semPedido) return { ok: false, message: semPedido };
  if (!pedido || !(await podeMexerItens(pedido.status))) {
    return { ok: false, message: ITENS_FECHADOS };
  }
  const { data: removidos, error } = await supabase
    .from("pedidos_internos_itens")
    .delete()
    .eq("id", itemId)
    .eq("pedido_interno_id", pedidoId)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error, "Não foi possível remover o item.") };
  revalidatePath(`/pedido/${pedidoId}`);
  if (semLinhasAfetadas(removidos)) {
    return { ok: false, message: "Nada foi removido: o item já não está neste pedido ou você não tem permissão para alterá-lo. A tela foi atualizada." };
  }
  return { ok: true, message: "Item removido." };
}

/**
 * 0188: envio (e reenvio depois do ajuste) do pedido da ordem nova. O banco
 * confere tudo (itens, justificativa, laboratório ou campo, quem aprova, 3
 * orçamentos com documento) e escolhe o de menor valor, se ninguém escolheu.
 */
async function enviarPedidoFluxoNovo(pedidoId: number, observacao: string | null): Promise<FormState> {
  const supabase = await createClientUntyped();
  const { data, error } = await supabase.rpc("enviar_pedido_interno", {
    p_pedido_id: pedidoId,
    p_observacao: observacao,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  const r = (data ?? {}) as { status_destino?: string; aprovacoes_mantidas?: boolean };
  if (r.aprovacoes_mantidas) {
    const volta =
      r.status_destino === "aguardando_projeto"
        ? "o coordenador do projeto"
        : r.status_destino === "aguardando_financeiro"
          ? "o financeiro"
          : "o laboratório ou campo";
    return { ok: true, message: `Reenviado com as aprovações mantidas. Volta para ${volta}.` };
  }
  return { ok: true, message: "Pedido enviado. A primeira aprovação é do laboratório ou campo." };
}

export async function enviarParaValidacao(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const supabase = await createClient();
  // 0188: a coluna fluxo diz qual ordem de aprovações o pedido segue
  const { data: ordem, error: ordemError } = await (await createClientUntyped())
    .from("pedidos_internos")
    .select("fluxo")
    .eq("id", pedidoId)
    .maybeSingle();
  const semOrdem = avisoDeLeitura("este pedido", { error: ordemError });
  if (semOrdem) return { ok: false, message: semOrdem };
  if (pedidoDoFluxoNovo(ordem as { fluxo?: number | null } | null)) {
    return enviarPedidoFluxoNovo(pedidoId, texto(formData, "observacao"));
  }
  const [pedidoLido, itensLidos] = await Promise.all([
    supabase
      .from("pedidos_internos")
      .select("status, projeto_id, justificativa, urgencia, urgencia_justificativa, natureza, objetivo")
      .eq("id", pedidoId)
      .single(),
    supabase
      .from("pedidos_internos_itens")
      .select("id, especificacao, quantidade, unidade")
      .eq("pedido_interno_id", pedidoId),
  ]);
  const semPedido = avisoDeLeitura("este pedido", pedidoLido, itensLidos);
  if (semPedido) return { ok: false, message: semPedido };
  const { data: pedido } = pedidoLido;
  const { data: itens } = itensLidos;
  if (!pedido) return { ok: false, message: "Pedido não encontrado." };
  // Sem projeto, o pedido vai para a Supervisão (decisão de 09/11); o projeto
  // deixou de ser obrigatório, mas quem valida precisa existir (0169).
  if (!pedido.justificativa) return { ok: false, message: "Informe a justificativa antes de enviar." };
  // Fonte e rubrica são do administrativo (decisão de 09/11): não se exigem do solicitante.
  if (!pedido.natureza) return { ok: false, message: "Escolha o tipo de material ou despesa (Editar, no topo do pedido) antes de enviar." };
  if (!pedido.objetivo) return { ok: false, message: "Escolha o objetivo do pedido (Editar, no topo do pedido) antes de enviar." };
  // 0183: quem pede não define a urgência; pedido urgente sem justificativa espera quem tem a permissão
  const faltaUrgencia = faltaJustificativaUrgencia(pedido.urgencia, pedido.urgencia_justificativa);
  if (faltaUrgencia) {
    return { ok: false, message: `${faltaUrgencia} Quem escreve é quem tem a permissão “Definir urgência do pedido”, pelo botão “Definir urgência” do pedido.` };
  }
  if (!itens || itens.length === 0) {
    return { ok: false, message: "Inclua ao menos um material, serviço ou equipamento antes de enviar." };
  }
  if (itens.some((item) => !item.especificacao || !(Number(item.quantidade) > 0) || !item.unidade)) {
    return { ok: false, message: "Todos os itens precisam de especificação, quantidade e unidade." };
  }
  // O banco também trava (0169); a mensagem daqui é a mesma, antes da tentativa.
  // 0184: quem conduz a compra inteira envia mesmo sem coordenador indicado
  const trava = (await pode("compras.conduzir")) ? null : travaDoEnvio(await lerAprovadores(supabase as never, pedidoId));
  if (trava) return { ok: false, message: trava };
  // D5 (0175): devolvido e reenviado sem mudar valor, justificativa e projeto
  // mantém as aprovações; o banco decide e registra.
  if (STATUS_DE_AJUSTE.includes(String(pedido.status))) {
    const { data, error } = await supabase.rpc("reenviar_pedido_interno" as never, {
      p_pedido_id: pedidoId,
      p_observacao: texto(formData, "observacao") ?? null,
    } as never);
    if (error) return { ok: false, message: mensagemDoBanco(error) };
    enviarAvisosDoPedidoAgora(pedidoId);
    revalidatePath("/pedido");
    revalidatePath(`/pedido/${pedidoId}`);
    const r = (data ?? {}) as { aprovacoes_mantidas?: boolean; aguarda_laboratorio?: boolean };
    return {
      ok: true,
      message: r.aprovacoes_mantidas
        ? `Reenviado com as aprovações mantidas. ${r.aguarda_laboratorio ? "Volta para a coordenação do laboratório." : "Volta para o administrativo formalizar."}`
        : "Reenviado para a validação do coordenador.",
    };
  }
  return mudarStatus({
    pedidoId,
    para: "em_validacao",
    permitidoDe: ["rascunho", "ajuste_solicitante", "ajuste_compras"],
    observacao: texto(formData, "observacao"),
    etapa: "Lista de materiais",
    decisao: "registrado",
  });
}

export async function validarInformacoes(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const permissao = await podeAprovarComoCoordenadorProjeto(pedidoId);
  if (!permissao.ok) return permissao;
  // 0169: só o coordenador competente valida; como substituto, o Administrador
  // ou quem tem "Conduzir a compra inteira" (0184).
  const supabase = await createClientUntyped();
  const aprovadores = await lerAprovadores(supabase as never, pedidoId);
  const ehAdmin = permissao.usuario.papel === "admin" || (await pode("compras.conduzir"));
  if (aprovadores && !usuarioDecide(aprovadores.coordenador?.ids, permissao.usuario.id, ehAdmin)) {
    return {
      ok: false,
      message: aprovadores.coordenador
        ? `Este pedido é aprovado por ${aprovadores.coordenador.nome ?? "quem coordena"} (${aprovadores.coordenador.rotulo}). Na ausência, o Administrador ou quem tem “Conduzir a compra inteira” aprova como substituto.`
        : aprovadores.falta_coordenador ?? "Este pedido não tem coordenador indicado.",
    };
  }
  return mudarStatus({
    pedidoId,
    para: "validado",
    permitidoDe: ["em_validacao"],
    observacao: texto(formData, "observacao") ?? "Informações de modelo, volume e quantidade confirmadas.",
    etapa: "Validação das especificações técnicas",
    decisao: "aprovado",
    dados: {
      aprovador_coordenador: permissao.usuario.nome ?? permissao.usuario.email,
      coordenador_projeto_nome: permissao.coordenadorNome,
      coordenador_projeto_email: permissao.coordenadorEmail,
      aprovador_coordenador_diferente:
        permissao.diferenteDoCoordenador || Boolean(ehAdmin && aprovadores?.coordenador && !aprovadores.coordenador.ids.includes(permissao.usuario.id)),
    },
  });
}

/** 0169: a coordenação do laboratório aprova ou devolve material de consumo de laboratório. */
export async function decidirCoordenacaoLaboratorio(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const decisao = texto(formData, "decisao") === "devolvido" ? "devolvido" : "aprovado";
  const observacao = texto(formData, "observacao");
  if (decisao === "devolvido" && !observacao) return { ok: false, message: "Escreva o motivo da devolução." };
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("decidir_coordenacao_laboratorio", {
    p_pedido_id: pedidoId,
    p_decisao: decisao,
    p_observacao: observacao ?? null,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return {
    ok: true,
    message: decisao === "aprovado" ? "Aprovação do laboratório registrada." : "Pedido devolvido ao solicitante.",
  };
}

/**
 * 0188: aprovar ou devolver na vez em que o pedido da ordem nova está —
 * laboratório ou campo, financeiro (com a fonte de pagamento) ou coordenador
 * do projeto. Quem decide, a regra mora no banco (decidir_aprovacao_pedido).
 */
export async function decidirAprovacaoPedido(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const decisao = texto(formData, "decisao") === "devolvido" ? "devolvido" : "aprovado";
  const observacao = texto(formData, "observacao");
  if (decisao === "devolvido" && !observacao) {
    return { ok: false, message: "Escreva o que precisa ser corrigido: quem pediu recebe este texto." };
  }
  const dados: Record<string, string> = {};
  for (const campo of ["fonte_recurso", "rubrica", "conformidade_admin"]) {
    const valor = texto(formData, campo);
    if (valor) dados[campo] = valor;
  }
  // 0194: o financeiro indica o projeto da verba; sem escolha, vale o projeto do pedido
  const projetoVerba = projetoVerbaDoFormulario(formData.get("projeto_verba_id"));
  if (projetoVerba) dados.projeto_verba_id = projetoVerba;
  const supabase = await createClientUntyped();
  const { data, error } = await supabase.rpc("decidir_aprovacao_pedido", {
    p_pedido_id: pedidoId,
    p_decisao: decisao,
    p_observacao: observacao ?? null,
    p_dados: dados,
  });
  if (error) {
    return {
      ok: false,
      message: funcaoAusente(error)
        ? "A nova ordem das aprovações ainda não está ligada no banco. Atualize a página."
        : mensagemDoBanco(error),
    };
  }
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  revalidatePath("/compras");
  const resposta = data as { status_destino?: string; projeto_verba_nome?: string | null; projeto_verba_trocado?: boolean } | null;
  const destino = resposta?.status_destino;
  if (decisao === "devolvido") {
    // 0190: na conferência, volta só a cotação; as três aprovações ficam
    return {
      ok: true,
      message:
        destino === "aguardando_cotacao"
          ? "Cotação devolvida a quem pediu, com o motivo. As três aprovações continuam valendo."
          : "Pedido devolvido a quem pediu, com o motivo.",
    };
  }
  // 0190: laboratório ou campo, financeiro, coordenador do projeto; depois a
  // cotação de quem pediu e a conferência do financeiro, que libera a compra
  return {
    ok: true,
    message:
      destino === "aguardando_financeiro"
        ? "Aprovado. Agora é a vez do financeiro."
        : destino === "aguardando_projeto"
          ? resposta?.projeto_verba_trocado && resposta.projeto_verba_nome
            ? `Aprovado, com a fonte de pagamento. O projeto da verba passou a ser ${resposta.projeto_verba_nome}: agora é a vez do coordenador desse projeto.`
            : "Aprovado, com a fonte de pagamento. Agora é a vez do coordenador do projeto."
          : destino === "aguardando_cotacao"
            ? "Aprovado. As três aprovações foram dadas: agora quem pediu faz a cotação, com os 3 orçamentos."
            : destino === "aguardando_conferencia"
              ? "Aprovado. A cotação já tinha sido enviada: agora o financeiro confere e libera a compra."
              : "Cotação conferida. A compra está liberada.",
  };
}

/**
 * 0189/0190 (Rafaela, 01/12/2026): depois das três aprovações, quem pediu
 * envia a cotação (3 orçamentos de fornecedores diferentes, com documento) ao
 * financeiro, que confere e libera a compra. O banco confere quem envia e o
 * que falta (enviar_cotacao_pedido).
 */
export async function enviarCotacao(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const supabase = await createClientUntyped();
  const { data, error } = await supabase.rpc("enviar_cotacao_pedido", {
    p_pedido_id: pedidoId,
    p_observacao: texto(formData, "observacao") ?? null,
  });
  if (error) {
    return {
      ok: false,
      message: funcaoAusente(error)
        ? "A etapa de cotação ainda não está ligada no banco. Atualize a página."
        : mensagemDoBanco(error),
    };
  }
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  const escolhido = (data as { fornecedor?: string | null } | null)?.fornecedor;
  return {
    ok: true,
    message: escolhido
      ? `Cotação enviada, com ${escolhido} escolhido. Agora o financeiro confere e libera a compra.`
      : "Cotação enviada. Agora o financeiro confere e libera a compra.",
  };
}

export async function devolverParaSolicitante(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const comentario = comentarioObrigatorio(formData);
  if (!comentario.ok) return comentario;
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "ajuste_solicitante",
    permitidoDe: ["em_validacao"],
    observacao: comentario.observacao,
    etapa: "Validação das especificações técnicas",
    decisao: "devolvido",
  });
}

export async function formalizarPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("formalizar_pedido_interno" as never, {
    p_pedido_id: pedidoId,
  } as never);
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/compras");
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  const resultado = data as { pedido_compra_id?: number; retomada?: boolean } | null;
  return {
    ok: true,
    message: resultado?.retomada
      ? `Pedido formalizado de novo. A compra #${resultado.pedido_compra_id} continua valendo.`
      : "Pedido formalizado e compra criada.",
  };
}

export async function registrarAnaliseAdministrativa(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const fonte_recurso = texto(formData, "fonte_recurso");
  const rubrica = texto(formData, "rubrica");
  const conformidade_admin = texto(formData, "conformidade_admin");
  if (!fonte_recurso || !rubrica || !conformidade_admin) {
    return { ok: false, message: "Fonte de recurso, rubrica e conformidade administrativa são obrigatórias." };
  }
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "analise_administrativa",
    permitidoDe: ["formalizado"],
    observacao: texto(formData, "observacao"),
    etapa: "Análise de fonte de recurso, rubrica e conformidade",
    decisao: "registrado",
    dados: { fonte_recurso, rubrica, conformidade_admin },
  });
}

export async function aprovarAnaliseAdministrativa(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "aprovado_compra",
    permitidoDe: ["analise_administrativa"],
    observacao: texto(formData, "observacao") ?? "Fonte de recurso, rubrica e conformidades aprovadas.",
    etapa: "Liberação para cotação",
    decisao: "aprovado",
  });
}

export async function devolverParaCompras(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const comentario = comentarioObrigatorio(formData);
  if (!comentario.ok) return comentario;
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "ajuste_compras",
    permitidoDe: ["analise_administrativa"],
    observacao: comentario.observacao,
    etapa: "Análise de fonte de recurso, rubrica e conformidade",
    decisao: "devolvido",
  });
}

export async function registrarLevantamentoOrcamentos(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "orcamentos",
    permitidoDe: ["aprovado_compra"],
    observacao: texto(formData, "observacao") ?? "Cotações solicitadas com as especificações dos projetos.",
    etapa: "Levantamento de cotações",
    decisao: "registrado",
  });
}

export async function marcarOrcamentosRecebidos(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const supabase = await createClient();
  const { data: anexos, error: anexosError } = await supabase
    .from("pedidos_internos_anexos")
    .select("id")
    .eq("pedido_interno_id", pedidoId)
    .in("tipo", ["orcamento_previo", "proposta", "print", "email"])
    .limit(1);
  const semAnexos = avisoDeLeitura("os documentos deste pedido", { error: anexosError });
  if (semAnexos) return { ok: false, message: semAnexos };
  if (!anexos || anexos.length === 0) {
    return { ok: false, message: "Anexe ao menos uma cotação (arquivo, print ou e-mail) antes de marcar como recebida." };
  }
  // D2 (0171): toda compra tem 3 orçamentos de fornecedores diferentes; o banco garante.
  const orcamentos = await lerOrcamentos(await createClientUntyped(), pedidoId);
  const falta = orcamentos ? motivoSemCotacoesRecebidas(resumirOrcamentos(orcamentos)) : null;
  if (falta) return { ok: false, message: falta };
  return mudarStatus({
    pedidoId,
    para: "orcamentos_recebidos",
    permitidoDe: ["orcamentos"],
    observacao: texto(formData, "observacao") ?? "Cotações recebidas e registradas.",
    etapa: "Cotações recebidas",
    decisao: "registrado",
  });
}

export async function enviarAprovacaoFinal(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const orcamentos = await lerOrcamentos(await createClientUntyped(), pedidoId);
  const falta = orcamentos ? motivoSemAprovacaoFinal(resumirOrcamentos(orcamentos)) : null;
  if (falta) return { ok: false, message: falta };
  return mudarStatus({
    pedidoId,
    para: "aguardando_aprovacao_final",
    permitidoDe: ["orcamentos_recebidos"],
    observacao: texto(formData, "observacao") ?? "Pedido enviado para aprovação final.",
    etapa: "Aguardando aprovação final",
    decisao: "registrado",
  });
}

export async function aprovarCompraFinal(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  return mudarStatus({
    pedidoId: Number(formData.get("pedido_interno_id")),
    para: "aprovado_para_compra",
    permitidoDe: ["aguardando_aprovacao_final"],
    observacao: texto(formData, "observacao") ?? "Fornecedor/caminho de compra aprovado.",
    etapa: "Escolha do fornecedor ou encaminhamento institucional",
    decisao: "aprovado",
  });
}

/** Formas de registrar a compra feita: direto com o fornecedor ou por uma instituição. */
const FORMAS_COMPRA_FEITA = ["compra_direta", "fundacao", "universidade", "outra"] as const;

/**
 * 0191 (ajuste 7 de 02/12/2026): do fechamento à conclusão, a etapa é do
 * financeiro; na ausência, o Administrador ou quem conduz a compra inteira.
 * O banco recusa do mesmo jeito (exigir_competencia_pedido); aqui a resposta
 * sai antes, com o nome de quem responde.
 */
async function recusaFechamento(pedidoId: number): Promise<FormState | null> {
  if (!(await pode("pedido.aprovar"))) return SEM_PERMISSAO;
  const [u, conduz, aprovadores] = await Promise.all([
    usuarioAtual(),
    pode("compras.conduzir"),
    lerAprovadores((await createClientUntyped()) as never, pedidoId),
  ]);
  if (usuarioDecide(aprovadores?.fechamento?.ids, u?.id, u?.papel === "admin" || conduz)) return null;
  return { ok: false, message: recusaDoFechamento(aprovadores) };
}

/**
 * Ajuste 6 de 02/12/2026 (decisão de Antonio em 03/12): um botão só,
 * "Registrar compra feita". O contato com o fornecedor ou com a instituição é
 * do financeiro, fora do sistema; aqui fica o registro de que a compra foi
 * feita e por onde. Direto com o fornecedor, a compra já fica como enviada
 * (0182); pela instituição, guarda-se qual e o protocolo, e o envio ao
 * fornecedor é registrado depois, no quadro "Compra".
 */
export async function registrarCompraFeita(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const recusa = await recusaFechamento(pedidoId);
  if (recusa) return recusa;
  const u = await usuarioAtual();
  const forma = texto(formData, "forma_compra") ?? "compra_direta";
  if (!(FORMAS_COMPRA_FEITA as readonly string[]).includes(forma)) {
    return { ok: false, message: "Diga como a compra foi feita: direto com o fornecedor ou por uma instituição." };
  }
  const quem = u?.nome ?? u?.email ?? null;
  if (forma === "compra_direta") {
    const resultado = await mudarStatus({
      pedidoId,
      para: "compra_fechada",
      permitidoDe: ["aprovado_para_compra"],
      observacao: texto(formData, "observacao") ?? "Compra feita direto com o fornecedor. O contato foi feito pelo financeiro, fora do sistema.",
      etapa: "Fechamento da compra",
      decisao: "aprovado",
      dados: { modalidade_definida_por: quem },
    });
    if (resultado.ok) {
      // 0182: o banco marca a compra ligada como enviada na mesma gravação
      revalidatePath("/compras");
      revalidatePath("/recebimento");
      revalidatePath("/suprimentos");
    }
    return resultado;
  }
  const instituicao = texto(formData, "instituicao_destino");
  if (!instituicao) return { ok: false, message: "Informe a instituição que faz a compra (Funpar, Ineo, UFPR...)." };
  return mudarStatus({
    pedidoId,
    para: "encaminhado_instituicao",
    permitidoDe: ["aprovado_para_compra"],
    observacao:
      texto(formData, "observacao") ??
      `Compra encaminhada à instituição (${instituicao}). O contato foi feito pelo financeiro, fora do sistema.`,
    etapa: "Fechamento da compra pela instituição",
    decisao: "aprovado",
    dados: {
      modalidade_compra: forma,
      modalidade_definida_por: quem,
      instituicao_destino: instituicao,
      protocolo_externo: texto(formData, "protocolo_externo"),
    },
  });
}

export async function marcarAguardandoPagamentoNf(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const recusa = await recusaFechamento(pedidoId);
  if (recusa) return recusa;
  // D6 (0170): pagamento só depois da entrega. O banco também trava.
  const pendencia = await lerPendenciaPagamento((await createClientUntyped()) as never, pedidoId);
  if (pendencia) return { ok: false, message: pendencia };
  return mudarStatus({
    pedidoId,
    para: "aguardando_pagamento_nf",
    permitidoDe: ["compra_fechada", "encaminhado_instituicao"],
    observacao: texto(formData, "observacao") ?? "Aguardando pagamento, emissão de nota ou comprovante.",
    etapa: "Pagamento e documentos fiscais",
    decisao: "registrado",
  });
}

export async function concluirCompra(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const recusa = await recusaFechamento(pedidoId);
  if (recusa) return recusa;
  const supabase = await createClient();
  const { data: anexos, error: anexosError } = await supabase
    .from("pedidos_internos_anexos")
    .select("id")
    .eq("pedido_interno_id", pedidoId)
    .in("tipo", [...TIPOS_DOCUMENTO_FISCAL])
    .limit(1);
  const semAnexos = avisoDeLeitura("os documentos deste pedido", { error: anexosError });
  if (semAnexos) return { ok: false, message: semAnexos };
  if (!anexos || anexos.length === 0) {
    return { ok: false, message: "Anexe nota fiscal, boleto ou comprovante antes de concluir." };
  }
  return mudarStatus({
    pedidoId,
    para: "compra_concluida",
    permitidoDe: ["aguardando_pagamento_nf"],
    observacao: texto(formData, "observacao") ?? "Compra concluída com documentos finais registrados.",
    etapa: "Compra concluída",
    decisao: "aprovado",
  });
}

/** D6 (0170): serviço prestado ou entrega confirmada, com quem e quando. */
export async function confirmarEntregaPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("confirmar_entrega_pedido_interno", {
    p_pedido_id: pedidoId,
    p_observacao: texto(formData, "observacao"),
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Entrega confirmada. O pedido já pode seguir para pagamento." };
}

/** D6 (0170): pagar antes da entrega só com acordo específico registrado. */
export async function registrarExcecaoPagamento(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const recusa = await recusaFechamento(pedidoId);
  if (recusa) return recusa;
  const justificativa = texto(formData, "observacao");
  if (!justificativa || justificativa.length < 15) {
    return { ok: false, message: "Descreva o acordo que permite pagar antes da entrega (com quem, o quê e por quê)." };
  }
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("registrar_excecao_pagamento", {
    p_pedido_id: pedidoId,
    p_justificativa: justificativa,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Exceção registrada. O pagamento pode seguir antes da entrega." };
}

/**
 * Estorna o recebimento de um item: remove o lote gerado (se ainda intacto) e
 * desmarca o item. Bloqueia se o lote já teve consumo, para não corromper o saldo.
 */
export async function estornarRecebimentoItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const itemId = numero(formData, "item_id");
  const pedidoId = numero(formData, "pedido_interno_id");
  if (!itemId || !pedidoId) return { ok: false, message: "Item inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("estornar_recebimento_item_pedido_interno" as never, {
    p_pedido_id: pedidoId,
    p_item_id: itemId,
    p_recebimento_id: null,
    p_motivo: "Estorno solicitado na tela de recebimento.",
  } as never);
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath("/recebimento");
  revalidatePath("/estoque");
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Recebimento estornado." };
}

export async function estornarRecebimentoLancamento(_prev: FormState, formData: FormData): Promise<FormState> {
  const itemId = numero(formData, "item_id");
  const pedidoId = numero(formData, "pedido_interno_id");
  const recebimentoId = numero(formData, "recebimento_id");
  if (!itemId || !pedidoId || !recebimentoId) {
    return { ok: false, message: "Lançamento de recebimento inválido." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("estornar_recebimento_item_pedido_interno" as never, {
    p_pedido_id: pedidoId,
    p_item_id: itemId,
    p_recebimento_id: recebimentoId,
    p_motivo: "Estorno de lançamento solicitado na tela de recebimento.",
  } as never);
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath("/recebimento");
  revalidatePath("/estoque");
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Lançamento de recebimento estornado." };
}

type ClienteSupabase = Awaited<ReturnType<typeof createClientUntyped>>;

/** Arquivos escolhidos num campo de arquivo do formulário (campo vazio não conta). */
function arquivosDoCampo(formData: FormData, campo: string): File[] {
  return formData.getAll(campo).filter((valor): valor is File => valor instanceof File && valor.size > 0);
}

/**
 * Grava um documento do pedido: o arquivo no Storage e a linha em
 * pedidos_internos_anexos. Devolve a mensagem de erro, ou null quando gravou.
 * Se a linha não entra, o arquivo enviado é apagado.
 */
type AnexoParaGravar = {
  pedidoId: number;
  etapa: string | null;
  tipo: string;
  titulo: string;
  arquivo: File | null;
  url: string | null;
  observacao: string | null;
  usuario: string | null;
};

async function gravarAnexoPedido(supabase: ClienteSupabase, anexo: AnexoParaGravar): Promise<string | null> {
  return (await gravarAnexoPedidoComId(supabase, anexo)).erro;
}

/** Igual a gravarAnexoPedido, devolvendo também o id do documento gravado (para ligar ao orçamento). */
async function gravarAnexoPedidoComId(
  supabase: ClienteSupabase,
  anexo: AnexoParaGravar,
): Promise<{ erro: string | null; id: number | null }> {
  const { pedidoId, arquivo } = anexo;
  let storagePath: string | null = null;
  let hashSha256: string | null = null;
  let arquivoNome: string | null = null;
  let mimeType: string | null = null;
  let tamanhoBytes: number | null = null;

  if (arquivo) {
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    arquivoNome = nomeArquivoSeguro(arquivo.name);
    mimeType = arquivo.type || mimePelaExtensao(arquivo.name);
    tamanhoBytes = arquivo.size;
    hashSha256 = createHash("sha256").update(bytes).digest("hex");
    storagePath = `${pedidoId}/${randomUUID()}-${arquivoNome}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET_ANEXOS_PEDIDOS)
      .upload(storagePath, bytes, { contentType: mimeType, upsert: false });
    if (uploadError) return { erro: mensagemDoBanco(uploadError, "Falha no envio do arquivo. Tente de novo."), id: null };
  }

  const linha = {
    pedido_interno_id: pedidoId,
    etapa: anexo.etapa,
    tipo: anexo.tipo,
    titulo: anexo.titulo,
    url: anexo.url,
    observacao: anexo.observacao,
    usuario: anexo.usuario,
  };
  const gravado = await supabase
    .from("pedidos_internos_anexos")
    .insert({
      ...linha,
      arquivo_nome: arquivoNome,
      storage_bucket: storagePath ? BUCKET_ANEXOS_PEDIDOS : null,
      storage_path: storagePath,
      mime_type: mimeType,
      tamanho_bytes: tamanhoBytes,
      hash_sha256: hashSha256,
    })
    .select("id")
    .single();
  let error = gravado.error;
  let id = idGravado(gravado.data);
  if (error && storagePath) {
    await supabase.storage.from(BUCKET_ANEXOS_PEDIDOS).remove([storagePath]);
  }
  if (erroSchemaCache(error)) {
    const retry = await supabase.from("pedidos_internos_anexos").insert(linha).select("id").single();
    error = retry.error;
    id = idGravado(retry.data);
  }
  return error ? { erro: mensagemDoBanco(error), id: null } : { erro: null, id };
}

function idGravado(data: unknown): number | null {
  const linha = Array.isArray(data) ? data[0] : data;
  const id = (linha as { id?: unknown } | null)?.id;
  return typeof id === "number" ? id : null;
}

/** Navegador sem tipo para o arquivo (comum no XML da nota fiscal): vale a extensão. */
function mimePelaExtensao(nome: string): string {
  const extensao = nome.toLowerCase().split(".").pop() ?? "";
  if (extensao === "xml") return "application/xml";
  if (extensao === "pdf") return "application/pdf";
  return "application/octet-stream";
}

export async function adicionarAnexoPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const arquivo = arquivosDoCampo(formData, "arquivo")[0] ?? null;
  const titulo = texto(formData, "titulo") ?? (arquivo ? arquivo.name : null);
  const tipo = texto(formData, "tipo") ?? "outro";
  if (!pedidoId || !titulo) return { ok: false, message: "Informe o título do documento ou escolha um arquivo." };
  if (!((await pode("pedido.criar")) || (await pode("pedido.aprovar")))) {
    return { ok: false, message: "Seu perfil não tem permissão para registrar documentos." };
  }
  const recusado = arquivo ? motivoArquivosRecusados([arquivo]) : null;
  if (recusado) return { ok: false, message: recusado };

  const u = await usuarioAtual();
  const supabase = await createClientUntyped();
  const { data: pedido, error: pedidoError } = await supabase.from("pedidos_internos").select("status").eq("id", pedidoId).single();
  const semPedido = avisoDeLeitura("este pedido", { error: pedidoError });
  if (semPedido) return { ok: false, message: semPedido };
  const status = (pedido as { status?: string } | null)?.status ?? null;
  // ajuste de 19/11/2026: orçamento prévio e termo de referência são de quem pede
  const foraDaEtapa = motivoTipoForaDaEtapa(tipo, status);
  if (foraDaEtapa) return { ok: false, message: foraDaEtapa };

  const erro = await gravarAnexoPedido(supabase, {
    pedidoId,
    etapa: status,
    tipo,
    titulo,
    arquivo,
    url: texto(formData, "url"),
    observacao: texto(formData, "observacao"),
    usuario: u?.email ?? null,
  });
  if (erro) return { ok: false, message: erro };
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Documento registrado." };
}

/**
 * Bug 1 de 27/11/2026: a etapa Pagamento pedia a nota fiscal e não tinha onde
 * anexá-la. Aceita PDF e XML juntos (um documento por arquivo), como nota
 * fiscal, boleto ou comprovante; com um deles, "Concluir compra" libera.
 */
export async function registrarNotaFiscal(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  if (!((await pode("pedido.criar")) || (await pode("pedido.aprovar")))) {
    return { ok: false, message: "Seu perfil não tem permissão para registrar documentos." };
  }
  const arquivos = arquivosDoCampo(formData, "arquivo");
  if (arquivos.length === 0) return { ok: false, message: "Escolha o arquivo da nota fiscal (PDF ou XML)." };
  const recusado = motivoArquivosRecusados(arquivos);
  if (recusado) return { ok: false, message: recusado };
  const tipoInformado = texto(formData, "tipo") ?? "nota_fiscal";
  const tipo = TIPOS_DOCUMENTO_FISCAL.includes(tipoInformado) ? tipoInformado : "nota_fiscal";
  const numeroNota = texto(formData, "numero");
  const rotulo = tipo === "boleto" ? "Boleto" : tipo === "comprovante" ? "Comprovante" : "NF";

  const u = await usuarioAtual();
  const supabase = await createClientUntyped();
  // leitura-sem-aviso: o status só carimba a etapa no documento; a nota entra do mesmo jeito
  const { data: pedido } = await supabase.from("pedidos_internos").select("status").eq("id", pedidoId).single();
  const status = (pedido as { status?: string } | null)?.status ?? null;
  let gravados = 0;
  for (const arquivo of arquivos) {
    const extensao = arquivo.name.toLowerCase().split(".").pop()?.toUpperCase() ?? "";
    const titulo = numeroNota
      ? `${rotulo} ${numeroNota}${arquivos.length > 1 && extensao ? ` (${extensao})` : ""}`
      : arquivo.name;
    const erro = await gravarAnexoPedido(supabase, {
      pedidoId,
      etapa: status,
      tipo,
      titulo: titulo.slice(0, 200),
      arquivo,
      url: null,
      observacao: texto(formData, "observacao"),
      usuario: u?.email ?? null,
    });
    if (erro) {
      revalidatePath(`/pedido/${pedidoId}`);
      return {
        ok: false,
        message: gravados > 0 ? `${gravados === 1 ? "1 arquivo entrou" : `${gravados} arquivos entraram`}; “${arquivo.name}” não: ${erro}` : erro,
      };
    }
    gravados += 1;
  }
  revalidatePath(`/pedido/${pedidoId}`);
  return {
    ok: true,
    message: gravados > 1 ? `${gravados} arquivos registrados.` : "Documento registrado.",
  };
}

export async function removerAnexoPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const anexoId = Number(formData.get("anexo_id"));
  const pedidoId = Number(formData.get("pedido_interno_id"));
  if (!anexoId || !pedidoId) return { ok: false, message: "Documento não informado." };
  if (!((await pode("pedido.criar")) || (await pode("pedido.aprovar")))) {
    return { ok: false, message: "Seu perfil não tem permissão para remover documentos." };
  }
  const supabase = await createClient();
  const { data: anexo, error: anexoError } = await supabase
    .from("pedidos_internos_anexos")
    .select("storage_bucket, storage_path")
    .eq("id", anexoId)
    .eq("pedido_interno_id", pedidoId)
    .single();
  const semAnexo = avisoDeLeitura("este documento", { error: anexoError });
  if (semAnexo) return { ok: false, message: semAnexo };
  // A linha sai antes do arquivo: se o banco recusar, o documento continua inteiro.
  const { data: removidos, error } = await supabase
    .from("pedidos_internos_anexos")
    .delete()
    .eq("id", anexoId)
    .eq("pedido_interno_id", pedidoId)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath(`/pedido/${pedidoId}`);
  if (semLinhasAfetadas(removidos)) {
    return { ok: false, message: "Nada foi removido: o documento já não está neste pedido ou você não tem permissão para removê-lo. A tela foi atualizada." };
  }
  if (anexo?.storage_bucket && anexo.storage_path) {
    const { error: storageError } = await supabase.storage.from(anexo.storage_bucket).remove([anexo.storage_path]);
    if (storageError) console.warn(`Kontrol: arquivo do documento ${anexoId} ficou no Storage:`, storageError.message);
  }
  return { ok: true, message: "Documento removido." };
}

export async function registrarComunicacaoPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  const pedidoId = Number(formData.get("pedido_interno_id"));
  if (!pedidoId) return { ok: false, message: "Pedido não informado." };
  const u = await usuarioAtual();
  const supabase = await createClient();
  // leitura-sem-aviso: o status só carimba a etapa na comunicação
  const { data: pedido } = await supabase.from("pedidos_internos").select("status").eq("id", pedidoId).single();
  const { error } = await supabase.from("pedidos_internos_comunicacoes").insert({
    pedido_interno_id: pedidoId,
    etapa: pedido?.status ?? null,
    tipo: texto(formData, "tipo") ?? "email",
    remetente: texto(formData, "remetente") ?? "giacompras2025@gmail.com",
    destinatarios: texto(formData, "destinatarios"),
    assunto: texto(formData, "assunto"),
    referencia: texto(formData, "referencia"),
    observacao: texto(formData, "observacao"),
    usuario: u?.email ?? null,
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Comunicação registrada." };
}

export async function cancelarPedidoInterno(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("compras.cancelar"))) return SEM_PERMISSAO;
  const comentario = comentarioObrigatorio(formData);
  if (!comentario.ok) return comentario;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const u = await usuarioAtual();
  const supabase = await createClient();
  // leitura-sem-aviso: só o "de onde veio" do histórico; quem decide o cancelamento é a função do banco
  const { data: atual } = await supabase
    .from("pedidos_internos")
    .select("status")
    .eq("id", pedidoId)
    .single();
  const { error } = await supabase.rpc("cancelar_pedido_interno_operacional" as never, {
    p_pedido_id: pedidoId,
    p_responsavel: u?.nome ?? u?.email ?? null,
    p_observacao: comentario.observacao,
  } as never);
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  enviarAvisosDoPedidoAgora(pedidoId);
  await registrarEvento("pedido_interno", pedidoId, atual?.status ?? null, "cancelado", comentario.observacao);
  revalidatePath("/pedido");
  revalidatePath(`/pedido/${pedidoId}`);
  revalidatePath("/compras");
  return { ok: true, message: "Pedido cancelado. Se havia compra ligada a ele, ela também foi cancelada." };
}

/** D2 (0171): registra um orçamento no pedido (fornecedor, valor, prazo, documento). */
/**
 * Orçamentos: quem conduz a compra (pedido.aprovar) e, na ordem nova, quem
 * pede, na cotação depois das três aprovações (0190) e no ajuste. O banco confere o
 * caso (RLS e proteger_cotacao): pedido da ordem antiga, só quem conduz.
 */
async function podeRegistrarOrcamentos() {
  return (await pode("pedido.aprovar")) || (await pode("pedido.criar"));
}

export async function registrarOrcamento(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await podeRegistrarOrcamentos())) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const fornecedorId = numero(formData, "fornecedor_id");
  let fornecedorNome = texto(formData, "fornecedor_nome");
  const valor = numero(formData, "valor_total");
  const prazo = numero(formData, "prazo_entrega_dias");
  const supabase = await createClientUntyped();
  if (fornecedorId && !fornecedorNome) {
    const { data, error: fornecedorError } = await supabase.from("fornecedores").select("nome").eq("id", fornecedorId).maybeSingle();
    const semFornecedor = avisoDeLeitura("o fornecedor escolhido", { error: fornecedorError });
    if (semFornecedor) return { ok: false, message: semFornecedor };
    fornecedorNome = (data as { nome?: string } | null)?.nome?.trim() || null;
  }
  if (!fornecedorNome) return { ok: false, message: "Escolha o fornecedor cadastrado ou escreva o nome do fornecedor." };
  if (!(valor && valor > 0)) return { ok: false, message: "Informe o valor total do orçamento (maior que zero)." };
  if (prazo != null && (prazo < 0 || !Number.isInteger(prazo))) {
    return { ok: false, message: "Prazo de entrega em dias inteiros (0 ou mais)." };
  }
  // bug 3 de 27/11/2026: cada orçamento recebe o próprio arquivo, no mesmo formulário
  const arquivo = arquivosDoCampo(formData, "arquivo")[0] ?? null;
  const recusado = arquivo ? motivoArquivosRecusados([arquivo]) : null;
  if (recusado) return { ok: false, message: recusado };
  let anexoId = numero(formData, "anexo_id");
  let anexoNovo: number | null = null;
  if (arquivo) {
    const gravado = await gravarDocumentoDoOrcamento(supabase, pedidoId, fornecedorNome, arquivo);
    if (gravado.erro) return { ok: false, message: gravado.erro };
    anexoId = anexoNovo = gravado.id;
  }
  const { error } = await supabase.from("pedidos_internos_cotacoes").insert({
    pedido_interno_id: pedidoId,
    fornecedor_id: fornecedorId,
    fornecedor_nome: fornecedorNome,
    valor_total: valor,
    prazo_entrega_dias: prazo,
    validade: texto(formData, "validade"),
    condicoes: texto(formData, "condicoes"),
    anexo_id: anexoId,
  });
  if (error) {
    if (anexoNovo) await descartarAnexo(supabase, pedidoId, anexoNovo);
    if ((error as { code?: string }).code === "23505") return { ok: false, message: MSG_FORNECEDOR_REPETIDO };
    return { ok: false, message: mensagemDoBanco(error) };
  }
  revalidatePath(`/pedido/${pedidoId}`);
  return {
    ok: true,
    message: arquivo
      ? `Orçamento de ${fornecedorNome} registrado, com o documento.`
      : `Orçamento de ${fornecedorNome} registrado.`,
  };
}

const MSG_FORNECEDOR_REPETIDO =
  "Já há um orçamento deste fornecedor no pedido. Os 3 orçamentos são de fornecedores diferentes.";

/** O arquivo do orçamento entra em Documentos como "Cotação do fornecedor". */
async function gravarDocumentoDoOrcamento(
  supabase: ClienteSupabase,
  pedidoId: number,
  fornecedorNome: string,
  arquivo: File,
): Promise<{ erro: string | null; id: number | null }> {
  const u = await usuarioAtual();
  // leitura-sem-aviso: o status só carimba a etapa no documento
  const { data: pedido } = await supabase.from("pedidos_internos").select("status").eq("id", pedidoId).single();
  const gravado = await gravarAnexoPedidoComId(supabase, {
    pedidoId,
    etapa: (pedido as { status?: string } | null)?.status ?? null,
    tipo: "proposta",
    titulo: `Orçamento: ${fornecedorNome}`.slice(0, 200),
    arquivo,
    url: null,
    observacao: null,
    usuario: u?.email ?? null,
  });
  if (!gravado.erro && !gravado.id) {
    return { erro: "O documento foi enviado, mas não deu para ligá-lo ao orçamento. Ligue-o pela lista do orçamento.", id: null };
  }
  return gravado;
}

/** Desfaz um documento recém-gravado quando o orçamento não entrou. */
async function descartarAnexo(supabase: ClienteSupabase, pedidoId: number, anexoId: number) {
  // leitura-sem-aviso: limpeza por melhor esforço; o erro original já volta para a tela
  const { data } = await supabase
    .from("pedidos_internos_anexos")
    .select("storage_bucket, storage_path")
    .eq("id", anexoId)
    .eq("pedido_interno_id", pedidoId)
    .maybeSingle();
  const linha = data as { storage_bucket?: string | null; storage_path?: string | null } | null;
  if (linha?.storage_bucket && linha.storage_path) await supabase.storage.from(linha.storage_bucket).remove([linha.storage_path]);
  // escrita-sem-conferencia: limpeza por melhor esforço; o erro original já volta para a tela
  await supabase.from("pedidos_internos_anexos").delete().eq("id", anexoId).eq("pedido_interno_id", pedidoId);
}

/**
 * Bug 3 de 27/11/2026: liga um documento a um orçamento já registrado, com
 * arquivo novo ou um documento que já está em Documentos.
 */
export async function anexarDocumentoOrcamento(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await podeRegistrarOrcamentos())) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const orcamentoId = Number(formData.get("orcamento_id"));
  if (!pedidoId || !orcamentoId) return { ok: false, message: "Orçamento não informado." };
  const arquivo = arquivosDoCampo(formData, "arquivo")[0] ?? null;
  let anexoId = numero(formData, "anexo_id");
  if (!arquivo && !anexoId) return { ok: false, message: "Escolha o arquivo do orçamento." };
  const recusado = arquivo ? motivoArquivosRecusados([arquivo]) : null;
  if (recusado) return { ok: false, message: recusado };
  const supabase = await createClientUntyped();
  const { data: orcamento, error: orcamentoError } = await supabase
    .from("pedidos_internos_cotacoes")
    .select("fornecedor_nome")
    .eq("id", orcamentoId)
    .eq("pedido_interno_id", pedidoId)
    .maybeSingle();
  const semOrcamento = avisoDeLeitura("este orçamento", { error: orcamentoError });
  if (semOrcamento) return { ok: false, message: semOrcamento };
  const fornecedorNome = (orcamento as { fornecedor_nome?: string } | null)?.fornecedor_nome;
  if (!fornecedorNome) return { ok: false, message: "O orçamento não está mais neste pedido. A tela foi atualizada." };
  let anexoNovo: number | null = null;
  if (arquivo) {
    const gravado = await gravarDocumentoDoOrcamento(supabase, pedidoId, fornecedorNome, arquivo);
    if (gravado.erro) return { ok: false, message: gravado.erro };
    anexoId = anexoNovo = gravado.id;
  }
  const { data: ligados, error } = await supabase
    .from("pedidos_internos_cotacoes")
    .update({ anexo_id: anexoId })
    .eq("id", orcamentoId)
    .eq("pedido_interno_id", pedidoId)
    .select("id");
  if (error || semLinhasAfetadas(ligados)) {
    if (anexoNovo) await descartarAnexo(supabase, pedidoId, anexoNovo);
    revalidatePath(`/pedido/${pedidoId}`);
    return {
      ok: false,
      message: error ? mensagemDoBanco(error) : "Nada foi ligado: o orçamento já não está neste pedido. A tela foi atualizada.",
    };
  }
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: `Documento ligado ao orçamento de ${fornecedorNome}.` };
}

/** Remove um orçamento lançado por engano (fica na auditoria). O escolhido não sai. */
export async function removerOrcamento(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await podeRegistrarOrcamentos())) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const orcamentoId = Number(formData.get("orcamento_id"));
  const supabase = await createClientUntyped();
  const { data: removidos, error } = await supabase
    .from("pedidos_internos_cotacoes")
    .delete()
    .eq("id", orcamentoId)
    .eq("pedido_interno_id", pedidoId)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath(`/pedido/${pedidoId}`);
  if (semLinhasAfetadas(removidos)) {
    return { ok: false, message: "Nada foi removido: o orçamento escolhido não sai, e um orçamento já removido não está mais na lista. A tela foi atualizada." };
  }
  return { ok: true, message: "Orçamento removido." };
}

/** Escolhe o orçamento vencedor; fora do menor valor, com justificativa. */
export async function escolherOrcamento(_prev: FormState, formData: FormData): Promise<FormState> {
  // 0189: quem pediu escolhe na cotação; o banco confere o caso
  if (!(await podeRegistrarOrcamentos())) return SEM_PERMISSAO;
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const orcamentoId = Number(formData.get("orcamento_id"));
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("escolher_orcamento_pedido_interno", {
    p_cotacao_id: orcamentoId,
    p_justificativa: texto(formData, "justificativa"),
  });
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  revalidatePath(`/pedido/${pedidoId}`);
  return { ok: true, message: "Orçamento escolhido e registrado nas aprovações." };
}
