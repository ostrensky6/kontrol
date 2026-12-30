"use server";

import { revalidatePath } from "next/cache";
import { mensagemDoBanco } from "@/lib/erros";
import { avisoDeLeitura, garantirLeitura } from "@/lib/supabase/conferir-leitura";
import { semLinhasAfetadas } from "@/lib/supabase/escrita";
import { createClient, createClientUntyped } from "@/lib/supabase/server";
import { createAdminClient, mensagemErroAdminSupabase } from "@/lib/supabase/admin";
import { temPapel, usuarioAtual } from "@/lib/auth/roles";
import {
  PRAZO_SENHA_PROVISORIA_DIAS,
  appMetadataSenhaProvisoria,
  gerarSenhaProvisoria,
  validadeSenhaProvisoria,
} from "@/lib/auth/senha-provisoria";
import {
  PAPEIS,
  PAPEL_PADRAO,
  normalizePermissions,
  selectedPermissionsFromForm,
  type PapelUsuario,
} from "@/lib/auth/permissions";
import type { Database } from "@/lib/supabase/database.types";
import type { FormState } from "./cadastros";

/** Resultado que carrega a senha provisória gerada, mostrada uma única vez ao administrador. */
export type UsuarioFormState = FormState & {
  senhaProvisoria?: string;
  /** conta criada agora: o formulário que a pediu (ex.: campo de coordenador) já a escolhe */
  usuario?: { id: string; nome: string };
};

/** Cliente administrativo; no mock E2E, o que grava no mesmo armazém de perfis das telas. */
async function clienteAdmin(): Promise<ReturnType<typeof createAdminClient>> {
  if (process.env.PLAYWRIGHT_MOCK_SUPABASE === "1") {
    const { createMockAdminClient } = await import("@/lib/testing/mock-supabase");
    return createMockAdminClient() as unknown as ReturnType<typeof createAdminClient>;
  }
  return createAdminClient();
}

const PAPEIS_VALIDOS = PAPEIS.map((papel) => papel.value);
const BUCKET_ASSINATURAS = "user-signatures";
const SENHA_MINIMA = 8;

function isPapelValido(papel: string): papel is PapelUsuario {
  return PAPEIS_VALIDOS.includes(papel as PapelUsuario);
}

function mensagemErroAcao(error: unknown) {
  if (error instanceof Error) return mensagemErroAdminSupabase(error);
  return "Não foi possível concluir a operação administrativa.";
}

function mensagemErroExclusaoUsuario(error: { message?: string; code?: string } | null | undefined) {
  const message = error?.message ?? "";

  if (/storage|owns?\s+(storage\s+)?objects?|bucket/i.test(message)) {
    return "Não foi possível excluir o usuário porque ele ainda possui arquivos no Storage. Reatribua ou remova esses arquivos e tente novamente.";
  }
  if (error?.code === "23503" || /database error deleting user|foreign key|constraint/i.test(message)) {
    return "Não foi possível excluir o usuário porque ainda existem vínculos históricos não contemplados. Reatribua esses vínculos e tente novamente.";
  }
  return "Não foi possível excluir o usuário. A exclusão não foi confirmada; verifique vínculos e arquivos associados antes de tentar novamente.";
}

/** Marcação efetiva da categoria (papel), como o banco a aplica (0124). */
async function categoriaEfetiva(papel: string) {
  const categoria = await (await clienteAdmin())
    .from("permissoes_categorias")
    .select("permissoes")
    .eq("papel", papel)
    .maybeSingle();
  // sem resposta, as exceções da pessoa seriam gravadas contra o padrão de fábrica
  garantirLeitura("os privilégios desta função", categoria);
  return normalizePermissions(papel, papel === "admin" ? {} : categoria.data?.permissoes);
}

/**
 * O usuário guarda só as EXCEÇÕES à categoria. Assim, mudar a categoria em
 * Privilégios alcança todos que não têm exceção, e trocar o papel não deixa
 * para trás uma cópia das permissões do papel antigo.
 */
function soExcecoes(selecionadas: Record<string, boolean>, categoria: Record<string, boolean>) {
  return Object.fromEntries(
    Object.entries(selecionadas).filter(([chave, valor]) => categoria[chave] !== valor),
  );
}

type PerfilUpdate = Database["public"]["Tables"]["perfis"]["Update"];

/**
 * Ajusta o perfil que o trigger criou para a conta nova. Se o ajuste falhar
 * (ou o perfil não existir), a conta é desfeita para não sobrar um acesso com
 * o papel padrão; se nem isso der certo, ela fica suspensa e a mensagem diz
 * o que fazer. Devolve null quando está tudo certo.
 */
async function ajustarPerfilDaContaNova(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  email: string,
  dados: PerfilUpdate,
): Promise<FormState | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("perfis").update(dados).eq("id", userId).select("id");
  if (!error && (data?.length ?? 0) > 0) return null;

  const { error: desfazerError } = await admin.auth.admin.deleteUser(userId);
  if (!desfazerError) {
    return {
      ok: false,
      message: `Não foi possível ajustar o perfil de ${email}; a conta não foi criada. Tente novamente.`,
    };
  }
  const { error: suspenderError } = await admin.auth.admin.updateUserById(userId, { ban_duration: BAN_SUSPENSO });
  return {
    ok: false,
    message: suspenderError
      ? `A conta ${email} foi criada, mas o perfil não foi ajustado e a conta não pôde ser desfeita nem suspensa. Exclua ${email} em Usuários antes de cadastrar de novo.`
      : `A conta ${email} foi criada, mas o perfil não foi ajustado; ela ficou suspensa. Exclua ${email} em Usuários e cadastre de novo.`,
  };
}

async function permissoesDoUsuario(papel: string, formData?: FormData) {
  if (papel === "admin") return {};
  const categoria = await categoriaEfetiva(papel);
  if (
    formData &&
    (formData.get("permissoes_presentes") === "1" || formData.getAll("permissoes").length > 0)
  ) {
    return soExcecoes(selectedPermissionsFromForm(formData, papel), categoria);
  }
  return {};
}

// ban "permanente" para suspensão; o GoTrue aceita uma duração em horas.
const BAN_SUSPENSO = "876000h"; // ~100 anos

const AVISO_SENHA_PROVISORIA = `Copie a senha provisória e passe para a pessoa: ela não será mostrada de novo e vale por ${PRAZO_SENHA_PROVISORIA_DIAS} dias.`;

/**
 * Cadastra um usuário diretamente. Cria a conta no Auth com uma senha
 * provisória gerada só para ele e marca senha_provisoria=true; o trigger cria
 * o perfil e o próprio usuário define a senha definitiva no primeiro acesso.
 */
export async function criarUsuario(_prev: UsuarioFormState, formData: FormData): Promise<UsuarioFormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para cadastrar usuários." };
    }

    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const nome = String(formData.get("nome") ?? "").trim();
    const papel = String(formData.get("papel") ?? PAPEL_PADRAO);
    if (!email) return { ok: false, message: "Informe o e-mail do usuário." };
    if (!isPapelValido(papel)) return { ok: false, message: "Papel inválido." };
    const permissoes = await permissoesDoUsuario(papel, formData);

    const senhaProvisoria = gerarSenhaProvisoria();
    const admin = await clienteAdmin();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: senhaProvisoria,
      email_confirm: true,
      user_metadata: { nome, senha_provisoria: true },
      app_metadata: appMetadataSenhaProvisoria(),
    });

    if (error || !data.user) {
      const jaExiste = error?.message?.toLowerCase().includes("already");
      return {
        ok: false,
        message: jaExiste ? "Já existe um usuário com este e-mail." : mensagemErroAdminSupabase(error),
      };
    }

    // o trigger criou o perfil; ajusta nome/papel (e garante a flag)
    const falhaPerfil = await ajustarPerfilDaContaNova(admin, data.user.id, email, {
      nome: nome || null,
      papel,
      permissoes,
      senha_provisoria: true,
      suspenso: false,
    });
    if (falhaPerfil) return falhaPerfil;

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: `Usuário ${email} criado. ${AVISO_SENHA_PROVISORIA}`,
      senhaProvisoria,
      usuario: { id: data.user.id, nome: nome || email },
    };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/** Edita nome e papel de um usuário existente. */
export async function editarUsuario(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para editar usuários." };
    }
    const id = String(formData.get("id") ?? "");
    const nome = String(formData.get("nome") ?? "").trim();
    const papel = String(formData.get("papel") ?? "");
    if (!id) return { ok: false, message: "Usuário inválido." };
    if (!isPapelValido(papel)) return { ok: false, message: "Papel inválido." };

    const admin = createAdminClient();
    const supabase = await createClient();
    const { data: perfilGravado, error } = await supabase
      .from("perfis")
      .update({ nome: nome || null, papel, permissoes: await permissoesDoUsuario(papel, formData) })
      .eq("id", id)
      .select("id");
    // perfil recusado: o Auth fica como estava
    if (error) return { ok: false, message: mensagemDoBanco(error) };
    if (semLinhasAfetadas(perfilGravado)) {
      return { ok: false, message: "Nada foi salvo: o usuário não existe mais ou seu perfil não pode alterá-lo." };
    }

    // mantém o nome também no Auth (user_metadata)
    const { error: authError } = await admin.auth.admin.updateUserById(id, { user_metadata: { nome } });
    // resultado parcial dito como é: o perfil (função e permissões) já foi salvo
    revalidatePath("/usuarios");
    if (authError) {
      return {
        ok: false,
        message: `Função e permissões salvas, mas o nome no login não foi atualizado (${mensagemErroAdminSupabase(authError)}). Salve de novo para concluir.`,
      };
    }
    return { ok: true, message: "Usuário atualizado." };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

export async function alterarSenhaUsuario(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para alterar senhas." };
    }

    const id = String(formData.get("id") ?? "");
    const exigirTroca = String(formData.get("exigir_troca") ?? "") === "on";
    const senha = String(formData.get("senha") ?? "");
    const confirmar = String(formData.get("confirmar") ?? "");

    if (!id) return { ok: false, message: "Usuário inválido." };
    if (!senha) return { ok: false, message: "Informe a nova senha." };
    if (senha.length < SENHA_MINIMA) {
      return { ok: false, message: `A senha deve ter ao menos ${SENHA_MINIMA} caracteres.` };
    }
    if (senha !== confirmar) return { ok: false, message: "As senhas não conferem." };

    const supabase = await createClient();
    const {
      data: { user: usuarioLogado },
    } = await supabase.auth.getUser();
    const { data: perfil, error: perfilError } = await supabase
      .from("perfis")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (perfilError) return { ok: false, message: mensagemDoBanco(perfilError) };
    if (!perfil) return { ok: false, message: "Usuário não encontrado." };

    const admin = createAdminClient();
    const { error } =
      usuarioLogado?.id === id
        ? await supabase.auth.updateUser({
            password: senha,
            data: { senha_provisoria: exigirTroca },
          })
        : await admin.auth.admin.updateUserById(id, {
            password: senha,
            user_metadata: { senha_provisoria: exigirTroca },
            app_metadata: {
              cadastrado_pelo_admin: true,
              senha_provisoria: exigirTroca,
              senha_provisoria_expira_em: exigirTroca ? validadeSenhaProvisoria() : null,
            },
          });
    if (error) return { ok: false, message: mensagemErroAdminSupabase(error) };

    if (usuarioLogado?.id === id) {
      const { error: metadataError } = await admin.auth.admin.updateUserById(id, {
        app_metadata: {
          cadastrado_pelo_admin: true,
          senha_provisoria: exigirTroca,
          senha_provisoria_expira_em: exigirTroca ? validadeSenhaProvisoria() : null,
        },
      });
      if (metadataError) {
        return {
          ok: false,
          message: `A senha nova já vale, mas não foi gravado se ela terá de ser trocada no próximo acesso (${mensagemErroAdminSupabase(metadataError)}). Tente de novo.`,
        };
      }
    }

    const { data: marcado, error: marcarError } = await admin
      .from("perfis")
      .update({ senha_provisoria: exigirTroca })
      .eq("id", id)
      .select("id");
    const updateError = marcarError ?? (semLinhasAfetadas(marcado) ? { message: "perfil não encontrado" } : null);
    revalidatePath("/usuarios");
    if (updateError) {
      return {
        ok: false,
        message: `A senha nova já vale; só a marcação na lista de usuários não foi gravada (${mensagemDoBanco(updateError)}). Tente de novo.`,
      };
    }

    return {
      ok: true,
      message: exigirTroca
        ? "Senha atualizada. O usuário deverá definir uma nova senha no próximo acesso."
        : "Senha atualizada.",
    };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/**
 * Gera uma nova senha provisória para outra pessoa (esqueceu a senha, a
 * provisória venceu ou ainda estava com a senha fixa antiga). A senha volta
 * uma única vez para o administrador, e a pessoa troca no primeiro acesso.
 */
export async function gerarNovaSenhaProvisoria(
  _prev: UsuarioFormState,
  formData: FormData,
): Promise<UsuarioFormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para alterar senhas." };
    }
    const id = String(formData.get("id") ?? "");
    if (!id) return { ok: false, message: "Usuário inválido." };

    const eu = await usuarioAtual();
    if (eu?.id === id) {
      return { ok: false, message: "Para a sua própria conta, use Alterar senha." };
    }

    const senhaProvisoria = gerarSenhaProvisoria();
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(id, {
      password: senhaProvisoria,
      user_metadata: { senha_provisoria: true },
      app_metadata: appMetadataSenhaProvisoria(),
    });
    if (error) return { ok: false, message: mensagemErroAdminSupabase(error) };

    const { data: marcado, error: marcarError } = await admin
      .from("perfis")
      .update({ senha_provisoria: true })
      .eq("id", id)
      .select("id");
    const updateError = marcarError ?? (semLinhasAfetadas(marcado) ? { message: "perfil não encontrado" } : null);
    revalidatePath("/usuarios");
    // a senha nova já vale no login: ela volta mesmo que a marcação da lista falhe,
    // senão a pessoa ficaria sem nenhuma senha conhecida
    if (updateError) {
      return {
        ok: true,
        message: `Nova senha provisória gerada e já vale para entrar. ${AVISO_SENHA_PROVISORIA} A marca "senha provisória" na lista de usuários não foi gravada (${mensagemDoBanco(updateError)}).`,
        senhaProvisoria,
      };
    }
    return { ok: true, message: `Nova senha provisória gerada. ${AVISO_SENHA_PROVISORIA}`, senhaProvisoria };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

export async function criarUsuarioPreAprovado(
  _prev: UsuarioFormState,
  formData: FormData,
): Promise<UsuarioFormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para cadastrar usuários." };
    }

    const id = Number(formData.get("pre_aprovado_id") ?? 0);
    if (!id) return { ok: false, message: "Pré-aprovação inválida." };

    const supabase = await createClient();
    const { data: pre, error: preError } = await supabase
      .from("usuarios_pre_aprovados")
      .select("id, nome, email, papel, permissoes")
      .eq("id", id)
      .single();

    const semPre = avisoDeLeitura("esta pré-aprovação", { error: preError });
    if (semPre) return { ok: false, message: semPre };
    if (!pre?.email) return { ok: false, message: "Pré-aprovação não encontrada." };

    const email = String(pre.email).trim().toLowerCase();
    const nome = String(pre.nome ?? "").trim();
    const papel = isPapelValido(String(pre.papel)) ? String(pre.papel) : PAPEL_PADRAO;
    const admin = createAdminClient();
    const senhaProvisoria = gerarSenhaProvisoria();

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: senhaProvisoria,
      email_confirm: true,
      user_metadata: { nome, senha_provisoria: true },
      app_metadata: appMetadataSenhaProvisoria(),
    });

    if (error || !data.user) {
      const jaExiste = error?.message?.toLowerCase().includes("already");
      return {
        ok: false,
        message: jaExiste ? "Já existe um usuário com este e-mail." : mensagemErroAdminSupabase(error),
      };
    }

    const falhaPerfil = await ajustarPerfilDaContaNova(admin, data.user.id, email, {
      nome: nome || null,
      papel,
      permissoes:
        papel === "admin"
          ? {}
          : soExcecoes(normalizePermissions(papel, pre.permissoes ?? {}), await categoriaEfetiva(papel)),
      senha_provisoria: true,
      suspenso: false,
    });
    if (falhaPerfil) return falhaPerfil;

    revalidatePath("/usuarios");
    return {
      ok: true,
      message: `Acesso de ${email} criado. ${AVISO_SENHA_PROVISORIA}`,
      senhaProvisoria,
    };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/**
 * Corrige o nome e a função de quem foi pré-aprovado e ainda não entrou. A
 * conta não existe ainda: muda só a pré-aprovação, e é com ela que "Cadastrar
 * acesso" cria a conta. Trocar a função volta as permissões ao padrão da nova
 * função (as exceções da antiga não servem para a nova).
 */
export async function editarPreAprovado(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para editar usuários." };
    }
    const id = Number(formData.get("pre_aprovado_id") ?? 0);
    const nome = String(formData.get("nome") ?? "").replace(/\s+/g, " ").trim();
    const papel = String(formData.get("papel") ?? "");
    if (!id) return { ok: false, message: "Pré-aprovação inválida." };
    if (!nome) return { ok: false, message: "Informe o nome.", errors: { nome: "Informe o nome." } };
    if (!isPapelValido(papel)) return { ok: false, message: "Função inválida." };

    const supabase = await createClient();
    const { data: atual, error: leituraError } = await supabase
      .from("usuarios_pre_aprovados")
      .select("id, papel")
      .eq("id", id)
      .maybeSingle();
    const semAtual = avisoDeLeitura("esta pré-aprovação", { error: leituraError });
    if (semAtual) return { ok: false, message: semAtual };
    if (!atual) return { ok: false, message: "Pré-aprovação não encontrada." };

    const mudancas: { nome: string; papel: string; permissoes?: Record<string, boolean> } = { nome, papel };
    if (atual.papel !== papel) mudancas.permissoes = {};
    const { data, error } = await supabase.from("usuarios_pre_aprovados").update(mudancas).eq("id", id).select("id");
    if (error) return { ok: false, message: mensagemDoBanco(error) };
    if ((data?.length ?? 0) === 0) return { ok: false, message: "Pré-aprovação não encontrada." };

    revalidatePath("/usuarios");
    return { ok: true, message: `Pré-aprovação de ${nome} atualizada.` };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/**
 * Suspende (bloqueia login) ou reativa um usuário. O bloqueio no Auth e a
 * marca no perfil andam juntos: se o perfil falhar, o Auth volta ao que era.
 */
export async function alternarSuspensao(formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) return { ok: false, message: "Sem permissão para suspender usuários." };
    const id = String(formData.get("id") ?? "");
    const suspender = String(formData.get("suspender") ?? "") === "1";
    if (!id) return { ok: false, message: "Usuário inválido." };

    // um admin não pode suspender a si mesmo (evita travar o próprio acesso)
    const eu = await usuarioAtual();
    if (suspender && eu?.id === id) {
      return { ok: false, message: "Você não pode suspender o seu próprio usuário." };
    }

    const admin = await clienteAdmin();
    const { error: authError } = await admin.auth.admin.updateUserById(id, {
      ban_duration: suspender ? BAN_SUSPENSO : "none",
    });
    if (authError) return { ok: false, message: mensagemErroAdminSupabase(authError) };

    const supabase = await createClient();
    // 0180: reativar também traz de volta quem tinha sido removido da equipe
    const { data, error } = await supabase
      .from("perfis")
      .update(suspender ? { suspenso: true } : { suspenso: false, removido_em: null, removido_por: null })
      .eq("id", id)
      .select("id");
    if (error || (data?.length ?? 0) === 0) {
      const { error: desfazerError } = await admin.auth.admin.updateUserById(id, {
        ban_duration: suspender ? "none" : BAN_SUSPENSO,
      });
      return {
        ok: false,
        message: desfazerError
          ? "O perfil não foi atualizado e o login ficou diferente do perfil. Tente de novo antes de qualquer outra alteração."
          : `Não foi possível ${suspender ? "suspender" : "reativar"} o usuário; nada foi alterado. Tente novamente.`,
      };
    }
    revalidatePath("/usuarios");
    return { ok: true, message: suspender ? "Usuário suspenso." : "Usuário reativado." };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

export async function salvarAssinaturaUsuario(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await temPapel("admin"))) {
    return { ok: false, message: "Sem permissão para alterar assinatura." };
  }

  const id = String(formData.get("id") ?? "");
  const dataUrl = String(formData.get("assinatura_data_url") ?? "");
  const arquivo = formData.get("assinatura") as File | null;
  if (!id) return { ok: false, message: "Usuário inválido." };
  if (!arquivo || arquivo.size <= 0 || !dataUrl.startsWith("data:image/png;base64,")) {
    return { ok: false, message: "Envie uma assinatura em PNG." };
  }
  if (arquivo.size > 600_000 || dataUrl.length > 850_000) {
    return { ok: false, message: "A assinatura está muito grande. Use um PNG menor." };
  }

  const path = `${id}/assinatura.png`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage
    .from(BUCKET_ASSINATURAS)
    .upload(path, arquivo, { contentType: "image/png", upsert: true });
  if (uploadError) return { ok: false, message: mensagemDoBanco(uploadError) };

  const { data: gravada, error } = await supabase
    .from("perfis")
    .update({ assinatura_path: path, assinatura_url: dataUrl })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  if (semLinhasAfetadas(gravada)) {
    return { ok: false, message: "A assinatura não foi ligada ao usuário: ele não existe mais ou seu perfil não pode alterá-lo." };
  }

  revalidatePath("/usuarios");
  return { ok: true, message: "Assinatura salva sem fundo." };
}

export async function removerAssinaturaUsuario(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await temPapel("admin"))) {
    return { ok: false, message: "Sem permissão para remover assinatura." };
  }
  const id = String(formData.get("id") ?? "");
  const path = String(formData.get("assinatura_path") ?? "");
  if (!id) return { ok: false, message: "Usuário inválido." };

  const supabase = await createClient();
  if (path) {
    // arquivo que ficou no Storage = assinatura ainda disponível; não limpa o cadastro
    const { error: removeError } = await supabase.storage.from(BUCKET_ASSINATURAS).remove([path]);
    if (removeError) return { ok: false, message: "Não foi possível apagar o arquivo da assinatura. Tente novamente." };
  }
  const { data: limpa, error } = await supabase
    .from("perfis")
    .update({ assinatura_path: null, assinatura_url: null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, message: mensagemDoBanco(error) };
  if (semLinhasAfetadas(limpa)) {
    return { ok: false, message: "A assinatura não foi retirada do cadastro: o usuário não existe mais ou seu perfil não pode alterá-lo." };
  }

  revalidatePath("/usuarios");
  return { ok: true, message: "Assinatura removida." };
}

/**
 * Exclui um usuário definitivamente (Auth + perfil por cascade). Ação
 * irreversível — a auditoria das ações que ele registrou permanece.
 */
export async function excluirUsuario(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) {
      return { ok: false, message: "Sem permissão para excluir usuários." };
    }
    const id = String(formData.get("id") ?? "");
    const email = String(formData.get("email") ?? "");
    if (!id) return { ok: false, message: "Usuário inválido." };

    // um admin não pode excluir a si mesmo
    const eu = await usuarioAtual();
    if (eu?.id === id) return { ok: false, message: "Você não pode excluir o seu próprio usuário." };

    const { error } = await createAdminClient().auth.admin.deleteUser(id);
    if (error) return { ok: false, message: mensagemErroExclusaoUsuario(error) };

    revalidatePath("/usuarios");
    return { ok: true, message: `Usuário ${email || ""} excluído.` };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/**
 * Troca a função direto na lista de Usuários (0180). Vale para quem já tem
 * conta e para pré-aprovados. Como em "Editar pré-aprovado", as exceções da
 * função antiga não servem para a nova: a pessoa fica com o padrão da nova
 * função (o ajuste individual continua em Editar).
 */
export async function alterarFuncaoUsuario(formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) return { ok: false, message: "Só o Administrador troca a função de alguém." };
    const id = String(formData.get("id") ?? "");
    const preAprovadoId = Number(formData.get("pre_aprovado_id") ?? 0);
    const papel = String(formData.get("papel") ?? "");
    if (!id && !preAprovadoId) return { ok: false, message: "Usuário inválido." };
    if (!isPapelValido(papel)) return { ok: false, message: "Função inválida." };
    const rotulo = PAPEIS.find((item) => item.value === papel)?.label ?? papel;

    const supabase = await createClient();
    if (preAprovadoId) {
      const { data, error } = await supabase
        .from("usuarios_pre_aprovados")
        .update({ papel, permissoes: {} })
        .eq("id", preAprovadoId)
        .select("nome");
      if (error) return { ok: false, message: mensagemDoBanco(error) };
      if ((data?.length ?? 0) === 0) return { ok: false, message: "Pré-aprovação não encontrada." };
      revalidatePath("/usuarios");
      return { ok: true, message: `${data?.[0]?.nome ?? "Pré-aprovado"} agora é ${rotulo}.` };
    }

    const eu = await usuarioAtual();
    if (eu?.id === id && papel !== "admin") {
      return { ok: false, message: "Você não pode tirar a sua própria função de Administrador por aqui." };
    }
    const { data, error } = await supabase
      .from("perfis")
      .update({ papel, permissoes: {} })
      .eq("id", id)
      .select("nome, email");
    if (error) {
      if (/administrador ativo|ultimo|último/i.test(error.message)) {
        return { ok: false, message: "É o último Administrador ativo: indique outro antes de trocar a função dele." };
      }
      return { ok: false, message: mensagemDoBanco(error) };
    }
    if ((data?.length ?? 0) === 0) return { ok: false, message: "Usuário não encontrado." };
    revalidatePath("/usuarios");
    const nome = data?.[0]?.nome || data?.[0]?.email || "Usuário";
    return { ok: true, message: `${nome} agora é ${rotulo}.` };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/** Onde a pessoa ainda está indicada (para o Administrador trocar depois de removê-la). */
async function ondeEstaIndicado(id: string): Promise<string[]> {
  // coordenador_id, coordenacoes_area e responsaveis_compras não estão todos nos tipos gerados
  const supabase = await createClientUntyped();
  const [projetos, areas, responsaveis] = await Promise.all([
    supabase.from("projetos").select("nome").eq("coordenador_id", id),
    // tabelas pequenas (laboratórios e as duas etapas): filtra aqui
    supabase.from("coordenacoes_area").select("nome, coordenador_id, substituto_id"),
    supabase.from("responsaveis_compras").select("etapa, usuario_id, substituto_id"),
  ]);
  // a remoção já aconteceu; sem a leitura, a mensagem manda conferir em vez de dizer que não há nada
  if (avisoDeLeitura("onde a pessoa está indicada", projetos, areas, responsaveis)) {
    return ["lugares que não consegui ler agora (confira projetos, laboratórios e responsáveis de compras)"];
  }
  const ligado = (r: { coordenador_id?: string | null; usuario_id?: string | null; substituto_id?: string | null }) =>
    r.coordenador_id === id || r.usuario_id === id || r.substituto_id === id;
  const lugares: string[] = [];
  for (const p of (projetos.data ?? []) as { nome: string | null }[]) lugares.push(`coordenação do projeto ${p.nome ?? "sem nome"}`);
  for (const a of ((areas.data ?? []) as { nome: string | null; coordenador_id: string | null; substituto_id: string | null }[]).filter(ligado)) {
    lugares.push(`${a.coordenador_id === id ? "coordenação" : "substituição"} de ${a.nome ?? "laboratório"}`);
  }
  for (const r of ((responsaveis.data ?? []) as { etapa: string; usuario_id: string | null; substituto_id: string | null }[]).filter(ligado)) {
    const etapa = r.etapa === "pagamento" ? "do pagamento" : "da autorização administrativa";
    lugares.push(`${r.usuario_id === id ? "responsável" : "substituto"} ${etapa}`);
  }
  return lugares;
}

/**
 * Remove da equipe quem não faz mais parte do processo (0180), sem apagar o
 * histórico: bloqueia o login, marca removido_em e tira a pessoa da lista.
 * Pedidos, movimentações, aprovações e a auditoria continuam com o nome dela.
 * "Mostrar removidos" + Reativar desfaz.
 */
export async function removerUsuario(formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) return { ok: false, message: "Só o Administrador remove usuários." };
    const id = String(formData.get("id") ?? "");
    if (!id) return { ok: false, message: "Usuário inválido." };
    const eu = await usuarioAtual();
    if (eu?.id === id) return { ok: false, message: "Você não pode remover o seu próprio usuário." };

    const admin = await clienteAdmin();
    const { error: authError } = await admin.auth.admin.updateUserById(id, { ban_duration: BAN_SUSPENSO });
    if (authError) return { ok: false, message: mensagemErroAdminSupabase(authError) };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("perfis")
      .update({ suspenso: true, removido_em: new Date().toISOString(), removido_por: eu?.id ?? null })
      .eq("id", id)
      .select("nome, email, suspenso");
    if (error || (data?.length ?? 0) === 0) {
      // o login volta ao que era só se a pessoa não estava suspensa antes
      // e a volta é conferida: só se diz "nada foi alterado" quando ela deu certo
      const { data: antes, error: antesError } = await supabase
        .from("perfis")
        .select("suspenso")
        .eq("id", id)
        .maybeSingle();
      let loginRestaurado = !antesError && Boolean(antes?.suspenso);
      if (!antesError && !antes?.suspenso) {
        const { error: desfazerError } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
        loginRestaurado = !desfazerError;
      }
      const ultimoAdmin = error && /administrador ativo|ultimo|último/i.test(error.message);
      const motivo = ultimoAdmin
        ? "É o último Administrador ativo: indique outro antes de removê-lo."
        : "Não foi possível remover o usuário;";
      return {
        ok: false,
        message: loginRestaurado
          ? `${motivo}${ultimoAdmin ? "" : " nada foi alterado. Tente novamente."}`
          : `${motivo} Atenção: o login dele ficou bloqueado e não foi possível desbloquear. Use Reativar para liberar o acesso, ou tente remover de novo.`,
      };
    }
    const nome = data?.[0]?.nome || data?.[0]?.email || "Usuário";
    const lugares = await ondeEstaIndicado(id);
    revalidatePath("/usuarios");
    return {
      ok: true,
      message: lugares.length
        ? `${nome} foi removido. Ainda aparece em: ${lugares.join("; ")}. Escolha outra pessoa nesses cadastros.`
        : `${nome} foi removido. O histórico dele continua guardado.`,
    };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}

/** Retira uma pré-aprovação (a pessoa nunca entrou; não há histórico). */
export async function excluirPreAprovado(formData: FormData): Promise<FormState> {
  try {
    if (!(await temPapel("admin"))) return { ok: false, message: "Só o Administrador remove usuários." };
    const id = Number(formData.get("pre_aprovado_id") ?? 0);
    if (!id) return { ok: false, message: "Pré-aprovação inválida." };
    const supabase = await createClient();
    const { data, error } = await supabase.from("usuarios_pre_aprovados").delete().eq("id", id).select("nome, email");
    if (error) return { ok: false, message: mensagemDoBanco(error) };
    if ((data?.length ?? 0) === 0) return { ok: false, message: "Pré-aprovação não encontrada." };
    revalidatePath("/usuarios");
    return { ok: true, message: `Pré-aprovação de ${data?.[0]?.nome || data?.[0]?.email} retirada.` };
  } catch (error) {
    return { ok: false, message: mensagemErroAcao(error) };
  }
}
