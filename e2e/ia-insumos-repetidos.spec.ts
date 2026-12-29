import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";

test("Insumos repetidos: a IA aponta o par, a pessoa marca que são diferentes e pode voltar atrás", async ({ page }) => {
  await ligarIa(page);
  await page.goto("/cadastros/qualidade");
  const quadro = page.getByTestId("insumos-repetidos");
  await expect(quadro).toContainText("Nenhum par com o mesmo código ou o mesmo nome.");
  await quadro.getByRole("button", { name: "Procurar parecidos" }).click();
  await expect(quadro).toContainText("Achei mais 1 par para conferir.");
  const linhas = quadro.locator("tbody").getByRole("row");
  await expect(linhas).toHaveCount(1);
  await expect(linhas).toContainText("nome escrito de outro jeito");
  await expect(linhas.getByRole("link").first()).toHaveAttribute("href", "/cadastros/insumos?focus=1");

  await linhas.getByRole("button", { name: /São diferentes/ }).click();
  await expect(quadro).toContainText("Marcado: são diferentes.");
  await expect(linhas).toHaveCount(0);

  // vale para todos e não volta em outra busca
  await page.reload();
  await quadro.getByRole("button", { name: "Procurar parecidos" }).click();
  await expect(quadro).toContainText("Não achei outros pares parecidos.");
  await quadro.getByText("1 par conferido como diferente").click();
  await quadro.getByRole("button", { name: /Conferir de novo/ }).click();
  await expect(quadro).toContainText("O par voltou à conferência.");
  await expect(quadro.getByText("1 par conferido como diferente")).toHaveCount(0);
});
