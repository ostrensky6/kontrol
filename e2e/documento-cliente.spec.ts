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

test("nomes, linhas e impostos do documento mudam a tabela, nunca o total", async ({ page }) => {
  await page.goto("/orcamento/demandas/1?etapa=final&aba=documento");
  const folha = page.getByRole("article", { name: /Proposta comercial/ });
  const total = await folha.getByRole("row", { name: /Total \(impostos inclusos\)/ }).textContent();

  await folha.getByRole("button", { name: "Nomes e linhas" }).click();
  const quadro = page.getByRole("dialog", { name: /Nomes e linhas para o cliente/ });
  await quadro.getByLabel(/^qPCR com filtracao · 5 amostras/).fill("Detecção de alvo por qPCR");
  await quadro.getByRole("button", { name: "Dividir 16S alta cobertura em linhas" }).click();
  await quadro.getByLabel("Descrição da linha 1 de 16S alta cobertura").fill("16S, reservatório");
  await quadro.getByLabel("Amostras da linha 1 de 16S alta cobertura").fill("8");
  await quadro.getByLabel("Descrição da linha 2 de 16S alta cobertura").fill("16S, rio");
  await quadro.getByLabel("Amostras da linha 2 de 16S alta cobertura").fill("3");
  // as linhas precisam somar as 12 amostras do orçamento
  await expect(quadro.getByText("11 de 12 amostras")).toBeVisible();
  await expect(quadro.getByRole("button", { name: "Salvar" })).toBeDisabled();
  await quadro.getByLabel("Amostras da linha 2 de 16S alta cobertura").fill("4");
  await quadro.getByRole("button", { name: "Salvar" }).click();
  await expect(quadro).toBeHidden();

  await expect(folha.getByRole("row", { name: /16S, reservatório\s*8 amostras/ })).toBeVisible();
  await expect(folha.getByRole("row", { name: /16S, rio\s*4 amostras/ })).toBeVisible();
  await expect(folha.getByRole("row", { name: /Detecção de alvo por qPCR\s*5 amostras/ })).toBeVisible();

  await folha.getByRole("button", { name: "Em linha separada" }).click();
  await expect(folha.getByRole("row", { name: /Subtotal sem impostos/ })).toBeVisible();
  await expect(folha.getByRole("row", { name: /^Impostos/ })).toBeVisible();
  const valor = /R\$\s[\d.,]+/.exec(total ?? "")![0];
  await expect(folha.getByRole("row", { name: /^Total/ })).toContainText(valor);

  // deixa o orçamento de teste como estava
  await folha.getByRole("button", { name: "Nos valores" }).click();
  await expect(folha.getByRole("row", { name: /Subtotal sem impostos/ })).toHaveCount(0);
  await folha.getByRole("button", { name: "Nomes e linhas" }).click();
  await quadro.getByLabel(/^qPCR com filtracao · 5 amostras/).fill("");
  await quadro.getByRole("button", { name: "Remover a linha 2 de 16S alta cobertura" }).click();
  await quadro.getByRole("button", { name: "Salvar" }).click();
  await expect(folha.getByRole("row", { name: /16S alta cobertura\s*12 amostras/ })).toBeVisible();
});
