import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

type DocumentoAberto = { ok: true; conteudo: Blob; nome: string } | { ok: false; message: string };

/** Abre um documento que já está no pedido, com a permissão da pessoa (RLS da tabela e do Storage). */
export async function abrirDocumentoDoPedido(supabase: SupabaseClient, pedidoId: number, anexoId: number): Promise<DocumentoAberto> {
  const { data: anexo, error: falhou } = await supabase
    .from("pedidos_internos_anexos")
    .select("titulo, storage_bucket, storage_path")
    .eq("id", anexoId)
    .eq("pedido_interno_id", pedidoId)
    .maybeSingle();
  const guardado = anexo as { titulo: string | null; storage_bucket: string | null; storage_path: string | null } | null;
  if (falhou) return { ok: false, message: "Não foi possível ler o documento do pedido. Tente de novo." };
  if (!guardado) return { ok: false, message: "O documento não está mais neste pedido. Recarregue a página." };
  if (!guardado.storage_bucket || !guardado.storage_path) {
    return { ok: false, message: "Este documento é só um link, sem arquivo para ler." };
  }
  const { data: conteudo, error } = await supabase.storage.from(guardado.storage_bucket).download(guardado.storage_path);
  if (error || !conteudo) return { ok: false, message: "Não foi possível abrir o documento guardado. Escolha o arquivo de novo." };
  return { ok: true, conteudo, nome: guardado.titulo ?? "documento" };
}
