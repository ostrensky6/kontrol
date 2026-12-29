import "server-only";

import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import type { createClient } from "@/lib/supabase/server";
import type { RatesProposta } from "./engine-economica";
import { avisoPercentuaisEmBranco } from "./parametros-proposta";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type PercentuaisProposta = Required<{ [K in keyof RatesProposta]: number }>;

/**
 * Lê os cinco percentuais do formulário. Imposto e lucro em branco são recusados:
 * são de cada orçamento, e virar 0 sem aviso daria uma proposta sem os dois.
 */
export function lerPercentuais(formData: FormData): { valores: PercentuaisProposta } | { erro: string } {
  const vazio = (campo: string) => String(formData.get(campo) ?? "").trim() === "";
  const falta = avisoPercentuaisEmBranco([
    ...(vazio("impostos_legacy") ? (["imposto"] as const) : []),
    ...(vazio("lucro") ? (["lucro"] as const) : []),
  ]);
  if (falta) return { erro: `${falta}. Se for isento, escreva 0.` };

  const ler = (campo: string) => {
    const bruto = String(formData.get(campo) ?? "").replace(",", ".").trim();
    const n = bruto === "" ? 0 : Number(bruto);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const valores = {
    impostos_legacy: ler("impostos_legacy"),
    incubacao: ler("incubacao"),
    reserva: ler("reserva"),
    investimentos: ler("investimentos"),
    lucro: ler("lucro"),
  };
  const lista = Object.values(valores);
  if (lista.some((v) => Number.isNaN(v)) || lista.reduce((a, v) => a + v, 0) >= 100) {
    return { erro: "Use percentuais positivos com soma menor que 100%." };
  }
  return { valores };
}

/**
 * Grava os percentuais na proposta (0118) e, quando houver, também no orçamento de
 * projeto, que é de onde a elaboração os lê. A proposta guarda que imposto e lucro
 * foram informados, mesmo em 0. Devolve a mensagem de erro, ou null.
 */
export async function gravarPercentuaisDaDemanda(
  supabase: Cliente,
  demandaId: number,
  valores: PercentuaisProposta,
): Promise<string | null> {
  const respostaProjeto = await supabase
    .from("orcamento_projetos")
    .select("id")
    .eq("demanda_id", demandaId)
    .neq("status", "cancelado")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  // sem resposta os percentuais iriam só para a proposta, e a elaboração leria os do projeto
  const semLeitura = avisoDeLeitura("onde ficam os percentuais desta proposta", respostaProjeto);
  if (semLeitura) return semLeitura;
  const projeto = respostaProjeto.data;

  const naProposta = await supabase
    .from("demandas_propostas")
    .update({
      param_impostos: valores.impostos_legacy,
      param_incubacao: valores.incubacao,
      param_reserva: valores.reserva,
      param_investimentos: valores.investimentos,
      param_lucro: valores.lucro,
    } as never)
    .eq("id", demandaId)
    .select("id");
  if (naProposta.error) return naProposta.error.message;
  if (!naProposta.data?.length) return "Nada foi salvo: seu perfil não tem permissão para alterar esta proposta.";
  if (!projeto?.id) return null;

  const noProjeto = await supabase.from("orcamento_projetos").update(valores).eq("id", projeto.id).select("id");
  if (noProjeto.error) return noProjeto.error.message;
  if (!noProjeto.data?.length) return "Os percentuais não foram salvos: seu perfil não tem permissão para alterar os custos do projeto.";
  return null;
}
