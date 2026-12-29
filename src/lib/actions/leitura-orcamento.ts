"use server";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import { temPapel } from "@/lib/auth/roles";
import { rotuloQuantidadeItem } from "@/lib/estoque/quantidade-compra";
import { hojeIso } from "@/lib/formatters";
import { SO_PDF_OU_FOTO, arquivoParaIa, type ArquivoIa } from "@/lib/ia/arquivo";
import type { RespostaIa } from "@/lib/ia/preencher";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { motivoArquivosRecusados } from "@/lib/pedido/anexos";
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
import { createClientUntyped } from "@/lib/supabase/server";

type ItemLido = {
  especificacao: string | null;
  quantidade: number | string | null;
  quantidade_em: string | null;
  conteudo_embalagem: number | string | null;
  unidade: string | null;
  insumos: { especificacao: string | null; unidade: string | null; tipo_embalagem: string | null } | null;
};

/** A mesma pergunta na cotação e no teste: o que vale em um vale no outro. */
function perguntarOrcamento(arquivo: ArquivoIa, itens: ItemPedidoParaLeitura[]) {
  return consultarIaEmCampos("ler_orcamento", {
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
    const { data: anexo } = await supabase
      .from("pedidos_internos_anexos")
      .select("titulo, storage_bucket, storage_path")
      .eq("id", anexoId)
      .eq("pedido_interno_id", pedidoId)
      .maybeSingle();
    const guardado = anexo as { titulo: string | null; storage_bucket: string | null; storage_path: string | null } | null;
    if (!guardado) return { ok: false, message: "O documento não está mais neste pedido. Recarregue a página." };
    if (!guardado.storage_bucket || !guardado.storage_path) {
      return { ok: false, message: "Este documento é só um link, sem arquivo para ler." };
    }
    const { data: conteudo, error } = await supabase.storage.from(guardado.storage_bucket).download(guardado.storage_path);
    if (error || !conteudo) return { ok: false, message: "Não foi possível abrir o documento guardado. Escolha o arquivo de novo." };
    documento = { conteudo, nome: guardado.titulo ?? "documento" };
  }
  const arquivo = await arquivoParaIa(documento.conteudo, documento.nome);
  if (!arquivo) return { ok: false, message: SO_PDF_OU_FOTO };

  const [itens, fornecedores, cotacoes] = await Promise.all([
    supabase
      .from("pedidos_internos_itens")
      .select("especificacao, quantidade, quantidade_em, conteudo_embalagem, unidade, insumos(especificacao, unidade, tipo_embalagem)")
      .eq("pedido_interno_id", pedidoId)
      .order("id"),
    supabase.from("fornecedores").select("id, nome, cnpj").eq("ativo", true),
    supabase.from("pedidos_internos_cotacoes").select("fornecedor_nome").eq("pedido_interno_id", pedidoId),
  ]);
  if (itens.error || fornecedores.error || cotacoes.error) {
    return { ok: false, message: "Não foi possível ler os itens do pedido para comparar. Tente de novo." };
  }
  const itensDoPedido = ((itens.data ?? []) as unknown as ItemLido[]).map((item) => ({
    nome: (item.insumos?.especificacao ?? item.especificacao ?? "").trim(),
    quantidade: Number(item.quantidade ?? 0),
    conteudo: item.quantidade_em === "embalagem" ? Number(item.conteudo_embalagem) || null : null,
    rotulo: rotuloQuantidadeItem(item, item.insumos ?? item.unidade),
  }));

  const resposta = await perguntarOrcamento(arquivo, itensDoPedido);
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
  const resposta = await perguntarOrcamento(arquivo, []);
  if (!resposta.ok) return resposta;
  return { ok: true, ...conferirLeitura(resposta.dados, { fornecedores: fornecedores.data ?? [], hoje: hojeIso() }) };
}
