import { expect, test } from "@playwright/test";

// 29/12/2026: o cliente vê os serviços, e não a composição interna de pessoal e diárias.

test("documento sai por serviço, com valor por extenso, e pode ser aberto item a item", async ({ page }) => {
  await page.goto("/orcamento/demandas/1?etapa=final&aba=documento");
  const folha = page.getByRole("article", { name: /Proposta comercial/ });
  const tabela = folha.getByRole("table");
  const total = await tabela.getByRole("row", { name: /Total \(impostos inclusos\)/ }).textContent();

  await expect(folha.getByRole("button", { name: "Por serviço" })).toHaveAttribute("aria-pressed", "true");
  await expect(folha.getByText(/\b(real|reais)\b/).first()).toBeVisible();
  await expect(tabela.getByText("Execução do projeto", { exact: true })).toBeVisible();
  await expect(folha.getByText("Material de coleta")).toHaveCount(0);

  await folha.getByRole("button", { name: "Item a item" }).click();
  await expect(folha.getByRole("button", { name: "Item a item" })).toHaveAttribute("aria-pressed", "true");
  await expect(tabela.getByText("Material de coleta")).toBeVisible();
  await expect(tabela.getByRole("row", { name: /Total \(impostos inclusos\)/ })).toHaveText(total ?? "");

  // no papel sai só a folha, sem o painel de emissão nem o histórico
  await page.emulateMedia({ media: "print" });
  await expect(folha).toBeVisible();
  await expect(page.getByText("Total da proposta")).toBeHidden();
  await expect(page.getByText("Histórico de versões")).toBeHidden();
  await page.emulateMedia({ media: null });

  // devolve a escolha: outros testes emitem esta mesma proposta
  await folha.getByRole("button", { name: "Por serviço" }).click();
  await expect(folha.getByRole("button", { name: "Por serviço" })).toHaveAttribute("aria-pressed", "true");
});
