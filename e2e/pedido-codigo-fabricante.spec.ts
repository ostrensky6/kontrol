import { expect, test } from "@playwright/test";

/**
 * Código do fabricante identifica o produto exato: digitar o código no campo
 * "Insumo existente" escolhe o insumo, mostra o código e leva marca e código
 * para o item, para quem cota e quem recebe conferirem o produto certo.
 */
test("escolhe o insumo do pedido pelo código do fabricante", async ({ page }) => {
  await page.goto("/pedido/501");
  const linha = page.getByRole("row", { name: /Etanol absoluto 1 L/ });
  await expect(linha.getByTestId("item-codigo-fabricante")).toHaveText("Código do fabricante: KX-900");

  await linha.getByRole("button", { name: "Editar" }).click();
  const dialog = page.getByRole("dialog");
  const busca = dialog.getByLabel("Insumo existente");
  await expect(busca).toHaveAttribute("placeholder", "Produto, marca, código ou categoria");
  await expect(busca).toHaveValue("Kit extração E2E | Fabricante E2E | cód. KX-900");

  await busca.fill("kx 900");
  await expect(dialog.getByTestId("codigo-fabricante-escolhido")).toHaveText("Código do fabricante: KX-900 (Fabricante E2E)");
  await expect(dialog.getByLabel("Especificação", { exact: true })).toHaveValue("Kit extração E2E");
  await expect(dialog.getByLabel("Marca/modelo")).toHaveValue("Fabricante E2E · cód. KX-900");
  await expect(dialog.getByLabel("Selecionar insumo na lista filtrada")).toContainText("Kit extração E2E · Fabricante E2E · cód. KX-900");
});

/**
 * Pedido da Sandra (29/12/2026): quem solicita reconhece a marca, não o código.
 * No "Novo pedido", a lista e as sugestões da busca mostram a marca.
 */
test("mostra a marca ao escolher o insumo no novo pedido", async ({ page }) => {
  await page.goto("/pedido");
  await page.getByRole("button", { name: "Novo pedido" }).click();
  const campos = page.getByRole("dialog", { name: "Novo pedido" }).getByTestId("novo-pedido-item-campos");
  const lista = campos.getByLabel("Selecionar insumo na lista filtrada");
  await expect(lista.locator("option", { hasText: "Kit extração E2E" })).toHaveText("Kit extração E2E · Fabricante E2E · cód. KX-900");

  // O navegador filtra as sugestões dentro deste texto: com a marca nele, digitar a marca acha o insumo.
  const busca = campos.getByLabel("Insumo existente");
  const sugestao = "Kit extração E2E | Fabricante E2E | cód. KX-900";
  const sugestoes = page.locator(`datalist[id="${await busca.getAttribute("list")}"] option`);
  await expect(sugestoes.and(page.locator('[value*="Fabricante E2E"]'))).toHaveAttribute("value", sugestao);

  await busca.fill(sugestao);
  await expect(campos.getByLabel("Especificação", { exact: true })).toHaveValue("Kit extração E2E");
  await expect(campos.getByLabel("Marca/modelo")).toHaveValue("Fabricante E2E · cód. KX-900");
});
