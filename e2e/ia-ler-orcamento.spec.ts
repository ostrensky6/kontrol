import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";
import { pedidoNaCotacao } from "./ajudas/novo-pedido";

test("Ler orçamento: preenche o formulário, avisa o que conferir e só registra quando a pessoa manda", async ({ page }) => {
  await ligarIa(page);
  await pedidoNaCotacao(page, `Leitura de orçamento ${Date.now()}`);
  const quadro = page.getByTestId("orcamentos-pedido");
  const form = quadro.locator("form").filter({ has: page.getByRole("button", { name: "Registrar orçamento" }) });
  const leitura = form.getByTestId("ia-ler-orcamento");

  await form.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(leitura).toHaveText("Escolha primeiro o documento do orçamento.");

  // o que a pessoa já digitou não é trocado
  await form.getByLabel("Condições (frete, pagamento, garantia)").fill("Combinado por telefone");
  await form.getByLabel("Documento do orçamento (PDF do fornecedor)").setInputFiles({
    name: "orcamento.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 orçamento"),
  });
  await form.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(leitura).toContainText("Preenchi fornecedor, valor total, prazo de entrega e validade.");
  await expect(leitura).toContainText("Mantive o que já estava escrito em: condições.");
  await expect(leitura).toContainText(/Frete à parte: R\$\s45,00/);
  await expect(leitura).toContainText(/Quantidade diferente em .+, orçamento 1 cx\./);
  await expect(form.getByLabel("Ou nome do fornecedor")).toHaveValue("Loja Delta E2E Ltda");
  await expect(form.getByLabel("Valor total (R$)")).toHaveValue("1234.56");
  await expect(form.getByLabel("Prazo de entrega (dias)")).toHaveValue("14");
  await expect(form.getByLabel("Válido até")).toHaveValue("2099-12-31");
  await expect(form.getByLabel("Condições (frete, pagamento, garantia)")).toHaveValue("Combinado por telefone");
  await expect(quadro.getByRole("listitem").filter({ hasText: "Loja Delta E2E Ltda" })).toHaveCount(0);

  // outro documento, sem dados: nada do primeiro pode sobrar no formulário
  const documento = form.getByLabel("Documento do orçamento (PDF do fornecedor)");
  await documento.setInputFiles({ name: "ilegivel.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 vazio") });
  await form.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(leitura).toContainText("Não achei os dados. Preencha à mão.");
  await expect(form.getByLabel("Ou nome do fornecedor")).toHaveValue("");
  await expect(form.getByLabel("Valor total (R$)")).toHaveValue("");
  await documento.setInputFiles({ name: "orcamento.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 orçamento") });
  await form.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(form.getByLabel("Valor total (R$)")).toHaveValue("1234.56");

  // a pessoa corrige e registra; o aviso da leitura sai com o formulário limpo
  await form.getByLabel("Valor total (R$)").fill("1279.56");
  await form.getByRole("button", { name: "Registrar orçamento" }).click();
  const registrado = quadro.getByRole("listitem").filter({ hasText: "Loja Delta E2E Ltda" });
  await expect(registrado).toContainText(/1\.279,56/);
  await expect(registrado).toContainText("documento: Orçamento: Loja Delta E2E Ltda");
  await expect(leitura).toBeHidden();
  await expect(form.getByLabel("Valor total (R$)")).toHaveValue("");
});
