import { expect, test } from "@playwright/test";
import { ligarIa, mudarFuncaoIa } from "./ajudas/ia";

const RASCUNHO = "Rascunhar a descrição da proposta";

test("Proposta: rascunho da descrição entra no editor e só vale depois de salvar", async ({ page }) => {
  await ligarIa(page);
  const documento = "/orcamento/demandas/1?etapa=final&aba=documento";

  // nasce desligada: o editor continua como sempre foi
  await mudarFuncaoIa(page, RASCUNHO, false);
  await page.goto(documento);
  await page.getByRole("button", { name: "Editar descrição da proposta" }).click();
  const editor = page.getByRole("textbox", { name: "Descrição da proposta" });
  await expect(editor).toBeVisible();
  await expect(page.getByRole("button", { name: "Rascunhar a descrição" })).toHaveCount(0);

  await mudarFuncaoIa(page, RASCUNHO, true);
  await page.goto(documento);
  await page.getByRole("button", { name: "Editar descrição da proposta" }).click();
  // o editor põe o cursor no fim ao abrir: se isso cair no meio do fill, o texto entra depois do antigo
  await expect(async () => {
    await editor.fill("Texto que a pessoa já tinha escrito.");
    await expect(editor).toHaveText("Texto que a pessoa já tinha escrito.", { timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Rascunhar a descrição" }).click();
  await expect(page.getByTestId("ia-rascunho-proposta")).toContainText("ainda não salvo");
  await expect(editor).toContainText("Extração do DNA.");
  await expect(editor.getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "Voltar ao texto anterior" }).click();
  await expect(editor).toHaveText("Texto que a pessoa já tinha escrito.");

  await page.getByRole("button", { name: "Rascunhar a descrição" }).click();
  await expect(editor).toContainText("Extração do DNA.");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(editor).toBeHidden();
  await page.reload();
  await expect(page.getByRole("article")).toContainText("Extração do DNA.");
  await mudarFuncaoIa(page, RASCUNHO, false);
});

test("Situação do estoque: o que pedir primeiro, com resumo", async ({ page }) => {
  await ligarIa(page);
  await page.goto("/estoque/situacao");
  const quadro = page.getByTestId("pedir-primeiro");
  // outro roteiro pode ter dado entrada neste insumo: "sem estoque" e "agora" ficam com o teste de unidade
  const linha = quadro.getByRole("listitem").filter({ has: page.locator('a[href="/estoque/insumos/1"]') });
  await expect(linha).toContainText(/Pedir 10 uL/);
  await quadro.getByRole("button", { name: "Resumir a lista" }).click();
  await expect(quadro.getByTestId("ia-pedir-primeiro")).toContainText("Comece pelo primeiro item da lista");
});
