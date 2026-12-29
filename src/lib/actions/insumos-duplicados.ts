"use server";

import { revalidatePath } from "next/cache";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import {
  ESQUEMA_DUPLICADOS,
  INSTRUCOES_DUPLICADOS,
  MAXIMO_DE_INSUMOS,
  chaveDoPar,
  mensagemDuplicados,
  paresDaIa,
  paresPorRegra,
  type ParDeInsumos,
} from "@/lib/cadastros/insumos-duplicados";
import { lerInsumosParaComparar } from "@/lib/cadastros/insumos-duplicados-dados";
import { mensagemDoBanco } from "@/lib/erros";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { semLinhasAfetadas } from "@/lib/supabase/escrita";
import { createClientUntyped } from "@/lib/supabase/server";

/** Pares que só parecem repetidos para quem lê. Não junta, não apaga e não grava nada. */
export async function procurarRepetidosComIa(): Promise<{ ok: true; pares: ParDeInsumos[] } | { ok: false; message: string }> {
  if (!(await pode("insumos.editar"))) return semPermissao("insumos.editar");
  const lido = await lerInsumosParaComparar(await createClientUntyped());
  if (!lido) return { ok: false, message: "Não foi possível ler o cadastro de insumos. Tente de novo." };
  const { insumos, distintos } = lido;
  if (insumos.length < 2) return { ok: true, pares: [] };
  if (insumos.length > MAXIMO_DE_INSUMOS) return { ok: false, message: `O cadastro tem ${insumos.length} insumos ativos, e a busca lê até ${MAXIMO_DE_INSUMOS} por vez.` };
  const chaves = new Set(distintos.map(({ a, b }) => chaveDoPar(a.id, b.id)));
  const resposta = await consultarIaEmCampos("insumos_duplicados", {
    instrucoes: INSTRUCOES_DUPLICADOS,
    mensagem: mensagemDuplicados(insumos),
    maxTokens: 4_000,
    esquema: ESQUEMA_DUPLICADOS,
  });
  if (!resposta.ok) return resposta;
  const jaNaTela = paresPorRegra(insumos, chaves).map(({ a, b }) => chaveDoPar(a.id, b.id));
  return { ok: true, pares: paresDaIa(resposta.dados, insumos, new Set([...chaves, ...jaNaTela])) };
}

/** "São diferentes": o par conferido não volta à lista. `desfazer` devolve o par à conferência. */
export async function marcarInsumosDiferentes(um: number, outro: number, desfazer = false): Promise<{ ok: boolean; message: string }> {
  if (!(await pode("insumos.editar"))) return semPermissao("insumos.editar");
  const [insumo_a, insumo_b] = [Math.min(um, outro), Math.max(um, outro)];
  if (!Number.isInteger(insumo_a) || !Number.isInteger(insumo_b) || insumo_a <= 0 || insumo_a === insumo_b) {
    return { ok: false, message: "Par de insumos inválido. Recarregue a página." };
  }
  const supabase = await createClientUntyped();
  if (desfazer) {
    const { data, error } = await supabase.from("insumos_pares_distintos").delete().eq("insumo_a", insumo_a).eq("insumo_b", insumo_b).select("insumo_a");
    if (error) return { ok: false, message: mensagemDoBanco(error) };
    if (semLinhasAfetadas(data)) return { ok: false, message: "Este par já não estava marcado. Recarregue a página." };
  } else {
    const { error } = await supabase.from("insumos_pares_distintos").insert({ insumo_a, insumo_b });
    // outra pessoa marcou antes: o resultado é o mesmo
    if (error && error.code !== "23505") return { ok: false, message: mensagemDoBanco(error) };
  }
  revalidatePath("/cadastros");
  revalidatePath("/cadastros/qualidade");
  return { ok: true, message: desfazer ? "O par voltou à conferência." : "Marcado: são diferentes." };
}
