import { expect, test } from "@playwright/test";

// O painel de alertas saiu de Cadastros e virou o painel único em Estoque → Situação (D1, L1).
test("situação do estoque: origem dos alertas e filtro na URL", async ({ page }, testInfo) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  page.on("console", (mensagem) => {
    if (mensagem.type() === "error") erros.push(mensagem.text());
  });
  await page.addInitScript(() => localStorage.setItem("theme", "system"));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  // importar e baixar a planilha continuam em Cadastros, ao lado de "Cadastrar insumo"
  await page.goto("/cadastros");
  await expect(page.getByText("Importar XLSX")).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar XLSX" })).toBeVisible();

  await page.goto("/estoque/situacao");
  await expect(page.getByRole("heading", { name: "Situação do estoque", level: 1 })).toBeVisible();

  // Outros testes do mesmo servidor mexem no saldo do mock: aqui só a estrutura é fixa.
  const painel = page.getByRole("region", { name: "Alertas do estoque" });
  const semMinimo = page.getByRole("region", { name: "Sem mínimo definido" });
  await expect(semMinimo.getByRole("link").first()).toHaveAttribute("href", /\/cadastros\/insumos\?focus=\d+/);
  // Insumo sem linha de saldo é "não conferido", nunca zero.
  const semDado = page.getByRole("region", { name: "Saldo não conferido" });
  await expect(semDado).toContainText("Sem dado de saldo nesta leitura");
  // alerta de estoque abre a ficha do insumo (F5); só o que falta preencher abre o cadastro
  await expect(semDado.getByRole("link").first()).toHaveAttribute("href", /\/estoque\/insumos\/\d+$/);
  await expect(page.getByRole("region", { name: "Saldo indisponível", exact: true })).toHaveCount(0);
  await expect(painel.getByText(/Conferência física não comprovada/)).toBeVisible();

  // alerta sem itens aparece como "sem alerta agora"
  await expect(page.getByRole("region", { name: "Sem alerta agora" })).toContainText("Aberto fora da ordem de validade");

  // Os gráficos têm visão própria (etapa 3): a visão por insumo fica com os quadros e a lista para tratar.
  await expect(painel.getByRole("application")).toHaveCount(0);
  const visoes = page.getByRole("navigation", { name: "Como ver a situação do estoque" });
  await visoes.getByRole("link", { name: /Gráficos/ }).click();
  await expect(page).toHaveURL(/ver=graficos/);
  const graficos = page.getByRole("region", { name: "Gráficos do estoque" });
  // As opções existem no HTML inicial; o gráfico montado confirma a hidratação.
  // 15/12/2026: "Categoria de compra" saiu; a categoria do insumo é só a Natureza/Rubrica.
  await expect(graficos.getByRole("application").first()).toBeVisible();
  await page.getByLabel("Natureza/Rubrica").selectOption({ label: "Sem categoria" });
  await expect(page).toHaveURL(/curta=/);
  await page.reload();
  await expect(page.getByLabel("Natureza/Rubrica")).not.toHaveValue("");
  // o filtro de categoria acompanha a troca de visão
  await visoes.getByRole("link", { name: /Por insumo/ }).click();
  await expect(page).not.toHaveURL(/ver=/);
  await expect(page).toHaveURL(/curta=/);
  await expect(page.getByLabel("Natureza/Rubrica")).not.toHaveValue("");
  await page.getByRole("button", { name: "Limpar filtros", exact: true }).click();
  await expect(page).not.toHaveURL(/curta=/);

  for (const [width, theme] of [[1280, "light"], [375, "dark"]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: theme });
    const html = page.locator("html");
    await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`));
    expect(await html.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width);
    const expandir = semDado.getByRole("button", { name: /Ver todos/ });
    await expandir.focus();
    await expect(expandir).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(expandir).toBeFocused();
    expect(await expandir.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    await page.keyboard.press("Enter");
    const recolher = semDado.getByRole("button", { name: "Mostrar menos" });
    await expect(recolher).toHaveAttribute("aria-expanded", "true");
    await semDado.screenshot({ path: testInfo.outputPath(`saldo-${width}-${theme}.png`), animations: "disabled" });
    await page.keyboard.press("Enter");
    await expect(expandir).toHaveAttribute("aria-expanded", "false");
  }
  expect(erros).toEqual([]);
});
