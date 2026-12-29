import { formatDateTime } from "@/lib/formatters";

/** O que o cliente pode responder pelo link, além de aprovar (0202). */
export const TIPOS_RESPOSTA = ["ajuste", "recusa"] as const;
export type TipoResposta = (typeof TIPOS_RESPOSTA)[number];

export type RespostaCliente = { tipo: TipoResposta; nome: string; mensagem: string | null; em: string };

export function ehTipoResposta(valor: unknown): valor is TipoResposta {
  return TIPOS_RESPOSTA.includes(valor as TipoResposta);
}

/** Motivo devolvido por responder_orcamento_publico, em palavras para o cliente. */
const MOTIVOS: Record<string, string> = {
  sem_nome: "Informe o seu nome.",
  sem_mensagem: "Escreva o que precisa mudar na proposta.",
  ja_aprovada: "Esta proposta já foi aprovada. Fale com o responsável para mudar alguma coisa.",
  versao_nova: "Existe uma versão mais nova desta proposta. Peça o link atualizado ao responsável.",
  limite: "Já recebemos vários pedidos por este link. Fale direto com o responsável pela proposta.",
};

export function mensagemDoMotivo(motivo: string | null | undefined): string {
  return MOTIVOS[motivo ?? ""] ?? "Não foi possível registrar a sua resposta: o link não está mais disponível. Fale com o responsável pela proposta.";
}

/** Para a equipe: "Maria pediu ajuste pelo link em 29/12/2026, 18:40". */
export function resumoDaResposta(resposta: RespostaCliente): string {
  return `${resposta.nome} ${resposta.tipo === "ajuste" ? "pediu ajuste" : "recusou a proposta"} pelo link em ${formatDateTime(resposta.em)}`;
}
