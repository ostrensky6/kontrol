import { expect, test } from "@playwright/test";

// 29/12/2026: as receitas são ligadas ao cadastro por insumo, e não linha por linha.

test("liga de uma vez o insumo com o mesmo nome; o parecido fica para conferir", async ({ page }) => {
  await page.goto("/analises");
  await page.getByRole("link", { name: "Ligar ao cadastro" }).click();
  await expect(page.getByRole("heading", { name: "Ligar receitas ao cadastro" })).toBeVisible();

  const igual = page.getByRole("checkbox", { name: /INSUMO MOCK qPCR_SF/ });
  const parecido = page.getByRole("checkbox", { name: /Insumo mock Sanger alternativo/ });
  await expect(igual).toBeChecked();
  await expect(parecido).not.toBeChecked();
  await expect(page.getByText("Nome parecido: confira")).toBeVisible();

  await page.getByRole("button", { name: "Ligar 1 marcado" }).click();
  await expect(page.getByText("1 insumo ligado: 1 linha de receita em 1 análise.")).toBeVisible();
  await expect(igual).toHaveCount(0);
  await expect(parecido).toBeVisible();
});
