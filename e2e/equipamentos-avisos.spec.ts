import { expect, test } from "@playwright/test";

test("equipamentos: seção de avisos e cadastro de unidade pela tela", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await page.goto("/estoque/equipamentos");
  const avisos = page.getByRole("region", { name: "Avisos de manutenção e calibração" });
  await expect(avisos).toBeVisible();
  await expect(avisos.getByText(/Nenhum aviso|Vence|Venceu|Nenhuma realizada/).first()).toBeVisible();
  // 0200: o cadastro da unidade virou o cadastro do bem, numa janela
  await page.getByRole("button", { name: "Cadastrar bem" }).click();
  const janela = page.getByRole("dialog", { name: "Cadastrar bem" });
  await expect(janela.getByRole("combobox", { name: /^Equipamento do catálogo/ })).toBeVisible();
  await expect(janela.getByRole("button", { name: "Cadastrar", exact: true })).toBeVisible();
  expect(erros).toEqual([]);
});
