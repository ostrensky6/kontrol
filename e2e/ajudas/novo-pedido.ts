import { expect, type Locator, type Page } from "@playwright/test";

/**
 * 0188 (ordem nova das aprovações, 27/11/2026): todo pedido escolhe o
 * laboratório ou o campo. 0189 (relatório da Rafaela, 28/11/2026): o "Novo
 * pedido" leva só o orçamento prévio; os 3 orçamentos de fornecedores
 * diferentes, cada um com o documento, entram na cotação, depois das três
 * aprovações (0190). Ajuda dos roteiros que enviam pelo "Novo pedido".
 */
export async function escolherLaboratorioOuCampo(form: Locator, rotulo = "Genética · Coordenação E2E") {
  await form.getByLabel("Laboratório ou campo").selectOption({ label: rotulo });
}

/** O que a ordem nova pede no "Novo pedido" além do que já se preenchia. */
export async function completarParaOrdemNova(form: Locator) {
  await escolherLaboratorioOuCampo(form);
}

/**
 * Cotação na página do pedido (status "Cotação com o solicitante"): registra os
 * 3 orçamentos, cada um com o documento, pelo quadro "Cotação: 3 orçamentos".
 * Não envia: o roteiro aperta "Enviar cotação ao financeiro".
 */
export async function registrarTresOrcamentos(
  page: Page,
  valores: [string, string, string] = ["120.00", "150.00", "180.00"],
  fornecedores: [string, string, string] = ["Loja Alfa E2E", "Loja Beta E2E", "Loja Gama E2E"],
) {
  const quadro = page.getByTestId("orcamentos-pedido");
  for (const [i, valor] of valores.entries()) {
    const form = quadro.locator("form").filter({ has: page.getByRole("button", { name: "Registrar orçamento" }) });
    await form.getByLabel("Ou nome do fornecedor").fill(fornecedores[i]);
    await form.getByLabel("Valor total (R$)").fill(valor);
    await form.getByLabel("Documento do orçamento (PDF do fornecedor)").setInputFiles({
      name: `orcamento-${i + 1}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from(`%PDF-1.4 orçamento ${i + 1}`),
    });
    await form.getByRole("button", { name: "Registrar orçamento" }).click();
    await expect(quadro.getByRole("listitem").filter({ hasText: fornecedores[i] })).toBeVisible();
  }
}

/** Cria pelo "Novo pedido" e envia: para na primeira aprovação da ordem nova. */
export async function novoPedidoEnviado(page: Page, titulo: string) {
  await page.goto("/pedido");
  await page.getByRole("button", { name: "Novo pedido" }).click();
  const form = page.getByRole("dialog", { name: "Novo pedido" });
  const campos = form.getByTestId("novo-pedido-item-campos");
  await expect(campos).toBeVisible();
  await form.getByLabel("Título do pedido").fill(titulo);
  await form.getByRole("combobox", { name: "Projeto", exact: true }).selectOption({ label: "Projeto com coordenação E2E · Coordenação E2E" });
  await form.getByRole("radiogroup", { name: "Tipo de material ou despesa" }).getByText("Material de consumo de laboratório", { exact: true }).click();
  await form.getByRole("radiogroup", { name: "Objetivo" }).getByText("Projeto", { exact: true }).click();
  await form.getByLabel("Justificativa técnica").fill("Extração de DNA das amostras da campanha de dezembro.");
  // item do cadastro: a aprovação financeira não trava por item novo
  await campos.getByLabel("Insumo existente").fill("KX-900");
  await expect(campos.getByTestId("codigo-fabricante-escolhido")).toBeVisible();
  await campos.getByLabel("Qtd").fill("2");
  await form.getByRole("button", { name: "Adicionar item" }).click();
  await completarParaOrdemNova(form);
  await form.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(page).toHaveURL(/\/pedido\/\d+$/);
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  return page.url();
}

const status = (page: Page, rotulo: string) => page.getByText(rotulo, { exact: true }).first();

/** As três aprovações (laboratório ou campo, financeiro com a fonte, projeto): o pedido chega à cotação. */
export async function ateACotacao(page: Page, fonte = "Ineo") {
  await page.getByRole("button", { name: "Aprovar pelo laboratório ou campo" }).click();
  await expect(status(page, "Aguardando financeiro")).toBeVisible();
  await page.getByRole("combobox", { name: "Fonte de pagamento" }).selectOption(fonte);
  await page.getByRole("button", { name: "Aprovar com esta fonte" }).click();
  await expect(status(page, "Aguardando coordenador do projeto")).toBeVisible();
  await page.getByRole("button", { name: "Aprovar pedido" }).click();
  await expect(status(page, "Cotação com o solicitante")).toBeVisible();
}

/** Pedido novo já com as três aprovações, pronto para receber os orçamentos. */
export async function pedidoNaCotacao(page: Page, titulo: string) {
  await novoPedidoEnviado(page, titulo);
  await ateACotacao(page);
}
