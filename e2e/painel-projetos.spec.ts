import { expect, test } from "@playwright/test";

/**
 * 05/12/2026: a aba Projetos virou painel, só com o que o app já registra
 * (propostas aprovadas, pedidos e cotações, compras, baixas dos planejamentos,
 * datas do cadastro). A tabela de projetos e as ações continuam.
 */
test("visão geral de Projetos mostra números, gráficos com eixos, linha do tempo e a tabela", async ({ page }) => {
  await page.goto("/projetos");
  const painel = page.getByTestId("painel-projetos");
  await expect(painel.getByText("Projetos ativos")).toBeVisible();
  await expect(painel.getByText("Orçado (aprovado)")).toBeVisible();
  await expect(painel.getByText("Comprometido", { exact: true })).toBeVisible();
  await expect(painel.getByText("Consumido do estoque")).toBeVisible();

  const comparativo = page.getByRole("group", { name: "Custo previsto x comprometido x consumido" });
  await expect(comparativo.locator(".recharts-cartesian-axis-line")).toHaveCount(2);
  await expect(comparativo.getByText("Valor (R$)")).toBeVisible();
  const porMes = page.getByRole("group", { name: "Comprometido por mês" });
  await expect(porMes.locator(".recharts-cartesian-axis-line")).toHaveCount(2);

  const linha = page.getByRole("group", { name: "Linha do tempo" });
  await expect(linha.getByRole("link", { name: "Projeto E2E" })).toHaveAttribute("href", "/projetos/1");
  await expect(linha.getByText(/^Hoje/)).toBeVisible();

  // a tabela e o caminho para o cadastro continuam
  const linhaProjeto = page.getByTestId("tabela-projetos").getByRole("row", { name: /^Projeto E2E/ });
  await expect(linhaProjeto.getByRole("meter", { name: "Uso do custo previsto de Projeto E2E" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cadastrar / editar projetos" })).toHaveAttribute("href", "/cadastros/projetos");
});

test("painel do projeto compara previsto, comprometido e consumido e mantém as listas", async ({ page }) => {
  await page.goto("/projetos/1");
  const painel = page.getByTestId("painel-projeto");
  await expect(painel.getByText("Custo previsto")).toBeVisible();
  await expect(painel.getByText("R$ 550,00")).toBeVisible();
  await expect(page.getByRole("group", { name: "Execução do orçamento" }).getByRole("meter", { name: "Uso do custo previsto" })).toBeVisible();
  for (const quadro of ["Execução do orçamento", "Pedidos por etapa", "Insumos que mais custaram", "Comprometido por mês"]) {
    const regiao = page.getByRole("group", { name: quadro });
    await expect(regiao, quadro).toBeVisible();
  }
  await expect(page.getByRole("group", { name: "Pedidos por etapa" }).locator(".recharts-cartesian-axis-line")).toHaveCount(2);
  // as listas de antes continuam embaixo
  for (const secao of ["Orçamentos", "Planejamentos", "Pedidos", "Compras"]) {
    await expect(page.getByRole("region", { name: secao, exact: true }), secao).toBeVisible();
  }
});

test("projeto sem proposta nem datas mostra 'sem dados' em vez de zero inventado", async ({ page }) => {
  await page.goto("/projetos/3");
  const execucao = page.getByRole("group", { name: "Execução do orçamento" });
  await expect(execucao.getByText("sem proposta aprovada", { exact: true })).toBeVisible();
  await expect(execucao.getByText("sem datas no cadastro")).toBeVisible();
});
