import { expect, test } from "@playwright/test";

// Auditoria de 29/12/2026, item 3: a busca aceita palavras soltas, em qualquer ordem.

test("cadastro de insumos acha pelas palavras em qualquer ordem", async ({ page }) => {
  await page.goto("/cadastros/insumos");
  const linhas = page.locator("tbody tr");
  await expect(linhas.first()).toBeVisible();
  const busca = page.getByPlaceholder(/buscar/i).first();
  await busca.fill("qpcr_sf insumo");
  await expect(linhas).toHaveCount(1);
  await expect(linhas.first()).toContainText("Insumo mock qPCR_SF");
  await busca.fill("qpcr_sf tubo");
  await expect(page.getByText("Insumo mock qPCR_SF")).toHaveCount(0);
});

test("busca do topo acha a tela pelas palavras fora de ordem", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("combobox").fill("insumos cadastro");
  await expect(dialogo.getByRole("option").first()).toBeVisible();
});
