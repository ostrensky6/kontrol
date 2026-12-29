import { expect, type Page } from "@playwright/test";

/** Liga a IA em Configurações com uma chave inventada (no mock nada sai do computador). */
export async function ligarIa(page: Page) {
  await page.goto("/governanca/configuracoes");
  const deepseek = page.getByRole("row", { name: /DeepSeek/ }).first();
  await deepseek.getByRole("button", { name: /(Colar|Trocar) chave do DeepSeek/ }).click();
  await page.getByLabel("Chave de API do DeepSeek").fill("sk-inventada-para-teste-0000AB12");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByLabel("Motor", { exact: true }).selectOption("deepseek");
  await page.getByLabel("Ligada", { exact: true }).check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: DeepSeek.")).toBeVisible();
}

/** Liga ou desliga uma função em Configurações, pelo nome dela. */
export async function mudarFuncaoIa(page: Page, funcao: string, ligar: boolean) {
  await page.goto("/governanca/configuracoes");
  await page.getByLabel(`${funcao}: ligada`).setChecked(ligar);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: DeepSeek.")).toBeVisible();
}
