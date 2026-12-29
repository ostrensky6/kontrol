import { expect, test } from "@playwright/test";

// 29/12/2026: o orçamento cobra as corridas que a quantidade pede, a emissão pede
// confirmação com imposto ou lucro em 0% e as porcentagens se ajustam numa tela só.

test("orçamento mostra quantas corridas são e quantas amostras ainda cabem", async ({ page }) => {
  await page.goto("/orcamento/2");
  const analises = page.locator("#analises-quantidades");
  await expect(analises.getByText("1 corrida de 12 cheia")).toBeVisible();
  await expect(analises.getByText("1 corrida de 12 · cabem mais 7")).toBeVisible();
  await expect(analises.getByText(/por amostra/).first()).toBeVisible();
});

test("emitir com imposto e lucro em 0% pede confirmação", async ({ page }) => {
  const gravar = async (imposto: string, lucro: string) => {
    await page.goto("/orcamento/demandas/1?etapa=parametros");
    await page.getByLabel("Impostos (%)").fill(imposto);
    await page.getByLabel("Lucro (%)").fill(lucro);
    await page.getByRole("button", { name: /^Salvar e ir para a proposta/ }).click();
    await expect(page).toHaveURL(/etapa=final/);
  };
  await page.goto("/orcamento/demandas/1?etapa=parametros");
  const antes = [await page.getByLabel("Impostos (%)").inputValue(), await page.getByLabel("Lucro (%)").inputValue()];

  await gravar("0", "0");
  const confirmar = page.getByRole("checkbox", { name: /Imposto e lucro estão em 0%/ });
  await expect(confirmar).toBeVisible();
  await expect(confirmar).not.toBeChecked();

  await gravar("10", "0");
  await expect(page.getByRole("checkbox", { name: /^Lucro está em 0%/ })).toBeVisible();

  // devolve os percentuais: outros testes emitem esta mesma proposta
  await gravar(antes[0], antes[1]);
  await expect(page.getByRole("checkbox", { name: /em 0%/ })).toHaveCount(0);
});

test("porcentagens do overhead são ajustadas de uma vez, com o efeito na hora", async ({ page }) => {
  await page.goto("/cadastros/overhead");
  await page.getByRole("button", { name: "Ajustar porcentagens" }).click();
  const painel = page.getByRole("form", { name: "Ajustar porcentagens" });
  const salvar = painel.getByRole("button", { name: "Salvar porcentagens" });
  await expect(salvar).toBeDisabled();

  await painel.getByLabel("Aluguel E2E").fill("50");
  await painel.getByLabel("Energia E2E").fill("12,5");
  await expect(painel).toContainText("R$ 5,13"); // 10 × 50% + 1 × 12,5%
  await salvar.click();
  await expect(painel.getByText("2 porcentagens salvas.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Aluguel E2E/ })).toContainText("50");

  // valor fora da faixa não grava e fica marcado
  await painel.getByLabel("Aluguel E2E").fill("150");
  await salvar.click();
  await expect(painel.getByText("Informe de 0 a 100.")).toBeVisible();

  await painel.getByLabel("Aluguel E2E").fill("0");
  await painel.getByLabel("Energia E2E").fill("0");
  await salvar.click();
  await expect(painel.getByText("2 porcentagens salvas.")).toBeVisible();
});
