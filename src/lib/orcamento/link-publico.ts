import "server-only";
import { createHash, randomBytes } from "node:crypto";

import { mensagemDoBanco } from "@/lib/erros";
import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import type { createClient } from "@/lib/supabase/server";
import { STATUS_VIVOS } from "./transicoes-versao";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/**
 * Cria o link público de aprovação de uma versão (ORC-2). O código bruto volta
 * uma única vez; o banco guarda só o hash SHA-256. Quem chama já conferiu
 * "Orçamentos: Emitir proposta"; a RLS confere de novo.
 */
export async function gravarLinkPublico(
  supabase: Cliente,
  versaoId: number,
): Promise<{ erro: string } | { linkId: number; caminho: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: versao, error: versaoError } = await supabase
    .from("orcamento_final_versoes")
    .select("id, demanda_id, status, valido_ate")
    .eq("id", versaoId)
    .maybeSingle();
  const semVersao = avisoDeLeitura("esta proposta", { error: versaoError });
  if (semVersao) return { erro: semVersao };
  if (!versao) return { erro: "Proposta não encontrada." };
  if (!(STATUS_VIVOS as readonly string[]).includes(versao.status)) {
    return { erro: "Link de aprovação só existe para proposta emitida ou enviada, ainda não aprovada." };
  }
  // Módulo de projeto ativo, quando houver (o link também vale sem ele — 0126).
  const { data: projeto, error: projetoError } = await supabase
    .from("orcamento_projetos")
    .select("id")
    .eq("demanda_id", versao.demanda_id)
    .neq("status", "cancelado")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  const semProjeto = avisoDeLeitura("os custos desta proposta", { error: projetoError });
  if (semProjeto) return { erro: semProjeto };

  const token = randomBytes(24).toString("base64url");
  const { data: link, error } = await supabase
    .from("orcamento_projeto_links")
    .insert({
      orcamento_projeto_id: projeto?.id ?? null,
      orcamento_final_versao_id: versao.id,
      token_hash: createHash("sha256").update(token).digest("hex"),
      criado_por: user?.id ?? null,
    })
    .select("id")
    .single();
  if (error) return { erro: mensagemDoBanco(error) };
  return { linkId: link.id, caminho: `/aprovar/${token}` };
}
