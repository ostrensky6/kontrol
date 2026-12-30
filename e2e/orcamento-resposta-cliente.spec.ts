import { expect, test } from "@playwright/test";

/**
 * O cliente abre o link da proposta e, sem login, pede ajuste ou recusa. A
 * equipe vê a resposta na proposta e registra a recusa com um clique.
 */
test("cliente pede ajuste e depois recusa pelo link; a equipe vê e registra", async ({ page, browser }) => {
  test.setTimeout(90_000);

  await page.goto("/orcamento/demandas/1?etapa=final");
  // outro roteiro pode já ter emitido uma versão deste orçamento: abre a que nasce aqui
  const abrir = page.getByRole("link", { name: /Abrir versão emitida/ });
  await expect(page.getByRole("button", { name: "Emitir versão final" })).toBeEnabled();
  const anterior = (await abrir.count()) > 0 ? await abrir.innerText() : "";
  await page.getByRole("button", { name: "Emitir versão final" }).click();
  await page.getByRole("dialog", { name: "Emitir versão final?" }).getByRole("button", { name: "Emitir", exact: true }).click();
  await expect(abrir).toBeVisible();
  if (anterior) await expect(abrir).not.toHaveText(anterior);
  await abrir.click();
  await expect(page).toHaveURL(/\/orcamento\/final\/\d+$/);
  const proposta = page.url();
  await expect(page.getByRole("region", { name: "Resposta do cliente" })).toHaveCount(0);

  await page.getByText("Link de aprovação do cliente:").click();
  await page.getByRole("button", { name: "Criar link de aprovação" }).click();
  const endereco = await page.getByLabel("Endereço do link de aprovação").inputValue();

  // outro navegador, sem a sessão da equipe
  const visitante = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const cliente = await visitante.newPage();
  await cliente.goto(new URL(endereco).pathname);
  const resposta = cliente.getByRole("region", { name: "Resposta à proposta" });
  await expect(resposta.getByRole("button", { name: "Aprovar proposta" })).toBeVisible();

  await resposta.getByText("Pedir um ajuste").click();
  const ajuste = resposta.getByRole("form", { name: "Pedir um ajuste" });
  await ajuste.getByLabel("Seu nome").fill("Maria Cliente");
  await ajuste.getByLabel("O que precisa mudar?").fill("Reduzir para 20 amostras");
  await ajuste.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(resposta.getByText(/^Pedido de ajuste enviado em /)).toBeVisible();
  // enviado, o formulário fecha: em branco e aberto, parecia que faltava enviar
  await expect(ajuste).toBeHidden();
  await expect(resposta.getByRole("button", { name: "Aprovar proposta" })).toBeVisible();

  await page.goto(proposta);
  const paraEquipe = page.getByRole("region", { name: "Resposta do cliente" });
  await expect(paraEquipe.getByText(/^Maria Cliente pediu ajuste pelo link em /)).toBeVisible();
  await expect(paraEquipe.getByText("Reduzir para 20 amostras")).toBeVisible();
  await expect(paraEquipe.getByRole("button", { name: "Registrar como recusada" })).toHaveCount(0);

  await resposta.getByText("Não vou seguir com a proposta").click();
  const recusa = resposta.getByRole("form", { name: "Não vou seguir com a proposta" });
  await recusa.getByLabel("Seu nome").fill("Maria Cliente");
  await recusa.getByRole("button", { name: "Enviar resposta" }).click();
  await expect(resposta.getByText(/^Você informou que não vai seguir com a proposta em /)).toBeVisible();

  await page.goto(proposta);
  await expect(paraEquipe.getByText(/^Maria Cliente recusou a proposta pelo link em /)).toBeVisible();
  await expect(paraEquipe.getByText("Respostas anteriores (1)")).toBeVisible();
  await paraEquipe.getByRole("button", { name: "Registrar como recusada" }).click();
  await expect(page.getByRole("main").getByText("Recusada", { exact: true }).first()).toBeVisible();
  await expect(paraEquipe.getByRole("button", { name: "Registrar como recusada" })).toHaveCount(0);

  await cliente.reload();
  await expect(resposta.getByText("A equipe encerrou esta proposta. Se mudar de ideia, fale com o responsável.")).toBeVisible();
  await expect(resposta.getByRole("button", { name: "Aprovar proposta" })).toHaveCount(0);
  await visitante.close();
});
