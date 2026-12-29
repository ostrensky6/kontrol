import { expect, test } from "@playwright/test";
import { ligarIa, mudarFuncaoIa } from "./ajudas/ia";

const FUNCAO = "Ler o rótulo na chegada do material";
const FOTO = { name: "rotulo.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) };

test("Registrar chegada: a foto do rótulo preenche lote e validade, sem registrar nada", async ({ page }) => {
  const linha = page.getByRole("row").filter({ hasText: "Mix PCR da compra E2E" });
  const chegada = page.getByRole("dialog", { name: "Registrar chegada do item" });

  await ligarIa(page);
  // com a função desligada, o formulário é o de sempre
  await mudarFuncaoIa(page, FUNCAO, false);
  await page.goto("/recebimento");
  await linha.getByRole("button", { name: "Registrar chegada" }).click();
  await expect(chegada).toBeVisible();
  await expect(chegada.getByLabel("Foto do rótulo")).toHaveCount(0);

  await mudarFuncaoIa(page, FUNCAO, true);
  await page.goto("/recebimento");
  await linha.getByRole("button", { name: "Registrar chegada" }).click();
  await chegada.getByRole("button", { name: "Ler rótulo" }).click();
  await expect(chegada.getByTestId("ia-ler-rotulo")).toHaveText("Escolha primeiro a foto do rótulo.");
  await chegada.getByLabel("Foto do rótulo").setInputFiles(FOTO);
  await chegada.getByRole("button", { name: "Ler rótulo" }).click();
  await expect(chegada.getByTestId("ia-ler-rotulo")).toContainText("Preenchi código do lote e validade.");
  await expect(chegada.getByTestId("ia-ler-rotulo")).toContainText("O rótulo só traz mês e ano: preenchi o último dia do mês.");
  await expect(chegada.getByLabel("Código do lote")).toHaveValue("LT-2027-E2E");
  await expect(chegada.getByLabel("Validade")).toHaveValue("2099-06-30");
  // a quantidade continua sendo da pessoa
  await expect(chegada.locator('[name="quantidade_recebida"]')).toHaveValue("3");
  await chegada.getByRole("button", { name: "Cancelar" }).click();
  await expect(linha.getByRole("button", { name: "Registrar chegada" })).toBeVisible();

  // a mesma leitura na compra, no pedido e na chegada sem pedido
  await page.goto("/compras/9401");
  await page.getByRole("button", { name: "Registrar chegada" }).first().click();
  await expect(chegada.getByRole("button", { name: "Ler rótulo" })).toBeVisible();
  await page.goto("/pedido/504");
  await page.getByTestId("chegada-pela-compra").getByRole("button", { name: "Registrar chegada" }).click();
  await expect(chegada.getByRole("button", { name: "Ler rótulo" })).toBeVisible();
  await page.goto("/estoque");
  await page.getByRole("button", { name: "Registrar chegada" }).first().click();
  const avulsa = page.getByRole("dialog", { name: "Registrar chegada sem pedido" });
  await avulsa.getByLabel("Foto do rótulo").setInputFiles(FOTO);
  await avulsa.getByRole("button", { name: "Ler rótulo" }).click();
  await expect(avulsa.getByLabel("Número do lote")).toHaveValue("LT-2027-E2E");
  await expect(avulsa.getByLabel("Validade")).toHaveValue("2099-06-30");
});
