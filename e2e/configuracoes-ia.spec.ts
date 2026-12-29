import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";

// Chave inventada: no mock nada sai do computador.
const CHAVE = "sk-inventada-para-teste-0000AB12";

test("Configurações: cola a chave, testa, liga, troca de motor e vê o uso", async ({ page }) => {
  await page.goto("/governanca/configuracoes");
  await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
  // símbolo da IA colorido (pedido de 29/12): título, uso e botão de teste, cada um com o seu gradiente
  const simbolos = page.locator("svg[data-icone-ia]");
  await expect(simbolos).toHaveCount(3);
  const tracos = await simbolos.evaluateAll((svgs) => svgs.map((svg) => getComputedStyle(svg).stroke));
  expect(new Set(tracos).size).toBe(3);
  for (const traco of tracos) expect(traco).toMatch(/^url\(/);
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

test("Configurações: testa a leitura com um orçamento, sem pedido e sem marcar a tela como alterada", async ({ page }) => {
  await ligarIa(page);
  await page.getByRole("button", { name: "Testar com um orçamento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Testar com um orçamento" });
  const documento = dialogo.getByLabel("Orçamento do fornecedor (PDF ou foto)");
  await documento.setInputFiles({ name: "orcamento.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 orçamento") });
  await dialogo.getByRole("button", { name: "Ler", exact: true }).click();
  const lido = dialogo.getByRole("region", { name: "O que a IA leu" });
  await expect(lido).toContainText("orcamento.pdf");
  await expect(lido).toContainText("Loja Delta E2E Ltda");
  await expect(lido).toContainText(/R\$\s1\.234,56/);
  await expect(lido).toContainText("Prazo no documento: 10 dias úteis. Preenchi 14 dias corridos.");
  await expect(lido.getByRole("row", { name: /Item orçado 1 cx/ })).toBeVisible();

  // outro documento: nada do primeiro pode sobrar
  await documento.setInputFiles({ name: "ilegivel.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 vazio") });
  await dialogo.getByRole("button", { name: "Ler", exact: true }).click();
  await expect(lido).toContainText("ilegivel.pdf");
  await expect(lido).not.toContainText("Loja Delta E2E Ltda");

  await page.keyboard.press("Escape");
  await expect(dialogo).toBeHidden();
  await expect(page.getByText("Alterações não salvas")).toBeHidden();
  await expect(page.getByRole("region", { name: "Uso e gasto" }).getByRole("row", { name: /Ler orçamento do fornecedor 2/ })).toBeVisible();
});
