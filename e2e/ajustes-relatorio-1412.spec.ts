import { expect, test, type Page } from "@playwright/test";
import { completarParaOrdemNova } from "./ajudas/novo-pedido";

/**
 * Relatório de ajustes da Rafaela (14/12/2026), fechado com o Antonio em
 * 15/12/2026: categoria curta em lista fixa e sem "Categoria de compra", um
 * campo só de fornecedor, tipo de embalagem no lugar do "frasco", número do
 * patrimônio no equipamento, projeto da verba escolhido pelo financeiro, data
 * da solicitação na lista de pedidos e busca nas etiquetas.
 *
 * As regras do banco estão nos testes SQL da 0192, 0193 e 0194.
 */
const CATEGORIAS = ["Consumíveis", "Reagente molecular", "Reagente de uso geral", "Plástico", "EPI", "Produto de limpeza", "Exclusivos"];

test("cadastro de insumo: categoria curta em lista fixa, sem Categoria de compra, um campo só de fornecedor e tipo de embalagem", async ({ page }) => {
  await page.goto("/cadastros/insumos");
  await page.getByRole("button", { name: "Novo insumo" }).click();
  const formulario = page.getByRole("dialog");

  // a categoria curta é escolhida, não escrita
  const categoria = formulario.getByRole("combobox", { name: /^Natureza\/Rubrica/ });
  await expect(categoria.getByRole("option").filter({ hasNotText: /^(Selecione|—|)$/ })).toHaveText(CATEGORIAS);
  await expect(formulario.getByRole("textbox", { name: /^Natureza\/Rubrica/ })).toHaveCount(0);

  // "Categoria de compra" saiu: só existe um lugar para a categoria
  await expect(formulario.getByLabel(/Categoria de compra/)).toHaveCount(0);
  await expect(formulario.getByText("Categoria de compra")).toHaveCount(0);

  // um campo só de fornecedor: a lista e, na mesma caixa, a linha de quem não é cadastrado
  await expect(formulario.getByRole("combobox", { name: /^Fornecedor/ })).toHaveCount(1);
  await expect(formulario.getByRole("textbox", { name: "Fornecedor fora da lista (empresa e contato)" })).toBeVisible();
  await expect(formulario.getByText("Fornecedor principal")).toHaveCount(0);
  await expect(formulario.getByText(/Sugestão de fornecedores/)).toHaveCount(0);

  // tipo de embalagem: pacote, caixa, kit, frasco…
  const embalagem = formulario.getByRole("combobox", { name: /^Tipo de embalagem/ });
  await expect(embalagem.getByRole("option", { name: "Pacote" })).toHaveCount(1);
  await expect(embalagem.getByRole("option", { name: "Kit" })).toHaveCount(1);
  await expect(embalagem.getByRole("option", { name: "Frasco" })).toHaveCount(1);
});

test("lista de pedidos mostra a data da solicitação", async ({ page }) => {
  await page.goto("/pedido");
  const tabela = page.getByRole("table").first();
  await expect(tabela.getByRole("columnheader", { name: /Solicitado em/ })).toBeVisible();
  await expect(tabela.getByRole("columnheader", { name: /Precisa até/ })).toBeVisible();
});

test("etiquetas: a busca acha pelo lote ou pelo insumo e avisa quando não há nada", async ({ page }) => {
  await page.goto("/etiquetas");
  const busca = page.getByRole("searchbox", { name: "Buscar etiqueta" });
  await expect(busca).toBeVisible();

  await busca.fill("EMB-E2E-A");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/\/etiquetas\?q=EMB-E2E-A$/);
  await expect(page.getByText("EMB-E2E-A").first()).toBeVisible();
  await expect(page.getByText("EMB-E2E-B")).toHaveCount(0);

  await page.getByRole("link", { name: "Limpar busca" }).click();
  await expect(page).toHaveURL(/\/etiquetas$/);
  await expect(page.getByText("EMB-E2E-B").first()).toBeVisible();

  await busca.fill("nada com este nome");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByText('Nenhuma etiqueta encontrada para "nada com este nome".')).toBeVisible();
});

test("equipamento: um número do patrimônio por unidade, no mesmo cadastro", async ({ page }) => {
  await page.goto("/estoque/equipamentos/tipos");
  await page.getByRole("row", { name: /Equipamento mock/ }).getByRole("button", { name: "Abrir ações do registro" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const gaveta = page.getByRole("dialog", { name: /Editar equipamento/ });
  const campo = gaveta.getByTestId("patrimonios-campo");
  await expect(campo).toContainText("Número do patrimônio");

  // quantidade 1: um campo; com 3, três campos; com 2, dois
  const quantidade = gaveta.getByRole("spinbutton", { name: /^Quantidade/ });
  await expect(campo.getByRole("textbox")).toHaveCount(1);
  await quantidade.fill("2");
  await expect(campo.getByRole("textbox")).toHaveCount(2);
  await quantidade.fill("3");
  await expect(campo.getByRole("textbox")).toHaveCount(3);

  // o mesmo número em duas unidades é recusado, sem perder o que foi digitado
  await campo.getByRole("textbox").nth(0).fill("PAT-0001");
  await campo.getByRole("textbox").nth(1).fill("pat-0001");
  await gaveta.getByRole("button", { name: /^Salvar/ }).click();
  await expect(gaveta.getByText(/aparece em mais de uma unidade/)).toBeVisible();

  // mais números do que a quantidade também: o campo digitado não some ao baixar a quantidade
  await campo.getByRole("textbox").nth(1).fill("PAT-0002");
  await campo.getByRole("textbox").nth(2).fill("PAT-0003");
  await quantidade.fill("2");
  await expect(campo.getByRole("textbox")).toHaveCount(3);
  await gaveta.getByRole("button", { name: /^Salvar/ }).click();
  await expect(gaveta.getByText("São 3 unidades com número para uma quantidade de 2. Aumente a quantidade ou tire um número.")).toBeVisible();

  await campo.getByRole("textbox").nth(2).fill("");
  await expect(campo.getByRole("textbox")).toHaveCount(2);
  await gaveta.getByRole("button", { name: /^Salvar/ }).click();
  await expect(gaveta).toBeHidden();

  // a lista mostra os números; as unidades aparecem em Equipamentos → Unidades
  await expect(page.getByRole("columnheader", { name: "Patrimônio" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Equipamento mock/ })).toContainText("PAT-0001, PAT-0002");
  await page.goto("/estoque/equipamentos");
  await expect(page.getByText("PAT-0001").first()).toBeVisible();
  await expect(page.getByText("PAT-0002").first()).toBeVisible();

  // ao editar de novo, os números voltam nos campos
  await page.goto("/estoque/equipamentos/tipos");
  await page.getByRole("row", { name: /Equipamento mock/ }).getByRole("button", { name: "Abrir ações do registro" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await expect(campo.getByRole("textbox").nth(0)).toHaveValue("PAT-0001");
  await expect(campo.getByRole("textbox").nth(1)).toHaveValue("PAT-0002");
  await quantidade.fill("1");
  // a unidade já cadastrada continua na tela, mesmo acima da quantidade, com o aviso
  await expect(campo.getByRole("textbox")).toHaveCount(2);
  await expect(campo.getByText(/Há 2 unidades cadastradas e a quantidade é 1/)).toBeVisible();

  // apagar o número deixa a unidade sem patrimônio (o cadastro volta à quantidade do início)
  await campo.getByRole("textbox").nth(1).fill("");
  await gaveta.getByRole("button", { name: /^Salvar/ }).click();
  await expect(gaveta).toBeHidden();
  await expect(page.getByRole("row", { name: /Equipamento mock/ })).toContainText("PAT-0001");
  await expect(page.getByRole("row", { name: /Equipamento mock/ })).not.toContainText("PAT-0002");
});

async function novoPedidoEnviado(page: Page, titulo: string) {
  await page.goto("/pedido");
  await page.getByRole("button", { name: "Novo pedido" }).click();
  const form = page.getByRole("dialog", { name: "Novo pedido" });
  const campos = form.getByTestId("novo-pedido-item-campos");
  await expect(campos).toBeVisible();
  await form.getByLabel("Título do pedido").fill(titulo);
  await form.getByRole("combobox", { name: "Projeto", exact: true }).selectOption({ label: "Projeto com coordenação E2E · Coordenação E2E" });
  await form.getByRole("radiogroup", { name: "Tipo de material ou despesa" }).getByText("Material de consumo de laboratório", { exact: true }).click();
  await form.getByRole("radiogroup", { name: "Objetivo" }).getByText("Projeto", { exact: true }).click();
  await form.getByLabel("Justificativa técnica").fill("Extração de DNA das amostras da campanha de dezembro.");
  await campos.getByLabel("Insumo existente").fill("KX-900");
  await expect(campos.getByTestId("codigo-fabricante-escolhido")).toBeVisible();
  await campos.getByLabel("Qtd").fill("2");
  await form.getByRole("button", { name: "Adicionar item" }).click();
  await completarParaOrdemNova(form);
  await form.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(page).toHaveURL(/\/pedido\/\d+$/);
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
}

const status = (page: Page, rotulo: string) => page.getByText(rotulo, { exact: true }).first();

test("projeto da verba: o financeiro escolhe outro projeto e o pedido passa a ser dele", async ({ page }) => {
  const titulo = `Kit para o projeto da verba ${Date.now()}`;
  await novoPedidoEnviado(page, titulo);
  await page.getByRole("button", { name: "Aprovar pelo laboratório ou campo" }).click();
  await expect(status(page, "Aguardando financeiro")).toBeVisible();

  // o campo vem com o projeto do pedido; projeto encerrado não aparece
  const verba = page.getByRole("combobox", { name: /^Projeto da verba/ });
  await expect(verba.locator("option:checked")).toHaveText("Projeto com coordenação E2E");
  await expect(page.getByText("A aprovação seguinte vai para o coordenador deste projeto.")).toBeVisible();

  await page.getByRole("combobox", { name: "Fonte de pagamento" }).selectOption("Ineo");
  await verba.selectOption({ label: "Projeto E2E" });
  await page.getByRole("button", { name: "Aprovar com esta fonte" }).click();

  // a aprovação seguinte é a do projeto escolhido; o pedido mostra os dois projetos
  await expect(status(page, "Aguardando coordenador do projeto")).toBeVisible();
  await expect(page.getByTestId("projeto-solicitado")).toContainText("Aberto para");
  await expect(page.getByTestId("projeto-solicitado")).toContainText("Projeto com coordenação E2E");
  await expect(page.getByText("Projeto da verba: Projeto E2E (o pedido foi aberto para Projeto com coordenação E2E).").first()).toBeVisible();
});

test("projeto da verba: sem trocar, o pedido continua no projeto de quem pediu", async ({ page }) => {
  const titulo = `Kit sem troca de projeto ${Date.now()}`;
  await novoPedidoEnviado(page, titulo);
  await page.getByRole("button", { name: "Aprovar pelo laboratório ou campo" }).click();
  await page.getByRole("combobox", { name: "Fonte de pagamento" }).selectOption("Funpar");
  await page.getByRole("button", { name: "Aprovar com esta fonte" }).click();

  await expect(status(page, "Aguardando coordenador do projeto")).toBeVisible();
  await expect(page.getByTestId("projeto-solicitado")).toHaveCount(0);
  await expect(page.getByText("Projeto da verba: Projeto com coordenação E2E.").first()).toBeVisible();
});

test("projeto da verba no quadro de aprovações: o financeiro escolhe o projeto na linha do pedido", async ({ page }) => {
  const titulo = `Kit para a verba no quadro ${Date.now()}`;
  await novoPedidoEnviado(page, titulo);
  await page.getByRole("button", { name: "Aprovar pelo laboratório ou campo" }).click();
  await expect(status(page, "Aguardando financeiro")).toBeVisible();

  await page.goto("/pedido?ver=aprovacoes");
  await page.getByRole("searchbox", { name: "Buscar pedido, item, projeto ou solicitante" }).fill(titulo);
  const linha = page.getByRole("table").getByRole("row", { name: new RegExp(titulo) });
  const verba = linha.getByRole("combobox", { name: /^Projeto da verba do pedido/ });
  await expect(verba.locator("option:checked")).toHaveText("Verba: Projeto com coordenação E2E");
  await linha.getByRole("combobox", { name: /^Fonte de pagamento do pedido/ }).selectOption("Ineo");
  await verba.selectOption({ label: "Verba: Projeto E2E" });
  await linha.getByRole("button", { name: /^Aprovar o pedido Nº \d+ \(Coordenação financeira\)/ }).click();

  // a linha passa a esperar o coordenador do projeto escolhido e mostra o projeto novo
  await expect(linha.getByRole("button", { name: /Coordenação do projeto do pedido Nº \d+: Aguardando/ })).toBeVisible();
  await expect(linha).toContainText("Projeto E2E");
  await expect(linha.getByRole("combobox", { name: /^Projeto da verba do pedido/ })).toHaveCount(0);
});
