"use server";

import { revalidatePath } from "next/cache";

import { comRetorno } from "@/lib/acoes/com-retorno";
import { falha, mensagemDoBanco, type EstadoAcao } from "@/lib/erros";
import { createClient } from "@/lib/supabase/server";
import { exigirPapelOrcamento } from "@/lib/orcamento/governanca";
import { numeroDigitado } from "@/lib/orcamento/numero-digitado";
import { registrarEvento } from "./eventos";

/** Lançamento em reais: vazio é "nada lançado"; texto que não é número, ou negativo, é recusado. */
function valorLancado(formData: FormData, chave: string, rotulo: string) {
  const valor = numeroDigitado(formData.get(chave));
  if (valor === undefined || (valor !== null && valor < 0)) {
    throw new Error(`${rotulo}: informe um valor em reais, zero ou maior.`);
  }
  return valor;
}

function texto(formData: FormData, chave: string) {
  const valor = String(formData.get(chave) ?? "").trim();
  return valor || null;
}

export async function salvarAcompanhamentoFundos(formData: FormData): Promise<EstadoAcao> {
  return comRetorno(async () => {
    await exigirPapelOrcamento("acompanhar_fundos");

    const versaoId = Number(formData.get("orcamento_final_versao_id"));
    if (!versaoId) return falha("Proposta não informada.");

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const payload = {
      orcamento_final_versao_id: versaoId,
      valor_recebido: valorLancado(formData, "valor_recebido", "Recebido") ?? 0,
      impostos_pagos: valorLancado(formData, "impostos_pagos", "Impostos pagos") ?? 0,
      incubacao_paga: valorLancado(formData, "incubacao_paga", "Incubação paga") ?? 0,
      reserva_gasta: valorLancado(formData, "reserva_gasta", "Baixa da reserva") ?? 0,
      investimento_gasto: valorLancado(formData, "investimento_gasto", "Baixa dos investimentos") ?? 0,
      reserva_saldo_ajustado: valorLancado(formData, "reserva_saldo_ajustado", "Saldo da reserva"),
      investimento_saldo_ajustado: valorLancado(formData, "investimento_saldo_ajustado", "Saldo dos investimentos"),
      saldo_ajustado_motivo: texto(formData, "saldo_ajustado_motivo"),
      observacao: texto(formData, "observacao"),
      atualizado_por: user?.id ?? null,
      atualizado_em: new Date().toISOString(),
    };

    const db = supabase as unknown as {
      from: (table: "orcamento_fundos_acompanhamento") => {
        upsert: (
          value: typeof payload,
          options: { onConflict: string },
        ) => { select: (columns: string) => { single: () => Promise<{ data: { id: number } | null; error: { message: string } | null }> } };
      };
    };

    const { data, error } = await db
      .from("orcamento_fundos_acompanhamento")
      .upsert(payload, { onConflict: "orcamento_final_versao_id" })
      .select("id")
      .single();
    if (error) return falha(mensagemDoBanco(error));

    await registrarEvento(
      "orcamento_fundos",
      data?.id ?? versaoId,
      null,
      "atualizado",
      `Acompanhamento de fundos atualizado para a versão final #${versaoId}.`,
    );

    revalidatePath("/orcamento/fundos");
    revalidatePath("/orcamento");
  }, "Acompanhamento salvo.");
}
