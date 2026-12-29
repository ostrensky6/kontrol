import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import { PAPEL_PADRAO, isPapelUsuario, papelAlcanca, type PapelUsuario } from "@/lib/auth/permissions";

export type Papel = PapelUsuario;

export type UsuarioAtual = {
  id: string;
  email: string | null;
  nome: string | null;
  papel: Papel;
  /** Suspenso (ou sem perfil legível) não age: nenhum papel vale. */
  suspenso: boolean;
  /** O banco não respondeu: a pessoa fica sem acesso por falha, não por decisão de alguém. */
  perfilSemLeitura: boolean;
};

/** Quem está logado; uma consulta por requisição, por mais telas e avisos que perguntem. */
export const sessaoAtual = cache(async (): Promise<{ id: string; email: string | null } | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { id: user.id, email: user.email ?? null } : null;
});

export const usuarioAtual = cache(async (): Promise<UsuarioAtual | null> => {
  const user = await sessaoAtual();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("perfis")
    .select("nome, email, papel, suspenso")
    .eq("id", user.id)
    .single();
  const perfil = data as { nome?: string | null; email?: string | null; papel?: string | null; suspenso?: boolean | null } | null;
  return {
    id: user.id,
    email: perfil?.email ?? user.email ?? null,
    nome: perfil?.nome ?? null,
    papel: isPapelUsuario(perfil?.papel) ? perfil.papel : PAPEL_PADRAO,
    suspenso: perfil ? perfil.suspenso === true : true,
    perfilSemLeitura: avisoDeLeitura("o seu perfil", { error }) !== null,
  };
});

export async function papelAtual(): Promise<Papel> {
  const u = await usuarioAtual();
  return u?.papel ?? PAPEL_PADRAO;
}

/**
 * true se o papel do usuário é >= mínimo exigido. Suspenso nunca tem papel
 * (mesma regra de current_papel/papel_minimo no banco, migration 0128).
 */
export async function temPapel(min: Papel): Promise<boolean> {
  const u = await usuarioAtual();
  if (!u || u.suspenso) return false;
  return papelAlcanca(u.papel, min);
}
