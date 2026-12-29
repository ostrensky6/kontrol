/**
 * Leitura que decide uma gravação (auditoria de 29/12, item 1): se o banco não
 * respondeu, a ação para e diz isso. Seguir com vazio ou zero grava dado
 * errado: contagem com diferença que não existe, modelo sem itens, proposta
 * sem os textos.
 *
 * Recebem as respostas já lidas; a causa técnica vai para o registro de erros.
 */
import { relatarErroTecnico } from "@/lib/erros";

type Resposta = { error: { message?: string; code?: string } | null | undefined };

/** `.single()` sem linha é "não encontrado", não falha de leitura. */
const SEM_LINHA = "PGRST116";

export class LeituraFalhouError extends Error {
  readonly code = "LEITURA_FALHOU";
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "LeituraFalhouError";
  }
}

/** A frase para a pessoa quando alguma das leituras falhou; `null` se todas responderam. */
export function avisoDeLeitura(oQue: string, ...respostas: Resposta[]): string | null {
  const falha = respostas.find(({ error }) => error && error.code !== SEM_LINHA)?.error;
  if (!falha) return null;
  relatarErroTecnico({ code: falha.code, message: `Leitura falhou (${oQue}): ${falha.message ?? "sem mensagem"}` });
  return `Não foi possível ler ${oQue}. Nada foi gravado: tente de novo.`;
}

/** Mesma conferência, para a ação que avisa lançando. */
export function garantirLeitura(oQue: string, ...respostas: Resposta[]): void {
  const aviso = avisoDeLeitura(oQue, ...respostas);
  if (aviso) throw new LeituraFalhouError(aviso);
}
