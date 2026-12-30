import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";

test("Novo pedido: o texto livre vira itens na lista e a pessoa corrige e guarda", async ({ page }) => {
  await ligarIa(page);
  await page.goto("/pedido?novo=1");
  const form = page.getByRole("dialog", { name: "Novo pedido" });
  const resultado = form.getByTestId("ia-pedido-texto");
  const montar = form.getByRole("button", { name: "Montar itens" });
  await montar.click();
  await expect(resultado).toContainText("Escreva o que precisa.");

  const texto = form.getByLabel("Escreva o que precisa");
  await texto.fill("2 kits de extração e luva nitrílica P");
  await montar.click();
  await expect(resultado).toContainText("Adicionei 2 itens à lista.");
  await expect(resultado).toContainText("“2 kits de extração”: 2 kit de Kit extração E2E");
  await expect(resultado).toContainText("O texto não diz a quantidade: coloquei 1.");
  await expect(resultado).toContainText("Não diz se é com ou sem pó.");
  await expect(texto).toHaveValue(""); // apertar de novo não repete os itens
  // texto que ainda não virou item segura o envio, para não se perder
  const pendente = () => texto.evaluate((campo: HTMLTextAreaElement) => campo.validationMessage);
  expect(await pendente()).toBe("");
  await texto.fill("mais 1 pipeta");
  expect(await pendente()).toContain("Montar itens");
  await texto.fill("");
  expect(await pendente()).toBe("");

  const lista = form.getByTestId("novo-pedido-itens");
  const kit = lista.getByRole("row", { name: /Kit extração E2E/ });
  await expect(kit).toContainText("Fabricante E2E · cód. KX-900");
  await expect(kit).toContainText("R$ 100,00");
  await expect(kit.getByTestId("item-novo")).toHaveCount(0);
  await expect(lista.getByRole("row", { name: /Luva nitrílica P/ }).getByTestId("item-novo")).toBeVisible();

  // o item montado se edita como qualquer outro
  await lista.getByRole("button", { name: "Editar Luva nitrílica P" }).click();
  const campos = form.getByTestId("novo-pedido-item-campos");
  await expect(campos.getByLabel("Especificação", { exact: true })).toHaveValue("Luva nitrílica P");
  await campos.getByLabel("Qtd").fill("3");
  await form.getByRole("button", { name: "Adicionar item" }).click();

  await form.getByLabel("Título do pedido").fill(`Pedido em texto livre ${Date.now()}`);
  await form.getByRole("radiogroup", { name: "Tipo de material ou despesa" }).getByText("Material de consumo geral (campo, coleta)", { exact: true }).click();
  await form.getByRole("radiogroup", { name: "Objetivo" }).getByText("Projeto", { exact: true }).click();
  await form.getByRole("button", { name: "Guardar rascunho" }).click();
  await expect(page).toHaveURL(/\/pedido\/\d+$/);
  await expect(page.getByRole("row", { name: /Kit extração E2E/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Luva nitrílica P/ })).toContainText("3");
});

test("Resumir o projeto: ligada, com o símbolo da IA, escreve o parágrafo; desligada, some", async ({ page }) => {
  await ligarIa(page);
  await page.goto("/projetos/2");
  const botao = page.getByRole("button", { name: "Resumir o projeto" });
  await expect(botao.locator("[data-icone-ia]")).toBeVisible();
  await botao.click();
  await expect(page.getByTestId("ia-resumir-projeto")).toContainText("O projeto está no começo do prazo.");

  await page.goto("/governanca/configuracoes");
  const ligada = page.getByLabel("Resumir o projeto: ligada");
  await ligada.uncheck();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: DeepSeek.")).toBeVisible();
  await page.goto("/projetos/2");
  await expect(page.getByTestId("painel-projeto")).toBeVisible();
  await expect(botao).toHaveCount(0);

  // o mesmo servidor serve os outros roteiros: volta a ficar ligada
  await page.goto("/governanca/configuracoes");
  await ligada.check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Salvo. Motor em uso: DeepSeek.")).toBeVisible();
});
