import { expect, test } from "@playwright/test";

// 0203: "Marcar revisado" nos custos de laboratório agora tem volta, como já tinha nos de projeto.
// O teste termina revisando de novo: o orçamento volta ao estado que os outros roteiros esperam.
test("reabre a revisão dos custos de laboratório e revisa de novo", async ({ page }) => {
  await page.goto("/orcamento/2");
  const revisao = page.locator("#revisao-laboratorio");
  await expect(revisao.getByRole("button", { name: "Marcar revisado" })).toHaveCount(0);
  await expect(page.getByText("Somente leitura: custos revisado.").first()).toBeVisible();

  await revisao.getByRole("button", { name: "Reabrir revisão" }).click();
  const dialogo = page.getByRole("dialog", { name: "Reabrir a revisão dos custos" });
  await dialogo.getByLabel("Motivo (opcional)").fill("Cliente pediu mais amostras");
  await dialogo.getByRole("button", { name: "Reabrir revisão" }).click();
  await expect(dialogo).toBeHidden();

  // voltou para edição
  await expect(page.getByText(/Somente leitura/)).toHaveCount(0);
  await expect(revisao.getByRole("button", { name: "Reabrir revisão" })).toHaveCount(0);

  await revisao.getByLabel("Responsável técnico").fill("Responsavel E2E");
  await revisao.getByRole("button", { name: "Marcar revisado" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Marcar revisado" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/1\?etapa=/);
  await page.goto("/orcamento/2");
  await expect(revisao.getByRole("button", { name: "Reabrir revisão" })).toBeVisible();
});
