"use server";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import { prioridadesDeReposicao } from "@/lib/estoque/prioridade-reposicao";
import { ESQUEMA_PRIORIDADE, INSTRUCOES_PRIORIDADE, fatosDaPrioridade } from "@/lib/estoque/prioridade-reposicao-ia";
import { carregarSituacaoEstoque } from "@/lib/estoque/situacao-dados";
import { hojeIso } from "@/lib/formatters";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { interpretarResumo } from "@/lib/projetos/resumo-ia";
import { createClientUntyped } from "@/lib/supabase/server";

/** Parágrafo sobre "O que pedir primeiro", com a lista lida de novo no servidor. Não grava nada. */
export async function resumirOQuePedirPrimeiro(): Promise<{ ok: true; resumo: string } | { ok: false; message: string }> {
  if (!(await pode("estoque.ver"))) return semPermissao("estoque.ver");
  const hoje = hojeIso();
  const { insumos, lotes, erro } = await carregarSituacaoEstoque(await createClientUntyped(), hoje, { para: "contagem" });
  if (erro) return { ok: false, message: "Não consegui ler o estoque inteiro. Tente de novo." };
  const lista = prioridadesDeReposicao(insumos, lotes, hoje);
  if (!lista.length) return { ok: false, message: "Não há nada para pedir nem perto de vencer agora." };
  const fatos = fatosDaPrioridade(lista, hoje);
  const resposta = await consultarIaEmCampos("prioridade_reposicao", {
    instrucoes: INSTRUCOES_PRIORIDADE,
    mensagem: fatos,
    maxTokens: 2_000,
    esquema: ESQUEMA_PRIORIDADE,
  });
  if (!resposta.ok) return resposta;
  const resumo = interpretarResumo(resposta.dados, fatos);
  return resumo ? { ok: true, resumo } : { ok: false, message: "Descartei o resumo porque ele não batia com os números da lista. Tente de novo." };
}
