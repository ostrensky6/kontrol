import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";
import { pedidoNaCotacao, registrarTresOrcamentos } from "./ajudas/novo-pedido";

test("Comparar orçamentos: lê os documentos uma vez e mostra os fornecedores lado a lado", async ({ page }) => {
  await ligarIa(page);
  await pedidoNaCotacao(page, `Comparação de orçamentos ${Date.now()}`);
  const quadro = page.getByTestId("comparacao-orcamentos");
  await expect(quadro).toHaveCount(0);
  await registrarTresOrcamentos(page);

  await expect(quadro.getByRole("table")).toHaveCount(0);
  await quadro.getByRole("button", { name: "Comparar", exact: true }).click();
  const tabela = quadro.getByRole("table");
  await expect(tabela.getByRole("columnheader")).toHaveText(["Item do pedido", /Loja Alfa E2E/, /Loja Beta E2E/, /Loja Gama E2E/]);
  const celulas = tabela.locator("tbody tr").first().getByRole("cell");
  await expect(celulas.nth(0)).toHaveText("Não achei no documento");
  await expect(celulas.nth(1)).toContainText(/R\$\s150,00.*Menor preço.*R\$\s75,00 por .+Marca diferente/);
  await expect(celulas.nth(2)).toContainText(/R\$\s180,00/);
  await expect(celulas.nth(2)).not.toContainText("Menor preço");
  await expect(tabela.getByRole("row", { name: /^Frete/ })).toContainText(/Não informado.*À parte: R\$\s45,00.*Incluso/);
  await expect(tabela.getByRole("row", { name: /^Itens do pedido/ })).toContainText(/0 de 1.*1 de 1.*1 de 1/);
  // o mais barato não traz o item, e o frete à parte muda o menor dos completos
  await expect(quadro).toContainText("Loja Alfa E2E tem o menor total, mas não achei 1 item do pedido no documento.");
  await expect(quadro).toContainText(/Entre os que trazem o pedido inteiro, o menor é Loja Gama E2E: R\$\s180,00\./);

  // fica guardada no pedido: ao voltar, está lá sem consultar de novo
  await page.goto(page.url());
  await expect(quadro.getByRole("table")).toBeVisible();
  await expect(quadro.getByRole("button", { name: "Comparar", exact: true })).toHaveCount(0);
  await quadro.getByRole("button", { name: "Ler os orçamentos de novo" }).click();
  await expect(quadro.getByRole("button", { name: "Ler os orçamentos de novo" })).toBeEnabled();
  await expect(tabela).toBeVisible();
});
