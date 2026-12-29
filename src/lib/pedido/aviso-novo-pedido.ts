/** "Novo pedido" grava e envia de uma vez; se uma parte não saiu, o pedido fica como rascunho e diz por quê. */
export function avisoDoNovoPedido(status: string, aviso: string | undefined, travaEnvio: string | null): string | null {
  if (status !== "rascunho") return null;
  if (aviso === "itens") return "O pedido foi guardado como rascunho, mas os itens não foram gravados. Inclua os itens abaixo e envie para aprovação.";
  if (aviso === "documentos") return "O pedido foi guardado como rascunho, mas um documento não foi gravado. Registre-o em “Documentos”, abaixo, e envie para aprovação.";
  if (aviso === "envio") return `O pedido foi guardado como rascunho, mas não seguiu para aprovação. ${travaEnvio ?? "Confira o que falta em “Conferir e enviar”, abaixo, e envie de novo."}`;
  return null;
}
