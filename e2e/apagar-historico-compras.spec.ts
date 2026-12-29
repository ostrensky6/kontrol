import { expect, test, type Page } from "@playwright/test";

import { hojeIso } from "../src/lib/formatters";
import { completarParaOrdemNova } from "./ajudas/novo-pedido";

/**
 * Antonio, 29/12/2026: "um botão, um ícone para a gente apagar o histórico de
 * compras. E aí esse apagar pode ser tudo, pode ser um período". As regras do
 * banco (cópia, processo inteiro, estoque intacto) estão no teste SQL da 0201.
 *
 * Cria o próprio pedido e só apaga ele: os do seed seguem para os outros roteiros.
 */
async function novoPedido(page: Page, titulo: string) {
  await page.goto("/pedido");
  await page.getByRole("button", { name: "Novo pedido" }).click();
  const form = page.getByRole("dialog", { name: "Novo pedido" });
  await form.getByLabel("Título do pedido").fill(titulo);
  await form.getByRole("combobox", { name: "Projeto", exact: true }).selectOption({ label: "Projeto com coordenação E2E · Coordenação E2E" });
  await form.getByRole("radiogroup", { name: "Tipo de material ou despesa" }).getByText("Material de consumo geral (campo, coleta)", { exact: true }).click();
  await form.getByRole("radiogroup", { name: "Objetivo" }).getByText("Projeto", { exact: true }).click();
  await form.getByLabel("Justificativa técnica").fill("Compra de teste para apagar com o histórico.");
  const campos = form.getByTestId("novo-pedido-item-campos");
  await campos.getByLabel("Especificação", { exact: true }).fill("Frasco âmbar 1 L");
  await campos.getByLabel("Qtd").fill("4");
  await campos.getByLabel("Unidade").fill("un");
  await completarParaOrdemNova(form);
  await form.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(page).toHaveURL(/\/pedido\/\d+$/);
}

test("a lixeira abre a tela; o administrador escolhe o período, confere, confirma e baixa a cópia", async ({ page }) => {
  const titulo = `Compra de teste ${Date.now()}`;
  await novoPedido(page, titulo);

  await page.goto("/pedido");
  await expect(page.getByRole("link", { name: "Apagar histórico de compras" })).toBeVisible();
  await page.goto("/compras");
  await page.getByRole("link", { name: "Apagar histórico de compras" }).click();
  await expect(page.getByRole("heading", { name: "Apagar histórico de compras" })).toBeVisible();

  // em andamento fica de fora até marcar a caixa, com todas as letras
  const linha = page.getByRole("row", { name: new RegExp(titulo) });
  await expect(linha).toHaveCount(0);

  // o período sem data não escolhe nada
  await page.getByRole("radio", { name: "Um período" }).check();
  await expect(page.getByText("Escolha a data inicial, a final ou as duas.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apagar…" })).toBeDisabled();
  await page.getByLabel("Abertos de").fill(hojeIso());
  await page.getByLabel("até", { exact: true }).fill(hojeIso());
  await page.getByRole("checkbox", { name: /^Incluir o que está em andamento \(\d+\)$/ }).check();
  await expect(linha).toBeVisible();
  await expect(page.getByRole("row", { name: /Reagente do ciclo seguinte E2E/ })).toHaveCount(0);

  // só o pedido deste roteiro
  await page.getByRole("checkbox", { name: "Marcar todos da lista" }).setChecked(true);
  await page.getByRole("checkbox", { name: "Marcar todos da lista" }).setChecked(false);
  await expect(page.getByText("Nenhum marcado na lista.")).toBeVisible();
  await linha.getByRole("checkbox").check();
  await expect(page.getByText(/^Vai sair 1 pedido de /)).toContainText("Inclui 1 em andamento.");

  await page.getByRole("button", { name: "Apagar…" }).click();
  const dialogo = page.getByRole("dialog", { name: "Apagar 1 pedido?" });
  await expect(dialogo).toContainText("Não dá para desfazer.");
  await expect(dialogo).toContainText("Saldo e custos do estoque não mudam.");
  const confirmar = dialogo.getByRole("button", { name: "Apagar 1 pedido" });
  await expect(confirmar).toBeDisabled();
  await dialogo.getByLabel("Motivo (opcional)").fill("Compras de teste");
  await dialogo.getByLabel("Digite APAGAR para confirmar").fill("apagar");
  await confirmar.click();

  await expect(page.getByText(/^Histórico apagado: 1 pedido\./)).toBeVisible();
  await expect(dialogo).toBeHidden();
  await expect(linha).toHaveCount(0);

  // a limpeza fica registrada, com a cópia em planilha
  const limpezas = page.locator("section", { has: page.getByRole("heading", { name: "Limpezas feitas" }) });
  const feita = limpezas.getByRole("row", { name: /Compras de teste/ }).first();
  await expect(feita).toContainText("1 pedido");
  const baixa = page.waitForEvent("download");
  await feita.getByRole("button", { name: /^Baixar a cópia da limpeza \d+$/ }).click();
  expect((await baixa).suggestedFilename()).toMatch(/^historico-de-compras-\d+\.xlsx$/);

  await page.goto("/pedido?etapa=todos");
  await page.getByRole("searchbox", { name: "Buscar pedido, projeto ou solicitante" }).fill(titulo);
  await expect(page.getByRole("row", { name: new RegExp(titulo) })).toHaveCount(0);
});

test("quem não é administrador não vê a lixeira nem abre a tela ou a cópia", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "kontrol_e2e_papel", value: "administrativo", url: baseURL! }]);
  for (const lista of ["/pedido", "/compras"]) {
    await page.goto(lista);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Apagar histórico de compras" })).toHaveCount(0);
  }
  await page.goto("/compras/apagar-historico");
  await expect(page.getByText("Acesso restrito ao administrador.")).toBeVisible();
  expect((await page.request.get("/compras/apagar-historico/copia/1")).status()).toBe(403);
});
