import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { semPermissao, temPermissao } from "@/lib/auth/permissao-efetiva";
import { usuarioAtual } from "@/lib/auth/roles";
import { registrarErro } from "@/lib/monitoramento/erros";
import { createAdminClientUntyped } from "@/lib/supabase/admin";
import {
  ROTULO_PROVEDOR,
  custoEmDolar,
  ehProvedor,
  modeloDoProvedor,
  rotuloDaFuncao,
  type FuncaoIa,
  type Modelo,
  type Provedor,
  type Tokens,
} from "./catalogo";
import { lerJson } from "./esquema";
import { FalhaIa, perguntar, type Pergunta, type Resposta } from "./provedores";

/** Cliente de serviço; no mock E2E, o mesmo armazém das telas. */
async function clienteServico(): Promise<SupabaseClient> {
  if (process.env.PLAYWRIGHT_MOCK_SUPABASE === "1") {
    const { createMockAdminClient } = await import("@/lib/testing/mock-supabase");
    return createMockAdminClient() as unknown as SupabaseClient;
  }
  return createAdminClientUntyped();
}

/** Lê a chave do cofre. Nunca devolva este valor a uma tela nem o grave em registro. */
export async function lerChave(provedor: Provedor): Promise<string | null> {
  const supabase = await clienteServico();
  const { data, error } = await supabase.rpc("ia_chave", { p_provedor: provedor });
  if (error) throw new Error(`Leitura da chave de IA falhou: ${error.code ?? "sem código"}`);
  return typeof data === "string" && data ? data : null;
}

type Uso = {
  usuarioId: string | null;
  funcao: FuncaoIa | "teste";
  provedor: Provedor;
  modelo: string;
  tokens: Tokens;
  inicio: Date;
  erro: string | null;
};

/** Uma linha por consulta. Se não gravar, a consulta segue e o erro vai para Erros do app. */
async function registrarUso(uso: Uso) {
  const supabase = await clienteServico();
  const { data: config } = await supabase.from("ia_configuracao").select("cotacao_dolar").eq("id", 1).single();
  const { error } = await supabase.from("ia_uso").insert({
    ocorrido_em: uso.inicio.toISOString(),
    usuario_id: uso.usuarioId,
    funcao: uso.funcao,
    provedor: uso.provedor,
    modelo: uso.modelo,
    ok: uso.erro === null,
    erro: uso.erro,
    tokens_entrada: uso.tokens.entrada,
    tokens_cache: uso.tokens.cache,
    tokens_saida: uso.tokens.saida,
    custo_usd: custoEmDolar(uso.provedor, uso.modelo, uso.tokens, uso.inicio),
    cotacao_dolar: Number(config?.cotacao_dolar ?? 5.65),
    duracao_ms: Date.now() - uso.inicio.getTime(),
  });
  if (error) {
    await registrarErro({ origem: "banco", mensagem: `Uso da IA não registrado: ${error.message}`, codigo: error.code ?? null });
  }
}

/** Pergunta ao motor e registra o uso, dê certo ou não. */
export async function perguntarERegistrar(
  funcao: FuncaoIa | "teste",
  pergunta: Omit<Pergunta, "chave">,
): Promise<Resposta> {
  const [chave, usuario] = await Promise.all([lerChave(pergunta.provedor), usuarioAtual()]);
  if (!chave) throw new FalhaIa("sem_chave");
  const uso = { usuarioId: usuario?.id ?? null, funcao, provedor: pergunta.provedor, modelo: pergunta.modelo, inicio: new Date() };
  try {
    const resposta = await perguntar({ ...pergunta, chave });
    await registrarUso({ ...uso, tokens: resposta.tokens, erro: null });
    return resposta;
  } catch (erro) {
    const falha = erro instanceof FalhaIa ? erro : new FalhaIa("resposta");
    await registrarUso({ ...uso, tokens: falha.tokens, erro: falha.motivo });
    // só o código da resposta: o texto do provedor pode repetir o documento
    if (falha.motivo === "resposta" || falha.motivo === "arquivo") {
      await registrarErro({
        origem: "servidor",
        mensagem: `IA (${funcao}, ${uso.modelo}): ${falha.motivo}, ${falha.status ? `HTTP ${falha.status}` : "fora do formato"}`,
      });
    }
    throw falha;
  }
}

type PerguntaDaFuncao = Pick<Pergunta, "instrucoes" | "mensagem" | "maxTokens" | "arquivo" | "esquema">;
export type RespostaIa = { ok: true; texto: string } | { ok: false; message: string };
export type RespostaIaEmCampos = { ok: true; dados: Record<string, unknown> } | { ok: false; message: string };

type MotorDaFuncao = { ok: true; provedor: Provedor; modelo: Modelo; temChave: boolean } | { ok: false; message: string };

/** O motor de Configurações para a função, ou por que ela não pode ser usada agora. */
async function motorDaFuncao(funcao: FuncaoIa): Promise<MotorDaFuncao> {
  const supabase = await clienteServico();
  const [config, regra, motores] = await Promise.all([
    supabase.from("ia_configuracao").select("ligada, provedor").eq("id", 1).single(),
    supabase.from("ia_funcoes").select("ligada, provedor").eq("funcao", funcao).single(),
    supabase.from("ia_provedores").select("provedor, modelo, chave_final"),
  ]);
  if (config.error || regra.error || motores.error) {
    return { ok: false, message: "Não foi possível ler as configurações da inteligência artificial. Tente de novo." };
  }
  if (!config.data.ligada) return { ok: false, message: "A inteligência artificial está desligada em Configurações." };
  if (!regra.data.ligada) return { ok: false, message: `“${rotuloDaFuncao(funcao)}” está desligada em Configurações.` };
  const provedor = regra.data.provedor ?? config.data.provedor;
  const motor = (motores.data ?? []).find((item) => item.provedor === provedor);
  const modelo = ehProvedor(provedor) ? modeloDoProvedor(provedor, motor?.modelo) : null;
  if (!ehProvedor(provedor) || !modelo) return { ok: false, message: "Escolha o motor em Configurações." };
  return { ok: true, provedor, modelo, temChave: Boolean(motor?.chave_final) };
}

/** A tela só mostra o botão da IA para quem pode usá-la e com a função pronta para responder. */
export async function funcaoIaDisponivel(funcao: FuncaoIa): Promise<boolean> {
  try {
    if (!(await temPermissao("ia.usar"))) return false;
    const motor = await motorDaFuncao(funcao);
    return motor.ok && motor.temChave;
  } catch {
    return false; // sem a IA, a tela segue como sempre foi
  }
}

/**
 * Porta única das funções com IA: confere o privilégio, se a IA e a função
 * estão ligadas, escolhe o motor de Configurações e registra o uso. Nunca
 * lança: a tela mostra a mensagem e a pessoa continua à mão.
 */
export async function consultarIa(funcao: FuncaoIa, pergunta: PerguntaDaFuncao): Promise<RespostaIa> {
  if (!(await temPermissao("ia.usar"))) return semPermissao("ia.usar");
  try {
    const motor = await motorDaFuncao(funcao);
    if (!motor.ok) return motor;
    const { provedor, modelo } = motor;
    if (pergunta.arquivo && modelo.soTexto) {
      return { ok: false, message: `O modelo ${modelo.rotulo} não lê arquivos. Escolha outro em Configurações.` };
    }
    try {
      const { texto } = await perguntarERegistrar(funcao, { ...pergunta, provedor, modelo: modelo.id });
      return { ok: true, texto };
    } catch (erro) {
      if (erro instanceof FalhaIa) return { ok: false, message: `${ROTULO_PROVEDOR[provedor]}: ${erro.message}` };
      throw erro;
    }
  } catch (erro) {
    await registrarErro({ origem: "servidor", mensagem: `Consulta à IA falhou: ${erro instanceof Error ? erro.message : "sem mensagem"}` });
    return { ok: false, message: "Não foi possível consultar a inteligência artificial. Continue preenchendo à mão." };
  }
}

/** Como `consultarIa`, com a resposta em campos. Os valores ainda precisam ser conferidos por quem chama. */
export async function consultarIaEmCampos(
  funcao: FuncaoIa,
  pergunta: PerguntaDaFuncao & Required<Pick<PerguntaDaFuncao, "esquema">>,
): Promise<RespostaIaEmCampos> {
  const resposta = await consultarIa(funcao, pergunta);
  return resposta.ok ? { ok: true, dados: lerJson(resposta.texto) ?? {} } : resposta;
}
