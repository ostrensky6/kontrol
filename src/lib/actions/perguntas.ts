"use server";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import { hojeIso } from "@/lib/formatters";
import { consultarIaEmCampos, funcaoIaDisponivel } from "@/lib/ia/servidor";
import { ASSUNTOS, ESQUEMA_PERGUNTA, INSTRUCOES_PERGUNTA, MAXIMO_DA_PERGUNTA, interpretarPergunta, mensagemPergunta } from "@/lib/perguntas/pergunta";
import { responder, type Resposta } from "@/lib/perguntas/respostas";
import { createClientUntyped } from "@/lib/supabase/server";

/** A busca do topo só oferece a pergunta a quem pode usar a IA. */
export async function podePerguntar(): Promise<boolean> {
  return funcaoIaDisponivel("perguntas");
}

/** Só a pergunta vai para a IA. A resposta sai do banco, com a permissão de quem perguntou. Não grava nada. */
export async function perguntarAoKontrol(texto: string): Promise<{ ok: true; resposta: Resposta } | { ok: false; message: string }> {
  const pergunta = String(texto ?? "").replace(/\s+/g, " ").trim().slice(0, MAXIMO_DA_PERGUNTA);
  if (!pergunta) return { ok: false, message: "Escreva a pergunta. Ex.: o que vence este mês?" };
  const hoje = hojeIso();
  const lida = await consultarIaEmCampos("perguntas", {
    instrucoes: INSTRUCOES_PERGUNTA,
    mensagem: mensagemPergunta(pergunta, hoje),
    maxTokens: 2_000,
    esquema: ESQUEMA_PERGUNTA,
  });
  if (!lida.ok) return lida;
  const entendida = interpretarPergunta(lida.dados);
  if (!entendida) {
    return { ok: false, message: "Ainda não sei responder isso. Pergunte sobre estoque, validade, reposição, compras, pedidos, projetos ou como usar o Kontrol." };
  }
  const { permissao } = ASSUNTOS[entendida.assunto];
  if (permissao && !(await pode(permissao))) return semPermissao(permissao);
  const resposta = await responder(await createClientUntyped(), entendida, hoje).catch(() => null);
  return resposta ? { ok: true, resposta } : { ok: false, message: "Entendi a pergunta, mas não consegui ler os dados agora. Tente de novo." };
}
