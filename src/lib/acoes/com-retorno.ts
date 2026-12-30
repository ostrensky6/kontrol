import { falha, mensagemDoBanco, type EstadoAcao } from "@/lib/erros";

/** `redirect()` e `notFound()` funcionam lançando: precisam passar direto para o Next. */
function ehNavegacao(erro: unknown): boolean {
  const { digest, message } = (erro ?? {}) as { digest?: unknown; message?: unknown };
  return String(digest ?? message ?? "").startsWith("NEXT_");
}

/**
 * Corpo de uma server action de formulário: a recusa (permissão, leitura que
 * falhou, gravação que não atingiu nada) volta como `{ ok: false, message }`.
 * Em produção, um `throw` chegaria à pessoa como a tela genérica de erro, sem
 * dizer o motivo e apagando o que ela digitou.
 */
export async function comRetorno(executar: () => Promise<EstadoAcao | void>, feito?: string): Promise<EstadoAcao> {
  try {
    return (await executar()) ?? { ok: true, message: feito };
  } catch (erro) {
    if (ehNavegacao(erro)) throw erro;
    return falha(mensagemDoBanco(erro));
  }
}
