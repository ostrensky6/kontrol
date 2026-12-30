import { expect, test } from "@playwright/test";

// Rodada 3 de melhoria (29/12/2026): no celular as tabelas largas viram cartões e
// nada fica escondido à direita. Cada teste prova uma melhoria para ela não voltar.

const TELAS = [
  "/cadastros/insumos",
  "/cadastros/fornecedores",
  "/cadastros/qualidade",
  "/estoque/equipamentos/previsao",
  "/estoque/insumos/900",
  "/estoque/lotes/1",
  "/compras/apagar-historico",
  "/compras/9401",
  "/pedido/502",
  "/projetos/1",
  "/orcamento/1",
  "/orcamento/demandas/1?etapa=laboratorio",
  "/orcamento/modelos",
  "/analises",
];

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("as tabelas cabem na tela, sem rolar para o lado", async ({ page }) => {
    test.setTimeout(120_000);
    for (const tela of TELAS) {
      await page.goto(tela);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      const sobras = await page.locator("main table").evaluateAll((tabelas) =>
        tabelas
          // a tabela dos gráficos é só para leitor de tela
          .filter((tabela) => (tabela as HTMLElement).offsetParent && !tabela.closest("details:not([open]), .sr-only"))
          .map((tabela) => {
            const caixa = tabela.parentElement!;
            return caixa.scrollWidth - caixa.clientWidth;
          }),
      );
      for (const sobra of sobras) expect(sobra, tela).toBeLessThanOrEqual(6);
    }
  });

  test("o cadastro em cartões tem rótulo em cada valor e continua ordenável", async ({ page }) => {
    await page.goto("/cadastros/insumos");
    const primeira = page.locator("main table tbody tr").first();
    await expect(primeira.locator("[data-titulo]")).toBeVisible();
    await expect(primeira.locator('[data-label="Custo un."]')).toBeVisible();
    const inverter = page.getByRole("button", { name: /^Ordem crescente/ });
    await expect(async () => {
      await page.getByLabel("Ordenar por", { exact: true }).selectOption({ label: "Item" });
      await expect(inverter).toBeVisible({ timeout: 1000 });
    }).toPass();
    const nomes = () => page.locator("main table tbody tr [data-titulo]").allInnerTexts();
    const crescente = await nomes();
    await inverter.click();
    await expect.poll(nomes).not.toEqual(crescente);
    expect((await nomes())[0].localeCompare(crescente[0], "pt-BR")).toBeGreaterThan(0);
  });
});

test("no computador a tabela dos cadastros continua com cabeçalho e ordem pela coluna", async ({ page }) => {
  await page.goto("/cadastros/insumos");
  await expect(page.getByRole("columnheader", { name: "Ordenar por Item", exact: true })).toBeVisible();
  await expect(page.getByLabel("Ordenar por", { exact: true })).toBeHidden();
});

// A tela dos anexos tinha sumido em 24/06/2026, com a troca de endereço dos custos do projeto.
test("os custos do projeto voltam a ter anexos: anexar, listar e remover", async ({ page }) => {
  await page.goto("/orcamento/demandas/2?etapa=projeto");
  const anexos = page.getByRole("region", { name: "Anexos" });
  await anexos.getByLabel("Arquivo", { exact: true }).setInputFiles({
    name: "cotacao-barco.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 cotação"),
  });
  await anexos.getByRole("button", { name: "Anexar" }).click();
  await expect(page.getByText("Arquivo anexado.")).toBeVisible();
  const link = anexos.getByRole("link", { name: "cotacao-barco.pdf" });
  await expect(link).toHaveAttribute("href", /\/orcamento\/demandas\/2\/anexo\/\d+$/);

  await anexos.getByRole("button", { name: "Remover cotacao-barco.pdf" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remover" }).click();
  await expect(link).toHaveCount(0);
});
