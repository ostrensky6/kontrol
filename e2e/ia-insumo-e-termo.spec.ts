import { expect, test } from "@playwright/test";
import { ligarIa } from "./ajudas/ia";

const FOTO = {
  name: "rotulo.png",
  mimeType: "image/png",
  buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
};

test("Novo insumo: a foto preenche o cadastro, os textos do termo são redigidos e a pessoa salva", async ({ page }) => {
  await ligarIa(page);
  await page.goto("/cadastros/insumos?novo=1");
  const painel = page.getByRole("dialog", { name: "Novo insumo" });
  await painel.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(painel.getByTestId("ia-cadastrar-insumo")).toHaveText("Escolha uma foto do rótulo ou descreva o insumo.");

  // sem o nome do insumo não há o que redigir
  await painel.getByRole("button", { name: "Redigir textos" }).click();
  await expect(painel.getByTestId("ia-textos-termo")).toContainText("Preencha primeiro o nome do insumo");

  await painel.getByLabel(/^Marca \/ fabricante/).fill("Marca digitada");
  await painel.getByLabel("Foto do rótulo ou ficha em PDF").setInputFiles(FOTO);
  await painel.getByRole("button", { name: "Ler e preencher" }).click();
  const leitura = painel.getByTestId("ia-cadastrar-insumo");
  await expect(leitura).toContainText("Preenchi item, código, natureza, tipo de embalagem, quantidade na embalagem e unidade.");
  await expect(leitura).toContainText("Mantive o que já estava escrito em: marca.");
  await expect(leitura).toContainText("O rótulo não informa se é livre de DNase e RNase.");
  const nome = `Ponteira com filtro 200 µL estéril ${Date.now()}`;
  await expect(painel.getByLabel(/^Item/)).toHaveValue("Ponteira com filtro 200 µL estéril");
  await expect(painel.getByLabel(/^Natureza\/Rubrica/)).toHaveValue("Plástico");
  await expect(painel.getByLabel(/^Tipo de embalagem/)).toHaveValue("pacote");
  await expect(painel.getByLabel(/^Quantidade na embalagem/)).toHaveValue("960");
  await expect(painel.getByLabel(/^Marca \/ fabricante/)).toHaveValue("Marca digitada");

  await painel.getByLabel("Para que serve no laboratório").fill("PCR de amostras de água");
  await painel.getByRole("button", { name: "Redigir textos" }).click();
  const termo = painel.getByTestId("ia-textos-termo");
  await expect(termo).toContainText("Preenchi descrição, justificativa, especificações e critério de aceitabilidade.");
  await expect(termo).toContainText("Confirmar: se é livre de DNase e RNase");
  await expect(painel.getByLabel(/^Critério de aceitabilidade/)).toHaveValue("1) Embalagem íntegra.\n2) Conferência da quantidade.");

  // nada foi salvo até aqui; quem salva é a pessoa
  await painel.getByLabel(/^Item/).fill(nome);
  await painel.getByLabel(/^Valor da embalagem/).fill("120");
  await painel.getByRole("button", { name: "Salvar" }).click();
  await expect(painel).toBeHidden();
  await page.getByPlaceholder("Buscar…").fill(nome);
  await expect(page.getByRole("cell", { name: nome })).toBeVisible();
});

test("item novo do pedido: a leitura preenche o cadastro e aponta o que já existe", async ({ page }) => {
  await ligarIa(page);
  const titulo = `Item novo com leitura ${Date.now()}`;
  await page.goto("/pedido?novo=1");
  const form = page.getByRole("dialog", { name: "Novo pedido" });
  const campos = form.getByTestId("novo-pedido-item-campos");
  await expect(campos).toBeVisible();
  await form.getByLabel("Título do pedido").fill(titulo);
  await form.getByRole("radiogroup", { name: "Tipo de material ou despesa" }).getByText("Material de consumo geral (campo, coleta)", { exact: true }).click();
  await form.getByRole("radiogroup", { name: "Objetivo" }).getByText("Projeto", { exact: true }).click();
  await campos.getByLabel("Especificação", { exact: true }).fill("ponteira de filtro");
  await campos.getByLabel("Unidade").fill("pacote");
  await form.getByRole("button", { name: "Adicionar item" }).click();
  await form.getByRole("button", { name: "Guardar rascunho" }).click();
  await expect(page).toHaveURL(/\/pedido\/\d+$/);

  await page.getByRole("button", { name: "Cadastrar insumo de ponteira de filtro" }).click();
  const dialogo = page.getByRole("dialog", { name: "Cadastrar item novo" });
  await expect(dialogo.getByLabel("Ou descreva o insumo")).toHaveValue("ponteira de filtro");
  await dialogo.getByRole("button", { name: "Ler e preencher" }).click();
  await expect(dialogo.getByTestId("ia-cadastrar-insumo")).toContainText("Preenchi item, marca, código, quantidade na embalagem e unidade.");
  await expect(dialogo.getByLabel("Item", { exact: true })).toHaveValue("Ponteira com filtro 200 µL estéril");
  await expect(dialogo.getByLabel("Quantidade na embalagem")).toHaveValue("960");
  // os campos que a tela controla também mudaram de verdade
  await expect(dialogo.getByTestId("item-novo-quantidade")).toContainText("1 embalagem de 960 un");
});
