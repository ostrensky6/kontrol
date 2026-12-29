"use server";

import { revalidatePath } from "next/cache";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import { temPapel, usuarioAtual } from "@/lib/auth/roles";
import { hojeIso } from "@/lib/formatters";
import { SO_PDF_OU_FOTO, arquivoParaIa, type ArquivoIa } from "@/lib/ia/arquivo";
import type { RespostaIa } from "@/lib/ia/preencher";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { motivoArquivosRecusados } from "@/lib/pedido/anexos";
import { leituraDoMotor, leituraGuardada, precisaLer } from "@/lib/pedido/comparar-orcamentos";
import { abrirDocumentoDoPedido } from "@/lib/pedido/documento-guardado";
import { lerItensDoPedido } from "@/lib/pedido/itens-comparados-dados";
import {
  ESQUEMA_ORCAMENTO,
  INSTRUCOES_ORCAMENTO,
  conferirLeitura,
  interpretarOrcamento,
  mensagemOrcamento,
  type CampoOrcamento,
  type ItemPedidoParaLeitura,
  type LeituraParaConferir,
} from "@/lib/pedido/leitura-orcamento";
import { guardarLeitura, lerLeituras } from "@/lib/pedido/leituras-dados";
import { lerOrcamentos } from "@/lib/pedido/orcamentos";
import { quantos } from "@/lib/plural";
import { createClientUntyped } from "@/lib/supabase/server";

/** A mesma pergunta na cotação, na comparação e no teste: o que vale em um vale nos outros. */
function perguntarOrcamento(funcao: "ler_orcamento" | "comparar_orcamentos", arquivo: ArquivoIa, itens: ItemPedidoParaLeitura[]) {
  return consultarIaEmCampos(funcao, {
    instrucoes: INSTRUCOES_ORCAMENTO,
    mensagem: mensagemOrcamento(itens),
    maxTokens: 8_000,
    arquivo,
    esquema: ESQUEMA_ORCAMENTO,
  });
}

/**
 * Lê o orçamento do fornecedor (arquivo escolhido na tela ou documento que já
 * está no pedido) e devolve os valores do formulário. Não grava nada: quem
 * registra é a pessoa, depois de conferir.
 */
export async function lerOrcamentoComIa(formData: FormData): Promise<RespostaIa<CampoOrcamento>> {
  if (!(await pode("pedido.aprovar")) && !(await pode("pedido.criar"))) return semPermissao("pedido.criar");
  const pedidoId = Number(formData.get("pedido_interno_id"));
  const supabase = await createClientUntyped();

  let documento: { conteudo: Blob; nome: string };
  const enviado = formData.get("arquivo");
  if (enviado instanceof File && enviado.size > 0) {
    const recusado = motivoArquivosRecusados([enviado]);
    if (recusado) return { ok: false, message: recusado };
    documento = { conteudo: enviado, nome: enviado.name };
  } else {
    const anexoId = Number(formData.get("anexo_id"));
    if (!anexoId) return { ok: false, message: "Escolha primeiro o documento do orçamento." };
    const guardado = await abrirDocumentoDoPedido(supabase, pedidoId, anexoId);
    if (!guardado.ok) return guardado;
    documento = guardado;
  }
  const arquivo = await arquivoParaIa(documento.conteudo, documento.nome);
  if (!arquivo) return { ok: false, message: SO_PDF_OU_FOTO };

  const [itens, fornecedores, cotacoes] = await Promise.all([
    lerItensDoPedido(supabase, pedidoId),
    supabase.from("fornecedores").select("id, nome, cnpj").eq("ativo", true),
    supabase.from("pedidos_internos_cotacoes").select("fornecedor_nome").eq("pedido_interno_id", pedidoId),
  ]);
  if (itens.error || fornecedores.error || cotacoes.error) {
    return { ok: false, message: "Não foi possível ler os itens do pedido para comparar. Tente de novo." };
  }
  const itensDoPedido = itens.data;

  const resposta = await perguntarOrcamento("ler_orcamento", arquivo, itensDoPedido);
  if (!resposta.ok) return resposta;
  return {
    ok: true,
    ...interpretarOrcamento(resposta.dados, {
      itens: itensDoPedido,
      fornecedores: (fornecedores.data ?? []) as { id: number; nome: string; cnpj: string | null }[],
      jaRegistrados: ((cotacoes.data ?? []) as { fornecedor_nome: string }[]).map((c) => c.fornecedor_nome),
      hoje: hojeIso(),
    }),
  };
}

/** Além disso, a espera passaria do limite da página. */
const MAXIMO_DE_LEITURAS = 6;

/**
 * Lê os documentos dos orçamentos do pedido que ainda não foram lidos e guarda
 * a leitura, para a tela comparar item por item. Não muda orçamento nem escolha.
 * `deNovo` lê todos outra vez.
 */
export async function compararOrcamentosComIa(pedidoId: number, { deNovo = false }: { deNovo?: boolean } = {}): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClientUntyped();
  // a RLS decide: quem não vê o pedido não acha orçamento nem documento
  const [itens, orcamentos, usuario] = await Promise.all([lerItensDoPedido(supabase, pedidoId), lerOrcamentos(supabase, pedidoId), usuarioAtual()]);
  if (itens.error || !orcamentos) return { ok: false, message: "Não foi possível ler os orçamentos do pedido. Tente de novo." };
  const comDocumento = orcamentos.filter((orcamento): orcamento is typeof orcamento & { anexo_id: number } => orcamento.anexo_id !== null);
  if (!itens.data.length || comDocumento.length < 2) {
    return { ok: false, message: "A comparação precisa de pelo menos dois orçamentos com o documento." };
  }
  const guardadas = await lerLeituras(supabase, "orcamento", comDocumento.map((orcamento) => orcamento.anexo_id));
  if (!guardadas) return { ok: false, message: "Não foi possível ver o que já foi lido. Tente de novo." };
  const lidas = new Map(guardadas.map((leitura) => [leitura.anexoId, leituraGuardada(leitura.dados)]));
  const falta = comDocumento.filter((orcamento) => deNovo || precisaLer(lidas.get(orcamento.anexo_id), itens.data)).slice(0, MAXIMO_DE_LEITURAS);

  const falhas = (
    await Promise.all(
      falta.map(async ({ anexo_id, fornecedor_nome }) => {
        const falha = (motivo: string) => `${fornecedor_nome}: ${motivo}`;
        const documento = await abrirDocumentoDoPedido(supabase, pedidoId, anexo_id);
        if (!documento.ok) return falha(documento.message);
        const arquivo = await arquivoParaIa(documento.conteudo, documento.nome);
        if (!arquivo) return falha("a leitura aceita PDF ou foto (JPG, PNG ou WebP).");
        const resposta = await perguntarOrcamento("comparar_orcamentos", arquivo, itens.data);
        if (!resposta.ok) return falha(resposta.message);
        const leitura = leituraDoMotor(resposta.dados, itens.data);
        if (!leitura.linhas.length) return falha("não consegui ler os itens deste documento.");
        return (await guardarLeitura("orcamento", anexo_id, leitura, usuario?.id ?? null)) ? null : falha("a leitura não foi guardada. Tente de novo.");
      }),
    )
  ).filter((falha) => falha !== null);

  revalidatePath(`/pedido/${pedidoId}`);
  if (falhas.length) return { ok: false, message: falhas.join(" ") };
  return { ok: true, message: falta.length ? `Li ${quantos(falta.length, "orçamento")}.` : "Os orçamentos já estavam lidos." };
}

/**
 * Teste da leitura em Configurações: a mesma consulta da cotação, sem pedido.
 * Mostra tudo o que a IA leu e não grava nada além do uso.
 */
export async function testarLeituraOrcamento(formData: FormData): Promise<({ ok: true } & LeituraParaConferir) | { ok: false; message: string }> {
  if (!(await temPapel("admin"))) return { ok: false, message: "Só o administrador testa a leitura de orçamento." };
  const enviado = formData.get("arquivo");
  if (!(enviado instanceof File) || enviado.size === 0) return { ok: false, message: "Escolha primeiro o documento do orçamento." };
  const recusado = motivoArquivosRecusados([enviado]);
  if (recusado) return { ok: false, message: recusado };
  const arquivo = await arquivoParaIa(enviado, enviado.name);
  if (!arquivo) return { ok: false, message: SO_PDF_OU_FOTO };

  const supabase = await createClientUntyped();
  const fornecedores = await supabase.from("fornecedores").select("id, nome, cnpj").eq("ativo", true);
  if (fornecedores.error) return { ok: false, message: "Não foi possível ler os fornecedores para comparar. Tente de novo." };
  const resposta = await perguntarOrcamento("ler_orcamento", arquivo, []);
  if (!resposta.ok) return resposta;
  return { ok: true, ...conferirLeitura(resposta.dados, { fornecedores: fornecedores.data ?? [], hoje: hojeIso() }) };
}
