import { expect, test, type Page } from "@playwright/test";

// 29/12/2026: a corrida inteira é a regra; marcar "Dividir a corrida" cobra só os
// lugares que o pedido usa. A escolha é por análise e continua marcada depois.

const CODIGO = "Illumina_Sh";
const linhaDoCatalogo = (page: Page) => page.locator("#identificacao-tecnica").getByRole("row").filter({ has: page.getByRole("cell", { name: CODIGO, exact: true }) });
const caixa = (page: Page) => page.getByRole("checkbox", { name: `Dividir a corrida de ${CODIGO} com outros trabalhos` });

/** Reais do subtotal da análise no catálogo. */
async function subtotal(page: Page) {
  const texto = await linhaDoCatalogo(page).locator('[data-label="Subtotal"]').innerText();
  return Number(texto.replace(/[^\d,]/g, "").replace(",", "."));
}

async function salvar(page: Page, dividir: boolean) {
  await linhaDoCatalogo(page).getByRole("spinbutton").fill("3");
  await caixa(page).setChecked(dividir);
  await linhaDoCatalogo(page).getByRole("button", { name: "Salvar" }).click();
  await expect(linhaDoCatalogo(page).getByText(`${CODIGO}: 3 amostra(s) salvas${dividir ? ", dividindo a corrida com outros trabalhos" : ""}.`)).toBeVisible();
}

test("dividir a corrida cobra só os lugares usados, e desmarcar volta à corrida inteira", async ({ page }) => {
  await page.goto("/orcamento/1");
  const analises = page.locator("#analises-quantidades");
  await linhaDoCatalogo(page).getByRole("button", { name: "Incluir" }).click();
  await expect(caixa(page)).not.toBeChecked();

  await salvar(page, false);
  await expect(analises.getByText("1 corrida de 12 · cabem mais 9")).toBeVisible();
  const inteira = await subtotal(page);

  await salvar(page, true);
  await expect(analises.getByText("3 de 12 lugares da corrida · dividida com outros trabalhos")).toBeVisible();
  const dividida = await subtotal(page);
  // o kit é cobrado por corrida: 3 de 12 lugares pagam um quarto
  expect(dividida).toBeGreaterThan(0);
  expect(dividida).toBeLessThan(inteira / 3);

  await page.reload();
  await expect(caixa(page)).toBeChecked();
  expect(await subtotal(page)).toBe(dividida);

  await salvar(page, false);
  expect(await subtotal(page)).toBe(inteira);

  // devolve o orçamento como estava: outros roteiros abrem este mesmo
  await linhaDoCatalogo(page).getByRole("button", { name: "Remover" }).click();
  await expect(caixa(page)).toHaveCount(0);
});
