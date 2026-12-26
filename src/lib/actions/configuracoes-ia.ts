"use server";

import { revalidatePath } from "next/cache";

import { temPapel } from "@/lib/auth/roles";
import { falha, mensagemDoBanco, sucesso, type EstadoAcao } from "@/lib/erros";
import {
  FUNCOES_IA,
  PROVEDORES,
  ROTULO_PROVEDOR,
  doProvedor,
  ehProvedor,
  modeloDoProvedor,
  problemaDaChave,
  type Provedor,
} from "@/lib/ia/catalogo";
import { FalhaIa } from "@/lib/ia/provedores";
import { perguntarERegistrar } from "@/lib/ia/servidor";
import { createClientUntyped } from "@/lib/supabase/server";

const ROTA = "/governanca/configuracoes";
const SEM_ACESSO = "Só o administrador muda as configurações da inteligência artificial.";

/** "5,65" ou "5.65" → 5.65; fora da faixa ou ilegível → null. */
function lerCotacao(valor: FormDataEntryValue | null): number | null {
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,4})?$/.test(texto)) return null;
  const numero = Number(texto);
  return numero > 0 ? numero : null;
}

export async function salvarConfiguracaoIa(_prev: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  if (!(await temPapel("admin"))) return falha(SEM_ACESSO);

  const ligada = formData.get("ligada") === "1";
  const provedor = formData.get("provedor");
  if (!ehProvedor(provedor)) return falha("Escolha o motor.");
  const cotacao = lerCotacao(formData.get("cotacao"));
  if (cotacao === null) return falha("Informe o dólar em reais, por exemplo 5,65.");

  const modelos: Partial<Record<Provedor, string>> = {};
  for (const item of PROVEDORES) {
    const modelo = modeloDoProvedor(item, formData.get(`modelo:${item}`));
    if (!modelo) return falha(`Escolha o modelo ${doProvedor(item)}.`);
    modelos[item] = modelo.id;
  }

  const funcoes: Record<string, { ligada: boolean; provedor: Provedor | null }> = {};
  for (const funcao of FUNCOES_IA) {
    const proprio = formData.get(`motor:${funcao.id}`);
    if (proprio && !ehProvedor(proprio)) return falha(`Escolha o motor de “${funcao.rotulo}”.`);
    funcoes[funcao.id] = { ligada: formData.get(`funcao:${funcao.id}`) === "1", provedor: ehProvedor(proprio) ? proprio : null };
  }

  const supabase = await createClientUntyped();
  if (ligada) {
    const { data, error } = await supabase.from("ia_provedores").select("provedor, chave_final");
    if (error) return falha(mensagemDoBanco(error));
    const comChave = new Set((data ?? []).filter((linha) => linha.chave_final).map((linha) => linha.provedor));
    if (!comChave.has(provedor)) return falha(`Cole a chave ${doProvedor(provedor)} antes de ligar.`);
    const semChave = FUNCOES_IA.find((f) => funcoes[f.id].ligada && funcoes[f.id].provedor && !comChave.has(funcoes[f.id].provedor));
    if (semChave) {
      return falha(`Falta a chave ${doProvedor(funcoes[semChave.id].provedor!)}, usada em “${semChave.rotulo}”.`);
    }
  }

  const { error } = await supabase.rpc("ia_salvar_configuracao", {
    p_ligada: ligada,
    p_provedor: provedor,
    p_cotacao: cotacao,
    p_modelos: modelos,
    p_funcoes: funcoes,
  });
  if (error) return falha(mensagemDoBanco(error));
  revalidatePath(ROTA);
  return sucesso(ligada ? `Salvo. Motor em uso: ${ROTULO_PROVEDOR[provedor]}.` : "Salvo. A inteligência artificial está desligada.");
}

/** A chave entra por aqui e vai direto para o cofre: não volta na resposta nem em mensagem de erro. */
export async function salvarChaveIa(_prev: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  if (!(await temPapel("admin"))) return falha(SEM_ACESSO);
  const provedor = formData.get("provedor");
  if (!ehProvedor(provedor)) return falha("Motor desconhecido. Recarregue a página e tente de novo.");
  const chave = String(formData.get("chave") ?? "").trim();
  const problema = problemaDaChave(provedor, chave);
  if (problema) return falha(problema);

  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("ia_salvar_chave", { p_provedor: provedor, p_chave: chave });
  if (error) return falha(mensagemDoBanco(error));
  revalidatePath(ROTA);
  return sucesso(`Chave ${doProvedor(provedor)} guardada.`);
}

export async function apagarChaveIa(formData: FormData): Promise<EstadoAcao> {
  if (!(await temPapel("admin"))) return falha(SEM_ACESSO);
  const provedor = formData.get("provedor");
  if (!ehProvedor(provedor)) return falha("Motor desconhecido. Recarregue a página e tente de novo.");
  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("ia_apagar_chave", { p_provedor: provedor });
  if (error) return falha(mensagemDoBanco(error));
  revalidatePath(ROTA);
  return sucesso(`Chave ${doProvedor(provedor)} apagada.`);
}

/** Uma pergunta mínima ao provedor, com a chave guardada e o modelo escolhido na tela. */
export async function testarMotorIa(provedor: string, modeloId: string): Promise<EstadoAcao> {
  if (!(await temPapel("admin"))) return falha(SEM_ACESSO);
  if (!ehProvedor(provedor)) return falha("Motor desconhecido. Recarregue a página e tente de novo.");
  const modelo = modeloDoProvedor(provedor, modeloId);
  if (!modelo) return falha(`Escolha o modelo ${doProvedor(provedor)}.`);
  const inicio = Date.now();
  try {
    await perguntarERegistrar("teste", {
      provedor,
      modelo: modelo.id,
      instrucoes: "Responda só com a palavra ok.",
      mensagem: "Teste de conexão.",
      maxTokens: 1024,
      timeoutMs: 25_000,
    });
    revalidatePath(ROTA);
    const segundos = ((Date.now() - inicio) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    return sucesso(`${ROTULO_PROVEDOR[provedor]} (${modelo.rotulo}) respondeu em ${segundos} s.`);
  } catch (erro) {
    revalidatePath(ROTA);
    if (erro instanceof FalhaIa) return falha(`${ROTULO_PROVEDOR[provedor]}: ${erro.message}`);
    return falha("Não foi possível ler a chave guardada. Tente de novo; se continuar, cole a chave outra vez.");
  }
}
