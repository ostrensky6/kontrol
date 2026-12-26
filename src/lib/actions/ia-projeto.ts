"use server";

import { STATUS_PROJETO } from "@/app/projetos/_lib/status";
import { hojeIso } from "@/lib/formatters";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { lerDadosDoPainel } from "@/lib/projetos/painel-leitura";
import { ESQUEMA_RESUMO, INSTRUCOES_RESUMO, fatosDoProjeto, interpretarResumo } from "@/lib/projetos/resumo-ia";
import { novaLeitura } from "@/lib/supabase/leitura";
import { createClient } from "@/lib/supabase/server";

/** Resumo do projeto com os totais do painel. Não vão nomes do projeto, do cliente nem de pessoas. Não grava nada. */
export async function resumirProjetoComIa(projetoId: number): Promise<{ ok: true; resumo: string } | { ok: false; message: string }> {
  const id = Number(projetoId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Projeto não encontrado." };
  const leitura = novaLeitura("/projetos/[id]");
  const supabase = await createClient();
  const [{ data: projeto }, dados] = await Promise.all([
    leitura.de("projetos", supabase.from("projetos").select("id, status, data_inicio, data_fim").eq("id", id).single()),
    lerDadosDoPainel(supabase, leitura, id),
  ]);
  if (leitura.falhas.length > 0) return { ok: false, message: "Não consegui ler todos os números do projeto. Tente de novo." };
  if (!projeto) return { ok: false, message: "Projeto não encontrado." };

  const fatos = fatosDoProjeto(
    {
      id,
      situacao: STATUS_PROJETO[projeto.status]?.label ?? projeto.status,
      encerrado: ["concluido", "cancelado"].includes(projeto.status),
      data_inicio: projeto.data_inicio,
      data_fim: projeto.data_fim,
    },
    dados,
    hojeIso(),
  );
  const resposta = await consultarIaEmCampos("resumir_projeto", {
    instrucoes: INSTRUCOES_RESUMO,
    mensagem: `Resuma este projeto.\n\n${fatos}`,
    maxTokens: 2_000,
    esquema: ESQUEMA_RESUMO,
  });
  if (!resposta.ok) return resposta;
  const resumo = interpretarResumo(resposta.dados, fatos);
  return resumo
    ? { ok: true, resumo }
    : { ok: false, message: "Descartei o resumo porque ele não batia com os números do painel. Tente de novo." };
}
