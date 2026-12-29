"use server";

import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { recusaSemPermissao } from "@/lib/orcamento/permissao-acao";
import { ESQUEMA_RASCUNHO, INSTRUCOES_RASCUNHO, analisesDoRascunho, interpretarRascunho, mensagemRascunho, type Rascunho } from "@/lib/orcamento/rascunho-ia";
import { novaLeitura } from "@/lib/supabase/leitura";
import { createClient } from "@/lib/supabase/server";

/**
 * Rascunho da descrição da proposta em elaboração. O servidor lê as análises e
 * as amostras; nada vem da tela. Não grava: o texto entra no editor e só vale
 * depois que a pessoa salva.
 */
export async function rascunharDescricaoDaProposta(demandaId: number): Promise<({ ok: true } & Rascunho) | { ok: false; message: string }> {
  const id = Number(demandaId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "Orçamento não identificado." };
  const recusa = await recusaSemPermissao("criar_demanda");
  if (recusa) return { ok: false, message: recusa.message ?? "Seu perfil não pode alterar este orçamento." };

  const leitura = novaLeitura("/orcamento/demandas/[id]");
  const supabase = await createClient();
  const [{ data: laboratorio }, { data: projeto }] = await Promise.all([
    leitura.de("análises do orçamento", supabase.from("orcamentos").select("status, orcamento_itens(codigo_analise, n_amostras)").eq("demanda_id", id)),
    leitura.de("análises do projeto", supabase.from("orcamento_projetos").select("status, orcamento_projeto_analises(codigo_analise, n_amostras)").eq("demanda_id", id)),
  ]);
  const itens = [
    ...(laboratorio ?? []).filter((orcamento) => orcamento.status !== "cancelado").flatMap((orcamento) => orcamento.orcamento_itens ?? []),
    ...(projeto ?? []).filter((orcamento) => orcamento.status !== "cancelado").flatMap((orcamento) => orcamento.orcamento_projeto_analises ?? []),
  ];
  const codigos = [...new Set(itens.map((item) => item.codigo_analise).filter((codigo): codigo is string => Boolean(codigo)))];
  const { data: catalogo } = codigos.length
    ? await leitura.de("nomes das análises", supabase.from("analises").select("codigo, nome").in("codigo", codigos))
    : { data: [] };
  if (leitura.falhas.length > 0) return { ok: false, message: "Não consegui ler as análises deste orçamento. Tente de novo." };

  const nomes = new Map((catalogo ?? []).map(({ codigo, nome }) => [codigo, nome?.trim() || codigo]));
  const analises = analisesDoRascunho(itens, nomes);
  if (!analises.length) return { ok: false, message: "Inclua as análises e o número de amostras no orçamento antes de pedir o rascunho." };

  const resposta = await consultarIaEmCampos("texto_proposta", {
    instrucoes: INSTRUCOES_RASCUNHO,
    mensagem: mensagemRascunho(analises),
    maxTokens: 3_000,
    esquema: ESQUEMA_RASCUNHO,
  });
  if (!resposta.ok) return resposta;
  const rascunho = interpretarRascunho(resposta.dados, analises);
  return rascunho ? { ok: true, ...rascunho } : { ok: false, message: "O rascunho veio incompleto. Tente de novo ou escreva o texto." };
}
