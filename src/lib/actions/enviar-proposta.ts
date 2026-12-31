"use server";

import { revalidatePath } from "next/cache";

import { falha, relatarErroTecnico, sucesso, type EstadoAcao } from "@/lib/erros";
import { hojeIso } from "@/lib/formatters";
import {
  conferirContaDaProposta,
  contaDaProposta,
  enviarEmailDaProposta,
  motivoDaFalha,
} from "@/lib/notifications/email-proposta";
import { resolverIdentidadeComAviso } from "@/lib/orcamento/identidade-institucional";
import { gravarLinkPublico } from "@/lib/orcamento/link-publico";
import { ehEmail } from "@/lib/orcamento/mensagem-cliente";
import { recusaSemPermissao } from "@/lib/orcamento/permissao-acao";
import { STATUS_APROVADOS, STATUS_VIVOS, estaVencida } from "@/lib/orcamento/transicoes-versao";
import { origemPublicaKontrol } from "@/lib/scanner/origem";
import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import { createClient } from "@/lib/supabase/server";
import { registrarEvento } from "./eventos";

const campo = (formData: FormData, nome: string) => String(formData.get(nome) ?? "").trim();
const EM_VIGOR: readonly string[] = [...STATUS_VIVOS, ...STATUS_APROVADOS];

const SEM_CONTA = "O envio pelo Kontrol ainda não está ligado: falta a senha do e-mail na Vercel.";

function relatar(erro: unknown) {
  const { code, message } = (erro ?? {}) as { code?: string; message?: string };
  relatarErroTecnico({ code, message: `Envio da proposta por e-mail: ${message ?? "falha desconhecida"}` });
}

/** Entra na conta que envia as propostas e sai: confere a senha de app sem mandar e-mail. */
export async function conferirEmailDasPropostas(): Promise<EstadoAcao> {
  const recusa = await recusaSemPermissao("emitir_final");
  if (recusa) return recusa;
  const conta = contaDaProposta();
  if (!conta) return falha(SEM_CONTA);
  try {
    await conferirContaDaProposta(conta);
  } catch (erro) {
    relatar(erro);
    return falha(motivoDaFalha(erro));
  }
  return sucesso(`Tudo certo: o Kontrol entrou na conta ${conta.endereco}. Nenhum e-mail foi enviado.`);
}

/**
 * Manda a proposta ao cliente com a mensagem que a pessoa conferiu na tela. Entra
 * na conta de e-mail antes de criar o link; se o envio falhar depois, o link é
 * revogado. Enviada, a proposta passa a "Enviada ao cliente" e o destinatário
 * fica no histórico.
 */
export async function enviarPropostaPorEmail(_estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const recusa = await recusaSemPermissao("emitir_final");
  if (recusa) return recusa;
  const versaoId = Number(formData.get("versao_id"));
  if (!Number.isInteger(versaoId) || versaoId <= 0) return falha("Proposta não identificada.");
  const para = campo(formData, "para");
  if (!ehEmail(para)) return falha("Informe o e-mail do cliente, um endereço só.");
  const assunto = campo(formData, "assunto").replace(/\s+/g, " ");
  const corpo = campo(formData, "corpo").replace(/\r\n/g, "\n");
  if (!assunto || !corpo) return falha("Preencha o assunto e a mensagem.");
  if (assunto.length > 200 || corpo.length > 5000) return falha("Mensagem longa demais. Encurte antes de enviar.");
  const conta = contaDaProposta();
  if (!conta) return falha(SEM_CONTA);

  const supabase = await createClient();
  const { data: versao, error } = await supabase
    .from("orcamento_final_versoes")
    .select("id, numero, versao, status, valido_ate, demanda_id")
    .eq("id", versaoId)
    .maybeSingle();
  const semVersao = avisoDeLeitura("esta proposta", { error });
  if (semVersao) return falha(semVersao);
  if (!versao) return falha("Proposta não encontrada.");
  if (estaVencida(versao.valido_ate, hojeIso())) return falha("Proposta vencida: emita uma nova versão antes de enviar.");
  const [{ data: outras, error: erroOutras }, { data: demanda, error: erroDemanda }] = await Promise.all([
    supabase.from("orcamento_final_versoes").select("numero, versao, status").eq("demanda_id", versao.demanda_id).gt("versao", versao.versao),
    supabase.from("demandas_propostas").select("instituicao").eq("id", versao.demanda_id).maybeSingle(),
  ]);
  const semDados = avisoDeLeitura("os dados desta proposta", { error: erroOutras ?? erroDemanda });
  if (semDados) return falha(semDados);
  const maisNova = (outras ?? []).find((v) => EM_VIGOR.includes(v.status));
  if (maisNova) return falha(`A versão ${maisNova.numero} desta proposta está em vigor. Envie a versão em vigor.`);
  const origem = await origemPublicaKontrol();
  if (!origem) return falha("Não foi possível montar o endereço da proposta. Atualize a página e tente de novo.");

  try {
    await conferirContaDaProposta(conta);
  } catch (erro) {
    relatar(erro);
    return falha(motivoDaFalha(erro));
  }
  const link = await gravarLinkPublico(supabase, versaoId);
  if ("erro" in link) return falha(link.erro);
  try {
    await enviarEmailDaProposta(conta, {
      para,
      empresa: resolverIdentidadeComAviso(demanda?.instituicao).identidade.nomeLegal,
      mensagem: { assunto, corpo },
      link: `${origem}${link.caminho}`,
    });
  } catch (erro) {
    relatar(erro);
    const { data: revogado, error: erroRevogar } = await supabase
      .from("orcamento_projeto_links")
      .update({ revogado: true })
      .eq("id", link.linkId)
      .select("id");
    if (!erroRevogar && revogado?.length) return falha(motivoDaFalha(erro));
    if (erroRevogar) relatar(erroRevogar);
    revalidatePath(`/orcamento/final/${versaoId}`);
    return falha(`${motivoDaFalha(erro)} O link criado continua valendo. Revogue em “Link de aprovação do cliente”.`);
  }

  const registro = `Enviada por e-mail a ${para}.`;
  let aviso = "";
  if (versao.status === "emitido") {
    const { error: erroSituacao } = await supabase.rpc("transicionar_orcamento_final", {
      p_versao_id: versaoId,
      p_status_destino: "enviado",
      p_motivo: registro,
    });
    if (erroSituacao) {
      relatar(erroSituacao);
      aviso = " A situação não mudou sozinha: registre “Enviada ao cliente” em “Registrar retorno do cliente”, nesta página.";
    }
  } else {
    await registrarEvento("orcamento_final", versaoId, versao.status, versao.status, registro);
  }
  revalidatePath(`/orcamento/final/${versaoId}`);
  revalidatePath("/orcamento/demandas");
  revalidatePath("/orcamento/historico");
  return sucesso(`Proposta ${versao.numero} enviada a ${para}.${aviso}`);
}
