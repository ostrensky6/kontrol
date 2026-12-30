"use server";

import { revalidatePath } from "next/cache";

import { falha, mensagemDoBanco, sucesso, type EstadoAcao } from "@/lib/erros";
import { recusaSemPermissao } from "@/lib/orcamento/permissao-acao";
import { createClient } from "@/lib/supabase/server";

/**
 * Apagar um orçamento pela lista (Antonio, 30/12/2026). O banco (0204) guarda a
 * cópia, confere quem pode apagar proposta que já foi ao cliente e recusa quando
 * há planejamento aberto; aqui só passam a escolha e a confirmação da pessoa.
 */
export async function excluirOrcamento(_estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const demandaId = Number(formData.get("demanda_id"));
  if (!Number.isInteger(demandaId) || demandaId <= 0) return falha("Orçamento não identificado.");
  const recusa = await recusaSemPermissao("cancelar_documento");
  if (recusa) return recusa;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("excluir_orcamento", {
    p_demanda_id: demandaId,
    p_motivo: String(formData.get("motivo") ?? "").trim() || undefined,
    p_ciente_enviado: formData.get("ciente_enviado") === "on",
  });
  if (error) return falha(mensagemDoBanco(error, "Não foi possível apagar o orçamento. Tente de novo."));
  const titulo = (data as { titulo?: string } | null)?.titulo;
  if (!titulo) return falha("O banco não confirmou a exclusão. Atualize a página para conferir.");
  // some da lista, do histórico, do painel do projeto e do sino
  revalidatePath("/", "layout");
  return sucesso(`Orçamento “${titulo}” apagado. Uma cópia ficou guardada.`);
}
