"use server";

import { revalidatePath } from "next/cache";
import { pode } from "@/lib/auth/permissao-efetiva";
import { lerPercentuais, PERCENTUAIS_CUSTEIO, temPercentualCusteio } from "@/lib/cadastros/percentuais-custeio";
import { mensagemDoBanco } from "@/lib/erros";
import { createClientUntyped } from "@/lib/supabase/server";
import type { FormState } from "./cadastros";

/** Salva de uma vez as porcentagens de Técnicos ou de Overhead que mudaram na tela. */
export async function salvarPercentuaisCusteio(_prev: FormState, formData: FormData): Promise<FormState> {
  const slug = String(formData.get("slug") ?? "");
  if (!temPercentualCusteio(slug)) return { ok: false, message: "Cadastro inválido." };
  if (!(await pode("cadastros.editar"))) return { ok: false, message: "Seu perfil não tem permissão para editar este cadastro." };

  const { mudancas, erros } = lerPercentuais(formData);
  if (Object.keys(erros).length > 0) return { ok: false, message: "Verifique os campos destacados.", errors: erros };
  if (mudancas.length === 0) return { ok: true, message: "Nenhuma porcentagem mudou." };

  const { tabela, coluna } = PERCENTUAIS_CUSTEIO[slug];
  const supabase = await createClientUntyped();
  const resultados = await Promise.all(mudancas.map(async ({ id, antes, depois }) => {
    // só grava se o valor ainda é o que estava na tela: não passa por cima de outra pessoa
    const { data, error } = await supabase
      .from(tabela)
      .update({ [coluna]: depois })
      .eq("id", id)
      .eq(coluna, antes)
      .select("id");
    const nome = String(formData.get(`nome_${id}`) ?? "").trim() || `registro ${id}`;
    if (error) return `${nome} (${mensagemDoBanco(error)})`;
    return data?.length ? null : `${nome} (mudou depois que você abriu a tela, ou seu perfil não pode editar)`;
  }));
  const foraDaGravacao = resultados.filter((r): r is string => r !== null);

  const salvas = mudancas.length - foraDaGravacao.length;
  if (salvas > 0) {
    for (const caminho of [`/cadastros/${slug}`, "/custeio", "/analises", "/orcamento", "/planejamento", "/"]) revalidatePath(caminho);
  }
  const resumo = `${salvas} ${salvas === 1 ? "porcentagem salva" : "porcentagens salvas"}.`;
  return foraDaGravacao.length === 0
    ? { ok: true, message: resumo }
    : { ok: false, message: `${resumo} Ficou de fora: ${foraDaGravacao.join("; ")}. Atualize a página e confira.` };
}
