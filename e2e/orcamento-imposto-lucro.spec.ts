import { expect, test } from "@playwright/test";

// Dono, 29/12/2026: imposto e lucro não são fixos; cada orçamento nasce com os
// dois em branco e a pessoa preenche na hora.

test("orçamento novo nasce sem imposto nem lucro e cobra os dois", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova?copiar=1");
  await page.getByLabel(/^Título/).fill("Imposto e lucro na hora");
  await page.getByLabel("Nome do cliente").fill("Cliente do roteiro");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+$/);
  const orcamento = page.url();

  const resumo = page.getByRole("group", { name: "Resumo do orçamento" });
  await expect(resumo).toContainText("Total a calcular");
  await resumo.getByRole("button", { name: /para emitir$/ }).click();
  await page.getByRole("link", { name: "Falta informar o imposto e o lucro" }).click();
  await expect(page).toHaveURL(/etapa=parametros$/);

  const imposto = page.getByLabel("Impostos (%)");
  const lucro = page.getByLabel("Lucro (%)");
  await expect(imposto).toHaveValue("");
  await expect(lucro).toHaveValue("");
  await expect(page.getByLabel("Taxa de incubação (UFPR) (%)")).not.toHaveValue("");

  // um só não basta: o navegador segura o envio no campo vazio
  await imposto.fill("12.5");
  await page.getByRole("button", { name: /Salvar e ir para a proposta/ }).click();
  await expect(lucro).toBeFocused();
  await expect(page).toHaveURL(/etapa=parametros$/);

  await lucro.fill("18");
  await page.getByRole("button", { name: /Salvar e ir para a proposta/ }).click();
  await expect(page).toHaveURL(/etapa=final&parametros_salvos=1/);
  await expect(page.getByText("Falta informar o imposto e o lucro")).toHaveCount(0);

  await page.goto(`${orcamento}?etapa=parametros`);
  await expect(imposto).toHaveValue("12.5");
  await expect(lucro).toHaveValue("18");
});
