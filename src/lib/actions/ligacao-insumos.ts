"use server";

import { revalidatePath } from "next/cache";
import { lerLigacoes } from "@/lib/analises/ligacao-insumos";
import { pode } from "@/lib/auth/permissao-efetiva";
import { mensagemDoBanco } from "@/lib/erros";
import { quantos } from "@/lib/plural";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./cadastros";

/** Liga ao cadastro, de uma vez, todas as linhas de receita dos insumos marcados na tela. */
export async function ligarInsumosDasReceitas(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await pode("analises.editar"))) {
    return { ok: false, message: "Seu perfil não tem permissão para editar análises. Peça a permissão “Editar análises” à coordenação." };
  }
  const { ligacoes, semEscolha } = lerLigacoes(formData);
  if (semEscolha.length > 0) return { ok: false, message: `Escolha o item do cadastro para: ${semEscolha.join("; ")}.` };
  if (ligacoes.length === 0) return { ok: false, message: "Marque ao menos um insumo para ligar." };

  const supabase = await createClient();
  const analises = new Set<string>();
  const foraDaGravacao: string[] = [];
  let ligados = 0;
  let linhasLigadas = 0;
  for (const { nome, insumoId, linhas } of ligacoes) {
    // só a linha que continua sem ligação: não troca o que outra pessoa já escolheu
    const { data, error } = await supabase
      .from("insumo_analise")
      .update({ insumo_id: insumoId })
      .in("id", linhas)
      .is("insumo_id", null)
      .select("id, codigo_analise");
    if (error) foraDaGravacao.push(`${nome} (${mensagemDoBanco(error)})`);
    else if (!data?.length) foraDaGravacao.push(`${nome} (já foi ligado por outra pessoa, ou seu perfil não pode editar)`);
    else {
      ligados += 1;
      linhasLigadas += data.length;
      for (const linha of data) analises.add(linha.codigo_analise);
    }
  }

  if (ligados > 0) {
    for (const codigo of analises) revalidatePath(`/analises/${codigo}`);
    for (const caminho of ["/analises", "/analises/ligar-insumos", "/insumos", "/custeio", "/cadastros/qualidade", "/orcamento"]) revalidatePath(caminho);
  }
  const resumo = `${quantos(ligados, "insumo ligado", "insumos ligados")}: ${quantos(linhasLigadas, "linha de receita", "linhas de receita")} em ${quantos(analises.size, "análise")}.`;
  if (foraDaGravacao.length === 0) return { ok: true, message: resumo };
  const fora = `Ficou de fora: ${foraDaGravacao.join("; ")}.`;
  return { ok: false, message: ligados > 0 ? `${resumo} ${fora}` : fora };
}
