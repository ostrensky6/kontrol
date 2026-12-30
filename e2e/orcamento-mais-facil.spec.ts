import { expect, test } from "@playwright/test";

// 29/12/2026: custo, total e o que falta ficam à vista em todas as etapas; um
// orçamento novo pode começar de outro; o formulário pede primeiro o essencial.

test("resumo acompanha as etapas e diz o que falta para emitir", async ({ page }) => {
  await page.goto("/orcamento/demandas/1?etapa=laboratorio");
  const resumo = page.getByRole("group", { name: "Resumo do orçamento" });
  await expect(resumo).toContainText("Custo R$ 1.240,00");
  await expect(resumo).toContainText(/Total R\$\s[\d.]+,\d{2}/);
  // sem proposta, diz que está pronto; se outro roteiro já emitiu, diz qual proposta vale (30/12)
  await expect(resumo).toContainText(/Pronto para emitir|Proposta \S+ (emitida|enviada ao cliente|aprovada)/);

  // orçamento com os custos do projeto ainda sem revisão
  await page.goto("/orcamento/demandas/2?etapa=demanda");
  await resumo.getByRole("button", { name: "Falta 1 item para emitir" }).click();
  await page.getByRole("link", { name: "Concluir a revisão dos custos do projeto" }).click();
  await expect(page).toHaveURL(/\/demandas\/2\?etapa=projeto$/);
});

test("no celular a aba aberta aparece sem precisar rolar as abas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/orcamento/demandas/1?etapa=final");
  const aba = page.getByRole("navigation", { name: "Etapas do orçamento" }).getByRole("link", { name: /Proposta final/ });
  await expect(aba).toHaveAttribute("aria-current", "step");
  await expect
    .poll(async () => {
      const caixa = (await aba.boundingBox())!;
      return caixa.x >= 0 && caixa.x + caixa.width <= 390;
    })
    .toBe(true);
});

test("novo orçamento pede o essencial e guarda o resto em Mais dados", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova");
  await expect(page.getByLabel("Responsável interno")).toBeHidden();
  await page.getByText(/^Mais dados/).click();
  await expect(page.getByLabel("Responsável interno")).toBeVisible();

  // cliente do cadastro traz nome, CNPJ e contato: os campos saem da tela
  await expect(page.getByLabel("Nome do cliente")).toBeVisible();
  await page.getByLabel(/^Cliente/).selectOption({ label: "Cliente Cadastrado" });
  await expect(page.getByLabel("Nome do cliente")).toHaveCount(0);
});

test("copiar um orçamento leva o serviço e as quantidades, sem o cliente", async ({ page }) => {
  await page.goto("/orcamento/demandas/1");
  await page.getByRole("link", { name: "Copiar orçamento" }).click();
  await expect(page).toHaveURL(/\/nova\?copiar=1$/);
  await expect(page.getByText("Cópia do orçamento nº 1.")).toBeVisible();
  await expect(page.getByText("Os custos do projeto não vêm na cópia.")).toBeVisible();

  await expect(page.getByRole("radio", { name: "Projeto com análises" })).toBeChecked();
  await expect(page.getByLabel(/^Título/)).toHaveValue("Demanda Demo — Projeto + Análises (cópia)");
  await expect(page.getByLabel("Nome do cliente")).toHaveValue("");
  await expect(page.getByLabel("Quantidade de amostras para Illumina_16S_AC")).toHaveValue("12");
  await expect(page.getByLabel("Quantidade de amostras para qPCR_F")).toHaveValue("5");

  await page.getByLabel(/^Título/).fill("Cópia do roteiro mais fácil");
  await page.getByLabel("Nome do cliente").fill("Outro cliente");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cópia do roteiro mais fácil");
  await expect(page.getByText(/^Outro cliente ·/)).toBeVisible();

  // o mesmo conjunto de análises já saiu duas vezes: vira modelo pronto no novo orçamento
  await page.goto("/orcamento/demandas/nova");
  await page.getByRole("navigation", { name: "Serviços mais pedidos" }).getByRole("link", { name: /16S/ }).first().click();
  await expect(page).toHaveURL(/\/nova\?copiar=\d+$/);
  await expect(page.getByLabel("Quantidade de amostras para Illumina_16S_AC")).toHaveValue("12");
  await expect(page.getByLabel("Nome do cliente")).toHaveValue("");
});

test("endereço de cópia inexistente avisa e abre em branco", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova?copiar=999999");
  await expect(page.getByText("O orçamento nº 999999 não foi encontrado.")).toBeVisible();
  await expect(page.getByLabel(/^Título/)).toHaveValue("");
});
