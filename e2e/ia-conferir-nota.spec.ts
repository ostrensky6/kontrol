import { expect, test } from "@playwright/test";
import { ligarIa, mudarFuncaoIa } from "./ajudas/ia";
import { pedidoNaCotacao, registrarTresOrcamentos } from "./ajudas/novo-pedido";

const FUNCAO = "Conferir a nota fiscal com o pedido";

test("Nota fiscal: confere com o orçamento escolhido e com os itens do pedido", async ({ page }) => {
  await ligarIa(page);
  // nota fiscal só vai ao provedor depois que o administrador liga a função
  await expect(page.getByLabel(`${FUNCAO}: ligada`)).not.toBeChecked();
  await mudarFuncaoIa(page, FUNCAO, true);
  await pedidoNaCotacao(page, `Nota fiscal com IA ${Date.now()}`);
  await registrarTresOrcamentos(page);
  const beta = page.getByTestId("orcamentos-pedido").getByRole("listitem").filter({ hasText: "Loja Beta E2E" });
  await beta.getByLabel("Por que escolher Loja Beta E2E").fill("Entrega antes da campanha de campo.");
  await beta.getByRole("button", { name: "Escolher", exact: true }).click();
  await expect(beta.getByRole("button", { name: "Escolher", exact: true })).toHaveCount(0);

  const conferencia = page.getByTestId("conferencia-nota");
  await expect(conferencia).toHaveCount(0);
  await page.getByText("Registrar documento", { exact: true }).first().click();
  const form = page.locator("form").filter({ has: page.locator("#adicionarAnexoPedidoInterno-titulo") });
  await form.getByLabel("Tipo").selectOption("nota_fiscal");
  await form.getByLabel("Título").fill("NF 321");
  await form.locator('input[type="file"]').setInputFiles({ name: "nf-321.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 nota") });
  await form.getByRole("button", { name: "Registrar documento" }).click();

  await conferencia.getByRole("button", { name: "Conferir com o pedido" }).click();
  await expect(conferencia).toContainText("2 pontos para olhar.");
  const pontos = conferencia.getByRole("listitem");
  await expect(pontos).toHaveText([
    /Valor: R\$\s170,00\. O orçamento escolhido é de R\$\s150,00 \(R\$\s20,00 a mais na nota\)\./,
    /a nota traz 1 kit e o pedido é de 2/,
    /Fornecedor: Loja Beta E2E\./,
  ]);

  // fica guardada no pedido e não muda a etapa dele
  await page.goto(page.url());
  await expect(pontos).toHaveCount(3);
  await expect(page.getByText("Cotação com o solicitante", { exact: true }).first()).toBeVisible();
  // o mesmo servidor serve os outros roteiros: volta a ficar desligada, e o que foi lido continua no pedido
  const pedido = page.url();
  if (process.env.FOTO) {
    await conferencia.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.FOTO}/nota-desk.png` });
    await page.setViewportSize({ width: 390, height: 850 });
    await conferencia.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.FOTO}/nota-cel.png` });
  }
  await mudarFuncaoIa(page, FUNCAO, false);
  await page.goto(pedido);
  await expect(pontos).toHaveCount(3);
  await expect(conferencia.getByRole("button", { name: "Ler a nota de novo" })).toHaveCount(0);
});
