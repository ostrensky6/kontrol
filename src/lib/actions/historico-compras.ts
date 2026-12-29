"use server";

import { revalidatePath } from "next/cache";

import { minhasPermissoes } from "@/lib/auth/permissao-efetiva";
import {
  PALAVRA_DE_CONFIRMACAO,
  doFormulario,
  emPartes,
  fraseDosLotes,
  problemaDoPeriodo,
  quantosSaem,
} from "@/lib/compras/historico";
import { falha, mensagemDoBanco, sucesso, type EstadoAcao } from "@/lib/erros";
import { createClientUntyped } from "@/lib/supabase/server";

const texto = (form: FormData, campo: string) => String(form.get(campo) ?? "").trim();

/**
 * Apagar o histórico de compras (Antonio, 29/12/2026): os pedidos e as compras
 * que a tela mostrou marcados. O banco confere de novo se são processos
 * inteiros, copia tudo para "Limpezas feitas" e só então apaga; estoque, saldo e
 * custos não mudam (0201).
 */
export async function apagarHistoricoCompras(_prev: EstadoAcao, form: FormData): Promise<EstadoAcao> {
  if (!(await minhasPermissoes()).admin) return falha("Só o administrador apaga o histórico de compras.");
  if (texto(form, "confirmacao").toUpperCase() !== PALAVRA_DE_CONFIRMACAO) {
    return falha(`Digite ${PALAVRA_DE_CONFIRMACAO} para confirmar.`);
  }
  const processos = doFormulario(form.get("processos"));
  if (!processos) return falha("A lista não chegou inteira. Atualize a página e tente de novo.");
  if (processos.length === 0) return falha("Nada escolhido para apagar.");
  const periodo = { tudo: form.get("tudo") === "1", de: texto(form, "de"), ate: texto(form, "ate") };
  const problema = problemaDoPeriodo(periodo);
  if (problema) return falha(problema);

  const supabase = await createClientUntyped();
  const feito = { pedidos: 0, compras: 0, lotes: 0 };
  for (const parte of emPartes(processos)) {
    const { data, error } = await supabase.rpc("apagar_historico_compras", {
      p_pedidos: parte.pedidos,
      p_compras: parte.compras,
      p_incluir_andamento: form.get("incluir_andamento") === "1",
      p_de: periodo.tudo ? null : periodo.de || null,
      p_ate: periodo.tudo ? null : periodo.ate || null,
      p_motivo: texto(form, "motivo") || null,
    });
    if (error) {
      const motivo = mensagemDoBanco(error, "Não foi possível apagar. Tente de novo; se continuar, escolha um período menor.");
      if (feito.pedidos + feito.compras === 0) return falha(motivo);
      revalidatePath("/", "layout");
      return falha(`Já saíram ${quantosSaem(feito)}, com a cópia guardada; o resto parou. ${motivo}`);
    }
    const resumo = data as { pedidos?: number; compras?: number; lotes?: unknown[] } | null;
    feito.pedidos += Number(resumo?.pedidos ?? 0);
    feito.compras += Number(resumo?.compras ?? 0);
    feito.lotes += resumo?.lotes?.length ?? 0;
  }
  // some de Compras, Pedidos, Projetos, Início e do sino
  revalidatePath("/", "layout");
  return sucesso(`Histórico apagado: ${quantosSaem(feito)}. ${fraseDosLotes(feito.lotes)} A cópia está em Limpezas feitas, aqui embaixo.`);
}
