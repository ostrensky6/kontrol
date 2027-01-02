import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";

/**
 * Pedido do Antonio (29/12/2026): base patrimonial dos bens com planilha padrão,
 * importação em lote, cadastro individual, filtros e exportação.
 * Os códigos levam a hora do teste: o banco simulado guarda o que já rodou.
 */
const VEZ = Date.now().toString(36).toUpperCase();
const TITULOS = [
  "Código patrimonial *", "Bem (descrição) *", "Proprietário *", "Regime de uso", "Tipo do bem", "Responsável pela guarda", "Origem dos recursos",
  "Data de aquisição", "Nota fiscal de aquisição", "Projeto *", "Local de uso *", "Início do uso *", "Valor de referência (R$)", "Garantia até",
  "Vida útil em meses", "Valor residual (R$)", "Evidência ou protocolo *",
];

async function baixar(page: Page, botao: string) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: botao }).click()]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await download.path());
  return { nome: download.suggestedFilename(), workbook };
}

test.describe.configure({ mode: "serial" });

test("cadastra um bem, cobra os obrigatórios, edita e abre a ficha", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await page.goto("/estoque/equipamentos");
  await page.getByRole("button", { name: "Cadastrar bem" }).click();
  const janela = page.getByRole("dialog", { name: "Cadastrar bem" });
  await janela.getByRole("textbox", { name: /^Código patrimonial/ }).fill(`MAN-${VEZ}`);
  await janela.getByRole("textbox", { name: /^Bem \(descrição\)/ }).fill("Barco de alumínio");
  await janela.getByRole("combobox", { name: /^Proprietário/ }).selectOption("_outra");
  await janela.getByRole("textbox", { name: /^Nome da instituição/ }).fill(`Instituto ${VEZ}`);
  // o navegador segura o envio enquanto faltam os obrigatórios
  await janela.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(janela).toBeVisible();
  await janela.getByRole("combobox", { name: /^Projeto/ }).selectOption({ label: "Projeto E2E" });
  await janela.getByRole("combobox", { name: /^Local de uso/ }).fill("Garagem");
  await janela.getByLabel(/^Início do uso/).fill("2026-03-02");
  await janela.getByRole("textbox", { name: /^Evidência/ }).fill("Termo 12");
  // residual maior que o valor: o servidor recusa e o que foi digitado continua no lugar
  await janela.getByRole("textbox", { name: /^Valor de referência/ }).fill("1.000,00");
  await janela.getByRole("spinbutton", { name: /^Vida útil/ }).fill("60");
  await janela.getByRole("textbox", { name: /^Valor residual/ }).fill("2.000,00");
  await janela.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(janela.getByText(/Confira: .*Valor residual/)).toBeVisible();
  await expect(janela.getByRole("textbox", { name: /^Evidência/ })).toHaveValue("Termo 12");
  await expect(janela.getByRole("combobox", { name: /^Projeto/ })).toHaveValue("Projeto E2E");
  await janela.getByRole("textbox", { name: /^Valor residual/ }).fill("200");
  await janela.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(janela).toBeHidden();

  const linha = page.getByRole("row", { name: new RegExp(`MAN-${VEZ}`) });
  await expect(linha).toContainText("Projeto E2E");
  await expect(linha).toContainText(`Instituto ${VEZ}`);
  await expect(linha).not.toContainText("Incompleto");

  await linha.getByRole("button", { name: `Editar MAN-${VEZ} (Barco de alumínio)` }).click();
  const edicao = page.getByRole("dialog", { name: `Editar MAN-${VEZ} (Barco de alumínio)` });
  await expect(edicao.getByRole("textbox", { name: /^Valor de referência/ })).toHaveValue("1000,00");
  await edicao.getByRole("combobox", { name: /^Responsável pela guarda/ }).fill("Guarda E2E");
  await edicao.getByRole("button", { name: "Salvar" }).click();
  await expect(edicao).toBeHidden();
  await expect(linha).toContainText("Guarda E2E");

  await linha.getByRole("link", { name: "Barco de alumínio", exact: true }).click();
  await expect(page).toHaveURL(/focus=\d+/);
  const ficha = page.getByRole("region", { name: "Barco de alumínio" });
  await expect(ficha).toContainText("Termo 12");
  await expect(ficha).toContainText("60 meses");
  await expect(page.getByRole("region", { name: "Operação básica" })).toContainText("Registrar manutenção ou calibração");
  await ficha.getByRole("link", { name: "Etiqueta" }).click();
  await expect(page.getByRole("heading", { name: "Barco de alumínio" })).toBeVisible();

  await page.goto("/projetos/1");
  await expect(page.getByRole("region", { name: "Equipamentos e bens" })).toContainText(`MAN-${VEZ}`);
  expect(erros).toEqual([]);
});

// 02/01/2027: o endereço de produção não cabia no QR e a ficha de todo bem caía na tela de erro
test("a ficha e a etiqueta abrem com o endereço de produção", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-host": "kontrol-atgc.vercel.app", "x-forwarded-proto": "https" });
  await page.goto("/estoque/equipamentos");
  await page.getByRole("row", { name: new RegExp(`MAN-${VEZ}`) }).getByRole("link", { name: "Barco de alumínio", exact: true }).click();
  const ficha = page.getByRole("region", { name: "Barco de alumínio" });
  await expect(ficha.getByRole("img", { name: /^QR da unidade \d+$/ })).toBeVisible();
  await ficha.getByRole("link", { name: "Etiqueta" }).click();
  await expect(page.getByRole("img", { name: /^QR da unidade \d+$/ })).toBeVisible();
  await page.goto("/etiquetas");
  await expect(page.getByRole("img", { name: /^QR do lote \d+$/ }).first()).toBeVisible();
});

test("modelo preenchido passa pela conferência, entra em lote e volta na exportação filtrada", async ({ page }) => {
  await page.goto("/estoque/equipamentos");
  const { nome, workbook } = await baixar(page, "Baixar modelo");
  expect(nome).toBe("modelo-bens-patrimoniais.xlsx");
  const aba = workbook.getWorksheet("Bens")!;
  expect((aba.getRow(1).values as string[]).slice(1)).toEqual(TITULOS);

  const linha = (codigo: string, bem: string, dono: string, projeto: string | null, local: string, guarda: string) => {
    const valores: ExcelJS.CellValue[] = Array(17).fill(null);
    [valores[0], valores[1], valores[2], valores[5], valores[9], valores[10], valores[11], valores[16]] = [codigo, bem, dono, guarda, projeto, local, "02/03/2026", "Termo 1"];
    return valores;
  };
  [
    linha(`LOTE-A-${VEZ}`, `Notebook ${VEZ}`, "atgc", "Projeto E2E", `Escritório ${VEZ}`, `Pessoa A ${VEZ}`),
    linha(`LOTE-B-${VEZ}`, `Freezer ${VEZ}`, "ufpr", "Projeto com coordenação E2E", `Campo ${VEZ}`, `Pessoa B ${VEZ}`),
    linha(`LOTE-C-${VEZ}`, `Projeto errado ${VEZ}`, "UFPR", "Projeto que não existe", "Campo", "Pessoa B"),
    // o bem do teste anterior já está no Kontrol: aparece como repetido, com o que muda
    linha(`man-${VEZ}`, "Barco de alumínio", `Instituto ${VEZ}`, "Projeto E2E", "Marina", "Guarda E2E"),
    // sem projeto, o bem entra e o projeto é escolhido depois
    linha(`LOTE-D-${VEZ}`, `Sem projeto ${VEZ}`, "UFPR", null, "Depósito", "Pessoa D"),
  ].forEach((valores, indice) => valores.forEach((valor, coluna) => { if (valor != null) aba.getCell(indice + 2, coluna + 1).value = valor; }));

  await page.getByRole("button", { name: "Importar planilha" }).click();
  const janela = page.getByRole("dialog", { name: "Importar bens da planilha" });
  await janela.getByLabel("Planilha de bens").setInputFiles({
    name: "bens.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  });
  await expect(janela.getByText(/5 linhas na planilha: 3 bens novos, 1 já no Kontrol \(1 com mudança\), 1 com erro/)).toBeVisible();
  await expect(janela.getByText(/Linha 4.*Projeto/)).toBeVisible();
  await expect(janela.getByText(/Linha 6: sem projeto, entra com o projeto a definir/)).toBeVisible();
  await expect(janela.getByRole("button", { name: "Importar 3 bens" })).toBeEnabled();
  await janela.getByRole("checkbox", { name: /Atualizar o bem que mudou/ }).check();
  await janela.getByRole("button", { name: "Importar 4 bens" }).click();
  await expect(janela.getByText("3 bens cadastrados; 1 bem atualizado; 1 linha com erro ficou de fora.")).toBeVisible();
  await janela.getByRole("button", { name: "Fechar" }).first().click();
  await expect(page.getByRole("row", { name: new RegExp(`MAN-${VEZ}`, "i") })).toContainText("Marina");
  await expect(page.getByRole("row", { name: new RegExp(`LOTE-C-${VEZ}`) })).toHaveCount(0);
  await expect(page.getByRole("row", { name: new RegExp(`LOTE-D-${VEZ}`) })).toContainText("A definir");

  await expect(page.getByRole("link", { name: "Conexão com o Prumo" })).toHaveAttribute("href", /#financeiro\/patrimonio\/atualizar$/);

  // filtros por proprietário, projeto, local e responsável pela guarda
  const busca = page.getByRole("search", { name: "Filtrar os bens" });
  const a = page.getByRole("row", { name: new RegExp(`LOTE-A-${VEZ}`) });
  const b = page.getByRole("row", { name: new RegExp(`LOTE-B-${VEZ}`) });
  for (const [campo, opcao] of [
    ["Proprietário", "UFPR"],
    ["Projeto", "Projeto com coordenação E2E"],
    ["Local de uso", `Campo ${VEZ}`],
    ["Responsável pela guarda", `Pessoa B ${VEZ}`],
  ]) {
    await page.goto("/estoque/equipamentos");
    await busca.getByRole("combobox", { name: campo, exact: true }).selectOption({ label: opcao });
    await busca.getByRole("button", { name: "Filtrar" }).click();
    await expect(b).toBeVisible();
    await expect(a).toHaveCount(0);
    await expect(busca.getByRole("link", { name: "Limpar" })).toBeVisible();
  }
  await page.goto(`/estoque/equipamentos?proprietario=_outras&q=${VEZ}`);
  await expect(page.getByRole("row", { name: new RegExp(`MAN-${VEZ}`, "i") })).toBeVisible();
  await expect(a).toHaveCount(0);

  // a exportação leva só o que está filtrado
  await page.goto(`/estoque/equipamentos?proprietario=ATGC&q=${VEZ}`);
  const base = await baixar(page, "Exportar Excel");
  expect(base.nome).toMatch(/^bens-patrimoniais-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const exportada = base.workbook.getWorksheet("Bens")!;
  expect(exportada.getCell("A2").value).toBe(`LOTE-A-${VEZ}`);
  expect(exportada.getCell("C2").value).toBe("ATGC");
  expect(exportada.getCell("A3").value).toBeFalsy();
});

test("lista, ficha e janelas sem violação de acessibilidade e sem rolagem lateral no celular", async ({ page }) => {
  const axe = async () => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
  await page.goto(`/estoque/equipamentos?q=${VEZ}`);
  expect(await axe()).toEqual([]);
  await page.getByRole("button", { name: "Cadastrar bem" }).click();
  await expect(page.getByRole("dialog", { name: "Cadastrar bem" })).toBeVisible();
  await page.waitForTimeout(400);
  expect(await axe()).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: `Notebook ${VEZ}`, exact: true }).click();
  await expect(page.getByRole("region", { name: `Notebook ${VEZ}` })).toBeVisible();
  expect(await axe()).toEqual([]);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of [page.url(), "/estoque/equipamentos"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});
