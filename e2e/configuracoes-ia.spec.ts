import { expect, test } from "@playwright/test";

// Chave inventada: no mock nada sai do computador.
const CHAVE = "sk-inventada-para-teste-0000AB12";

test("Configurações: cola a chave, testa, liga, troca de motor e vê o uso", async ({ page }) => {
  await page.goto("/governanca/configuracoes");
  await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
  const deepseek = page.getByRole("row", { name: /DeepSeek/ }).first();
  await expect(deepseek).toContainText("Sem chave");
  await expect(deepseek.getByRole("button", { name: "Testar DeepSeek" })).toBeDisabled();
  await expect(page.getByLabel("Motor", { exact: true })).toHaveValue("deepseek");

  // sem chave não liga, e o que foi marcado continua na tela
  await page.getByLabel("Ligada", { exact: true }).check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cole a chave do DeepSeek antes de ligar.")).toBeVisible();
  await expect(page.getByLabel("Ligada", { exact: true })).toBeChecked();

  // chave de outro provedor é recusada antes de sair do navegador para o cofre
  await deepseek.getByRole("button", { name: "Colar chave do DeepSeek" }).click();
  const dialogo = page.getByRole("dialog", { name: "Colar chave do DeepSeek" });
  await dialogo.getByLabel("Chave de API do DeepSeek").fill(`sk-ant-${"a".repeat(30)}`);
  await dialogo.getByRole("button", { name: "Guardar" }).click();
  await expect(dialogo.getByText("Esta chave é da Anthropic. Cole na linha certa.")).toBeVisible();
  await dialogo.getByLabel("Chave de API do DeepSeek").fill(CHAVE);
  await dialogo.getByRole("button", { name: "Guardar" }).click();
  await expect(dialogo).toBeHidden();
  await expect(deepseek).toContainText("AB12");
  expect(await page.content()).not.toContain(CHAVE);

  await deepseek.getByRole("button", { name: "Testar DeepSeek" }).click();
  await expect(page.getByText(/^DeepSeek \(.+\) respondeu em/)).toBeVisible();
  const uso = page.getByRole("region", { name: "Uso e gasto" });
  await expect(uso.getByText("1 consulta", { exact: true })).toBeVisible();
  await expect(uso.getByText(/Saldo no DeepSeek: US\$\s4,20/)).toBeVisible();
  await expect(uso.getByRole("row", { name: /Teste da chave 1/ })).toBeVisible();
  await expect(uso.getByRole("row", { name: /Admin E2E 1/ })).toBeVisible();

  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: DeepSeek.")).toBeVisible();

  // trocar de motor: sem a chave da OpenAI, recusa e diz o que falta
  await page.getByLabel("Motor", { exact: true }).selectOption("openai");
  await expect(page.getByText("Falta a chave da OpenAI.")).toBeVisible();
  await page.getByRole("button", { name: "Colar chave da OpenAI" }).click();
  await page.getByLabel("Chave de API da OpenAI").fill(`sk-proj-${"b".repeat(30)}`);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: OpenAI.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Motor", { exact: true })).toHaveValue("openai");
  await expect(page.getByLabel("Ligada", { exact: true })).toBeChecked();

  // apagar pede confirmação
  await deepseek.getByRole("button", { name: "Apagar chave do DeepSeek" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Apagar" }).click();
  await expect(deepseek).toContainText("Sem chave");
});

test("Configurações cabe no celular sem rolar a página para o lado", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/governanca/configuracoes");
  await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
