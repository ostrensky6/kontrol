"use server";

import { revalidatePath } from "next/cache";
import { falha, sucesso, type EstadoAcao } from "@/lib/erros";
import { clienteDoLinkPublico } from "@/lib/orcamento/cliente-link-publico";
import { ehTipoResposta, mensagemDoMotivo } from "@/lib/orcamento/resposta-cliente";

const FALHA_ENVIO = "Não foi possível enviar agora. Tente de novo em instantes.";

/**
 * Pedido de ajuste ou recusa do cliente pelo link, sem login (0202). A situação
 * da proposta não muda aqui: a equipe é avisada e registra o que decidir.
 */
export async function responderPropostaPublica(_estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const campo = (nome: string) => String(formData.get(nome) ?? "").trim();
  const token = campo("token");
  const tipo = formData.get("tipo");
  if (!token || !ehTipoResposta(tipo)) return falha(mensagemDoMotivo("indisponivel"));

  let resultado: { registrada?: boolean; motivo?: string; versao_id?: number } | null;
  try {
    const supabase = await clienteDoLinkPublico();
    const { data, error } = await supabase.rpc("responder_orcamento_publico", {
      p_token: token,
      p_tipo: tipo,
      p_nome: campo("nome"),
      p_mensagem: campo("mensagem") || undefined,
    });
    if (error) throw new Error(error.message);
    resultado = data as typeof resultado;
  } catch (erro) {
    // quem lê é o cliente: a causa fica no registro do servidor
    console.error("Resposta pelo link público falhou:", erro instanceof Error ? erro.message : erro);
    return falha(FALHA_ENVIO);
  }
  if (!resultado?.registrada) return falha(mensagemDoMotivo(resultado?.motivo));

  revalidatePath(`/aprovar/${token}`);
  if (resultado.versao_id) revalidatePath(`/orcamento/final/${resultado.versao_id}`);
  return sucesso(tipo === "ajuste" ? "Pedido de ajuste enviado. A equipe foi avisada." : "Resposta enviada. A equipe foi avisada.");
}
