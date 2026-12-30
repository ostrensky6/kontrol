/**
 * Asterisco dos formulários de orçamento. Só o título é exigido para salvar; os
 * outros campos marcados são cobrados na emissão da proposta (dono, 28/09), e a
 * marca diz isso a quem passa o mouse e a quem usa leitor de tela.
 */
export function MarcaCampo({ naEmissao = false }: { naEmissao?: boolean }) {
  const texto = naEmissao ? "Cobrado na hora de emitir a proposta" : "Obrigatório";
  return (
    <>
      <span aria-hidden title={texto} className="ml-0.5 font-semibold text-danger-strong">*</span>
      <span className="sr-only">({texto.toLowerCase()})</span>
    </>
  );
}
