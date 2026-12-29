import { expect, test, type Page } from "@playwright/test";
import { ligarIa, mudarFuncaoIa } from "./ajudas/ia";

const FUNCAO = "Responder perguntas na busca do topo";

async function abrirBusca(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Buscar" }).first().click();
  const busca = page.getByRole("dialog", { name: "Buscar e navegar" });
  await expect(busca).toBeVisible();
  return { busca, campo: busca.getByRole("combobox") };
}

test("Busca do topo: responde perguntas e continua achando as telas", async ({ page }) => {
  await ligarIa(page);
  const { busca, campo } = await abrirBusca(page);
  const resposta = busca.getByTestId("resposta-kontrol");
  await expect(busca.getByRole("button", { name: "O que vence este mês?" })).toBeVisible();

  // com "?", Enter pergunta; a linha abre a tela de onde o número saiu
  await campo.fill("quanto temos de kit de extração?");
  await campo.press("Enter");
  await expect(resposta).toContainText("Saldo em estoque: kits extração");
  await expect(resposta).toContainText("1 insumo.");
  const linha = resposta.getByRole("button", { name: /Kit extração E2E/ });
  await expect(linha).toContainText("disponíveis");

  // mudar o texto volta para a busca; ajuda responde com a própria Ajuda
  await campo.fill("como dar baixa");
  await expect(resposta).toHaveCount(0);
  await busca.getByRole("button", { name: /Perguntar ao Kontrol/ }).click();
  await expect(resposta).toContainText("Da Ajuda do Kontrol.");
  await expect(resposta.getByRole("button", { name: "Abrir na Ajuda" })).toBeVisible();

  await campo.fill("qual a capital da França?");
  await campo.press("Enter");
  await expect(resposta).toContainText("Ainda não sei responder isso.");

  await campo.fill("quanto temos de kit de extração?");
  await campo.press("Enter");
  await linha.click();
  await expect(page).toHaveURL(/\/estoque\/insumos\/900$/);
  await expect(busca).toBeHidden();

  // sem "?", Enter continua abrindo a tela achada
  const de = await abrirBusca(page);
  await de.campo.fill("notificações");
  await de.campo.press("Enter");
  await expect(page).toHaveURL(/\/notificacoes$/);
});

test("Busca do topo: com a função desligada, é a busca de sempre", async ({ page }) => {
  await ligarIa(page);
  await mudarFuncaoIa(page, FUNCAO, false);
  const { busca, campo } = await abrirBusca(page);
  await campo.fill("o que vence este mês?");
  await expect(busca.getByText("Nada encontrado.")).toBeVisible();
  await campo.press("Enter");
  await expect(busca.getByTestId("resposta-kontrol")).toHaveCount(0);
  await expect(busca.getByRole("button", { name: /Perguntar/ })).toHaveCount(0);
  await mudarFuncaoIa(page, FUNCAO, true);
});
