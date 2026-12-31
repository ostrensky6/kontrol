import { expect, test, type Page } from "@playwright/test";

/**
 * Antonio, 30/12/2026: escolher quem assina, mandar a proposta por e-mail pelo
 * Kontrol e apagar um orçamento pela lista. Proposta que já foi ao cliente só sai
 * por quem está autorizado. As regras do banco estão no teste SQL da 0204.
 *
 * Cada roteiro usa uma cópia do orçamento 1, para os outros roteiros seguirem com o original.
 */
async function copiarOrcamento(page: Page, titulo: string) {
  await page.goto("/orcamento/demandas/nova?copiar=1");
  await page.getByLabel(/^Título/).fill(titulo);
  await page.getByLabel("Nome do cliente").fill("Cliente do roteiro");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+/);
  return Number(/\/demandas\/(\d+)/.exec(page.url())![1]);
}

const linhaDaLista = async (page: Page, titulo: string) => {
  await page.goto("/orcamento/demandas");
  await page.getByPlaceholder("Buscar orçamento, cliente ou projeto…").fill(titulo);
  return page.getByRole("row", { name: new RegExp(titulo) });
};

test("quem assina: a lista ganha uma pessoa, e a escolha sai na assinatura da proposta", async ({ page }) => {
  await page.goto("/orcamento/documento-proposta");
  await expect(page.getByRole("form", { name: "Quem assina: Assinante E2E", exact: true })).toBeVisible();
  await page.getByText("Incluir pessoa").click();
  const nova = page.getByRole("form", { name: "Quem assina: nova pessoa" });
  const nome = `Pessoa ${Date.now()}`;
  await nova.getByLabel("Nome completo").fill(nome);
  await nova.getByLabel("Cargo").fill("Diretora técnica");
  await nova.getByRole("button", { name: "Incluir" }).click();
  await expect(page.getByRole("form", { name: `Quem assina: ${nome}` })).toBeVisible();

  await page.goto("/orcamento/demandas/1?etapa=final&aba=documento");
  const folha = page.getByRole("article", { name: /Proposta comercial/ });
  const falta = page.getByText(/Falta escolher quem assina/).first();
  await expect(falta).toBeVisible();
  const escolha = page.getByLabel("Quem assina pela empresa:");
  // quem saiu da lista não aparece para escolher
  await expect(escolha.getByRole("option", { name: /fora da lista/ })).toHaveCount(0);
  await escolha.selectOption({ label: `${nome}, Diretora técnica` });
  await expect(falta).toHaveCount(0);
  await expect(folha.getByText("Diretora técnica").last()).toBeVisible();
  await page.reload();
  await expect(escolha).toHaveValue(nome);

  // deixa o orçamento de teste como estava
  await escolha.selectOption("");
  await expect(falta).toBeVisible();
});

test("a conta que envia as propostas é conferida sem mandar e-mail", async ({ page }) => {
  await page.goto("/orcamento/documento-proposta");
  const conta = page.getByRole("region", { name: "E-mail que envia as propostas" });
  await expect(conta).toContainText("propostas@example.invalid");
  await conta.getByRole("button", { name: "Conferir" }).click();
  await expect(conta).toContainText("Tudo certo: o Kontrol entrou na conta propostas@example.invalid. Nenhum e-mail foi enviado.");
});

test("apagar pela lixeira pede confirmação e tira o orçamento da lista", async ({ page }) => {
  const titulo = `Para apagar ${Date.now()}`;
  await copiarOrcamento(page, titulo);
  const linha = await linhaDaLista(page, titulo);
  await linha.getByRole("button", { name: "Apagar orçamento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Apagar este orçamento?" });
  await expect(dialogo).toContainText(titulo);
  await expect(dialogo.getByRole("checkbox")).toHaveCount(0);
  await dialogo.getByRole("button", { name: "Voltar" }).click();
  await expect(linha).toBeVisible();

  await linha.getByRole("button", { name: "Apagar orçamento" }).click();
  await dialogo.getByLabel("Motivo (opcional)").fill("Orçamento de teste");
  await dialogo.getByRole("button", { name: "Apagar orçamento" }).click();
  await expect(page.getByText(`Orçamento “${titulo}” apagado. Uma cópia ficou guardada.`)).toBeVisible();
  await expect(linha).toHaveCount(0);
});

test("proposta enviada por e-mail: muda a situação e só sai da lista por quem pode", async ({ page, context, baseURL }) => {
  test.setTimeout(60_000);
  await page.goto("/orcamento/demandas/1?etapa=final");
  await page.getByRole("button", { name: "Emitir versão final" }).click();
  await page.getByRole("dialog", { name: "Emitir versão final?" }).getByRole("button", { name: "Emitir", exact: true }).click();
  await page.getByRole("link", { name: /Abrir versão emitida/ }).click();
  await expect(page).toHaveURL(/\/orcamento\/final\/\d+$/);

  await page.getByRole("button", { name: "Enviar por e-mail" }).click();
  const dialogo = page.getByRole("dialog", { name: /^Enviar a proposta \d+\/\d{4}/ });
  await expect(dialogo).toContainText("Sai de propostas@example.invalid.");
  await expect(dialogo).toContainText("Falta escolher quem assina");
  await expect(dialogo.getByLabel("Mensagem")).toHaveValue(/\[link da proposta\]/);
  await dialogo.getByLabel("E-mail do cliente").fill("cliente@example.invalid");
  await dialogo.getByRole("button", { name: "Enviar ao cliente" }).click();
  await expect(page.getByText(/^Proposta \d+\/\d{4}(-v\d+)? enviada a cliente@example\.invalid\.$/)).toBeVisible();
  await expect(dialogo).toBeHidden();
  await expect(page.getByText("Enviada", { exact: true }).first()).toBeVisible();

  // o administrador pode, mas precisa dizer que sabe
  const titulo = "Demanda Demo — Projeto \\+ Análises";
  await page.goto("/orcamento/demandas");
  const linha = page.getByRole("row", { name: new RegExp(`${titulo}(?! \\(cópia)`) }).first();
  await linha.getByRole("button", { name: "Apagar orçamento", exact: true }).click();
  const confirmar = page.getByRole("dialog", { name: "Apagar este orçamento?" });
  await expect(confirmar.getByLabel(/já foi ao cliente/)).toBeVisible();
  await confirmar.getByRole("button", { name: "Voltar" }).click();

  // outra função: a lixeira explica quem pode
  await context.addCookies([{ name: "kontrol_e2e_papel", value: "supervisor", url: baseURL! }]);
  await page.goto("/orcamento/demandas");
  await linha.getByRole("button", { name: /^Apagar orçamento/ }).click();
  const recusa = page.getByRole("dialog", { name: "Este orçamento não pode ser apagado por você" });
  await expect(recusa).toContainText("Só Pessoa autorizada E2E pode apagar.");
  await expect(recusa.getByRole("button", { name: "Apagar orçamento" })).toHaveCount(0);
});

test("equipamento: manutenção em branco salva e o custo do parceiro fica gravado", async ({ page }) => {
  const nome = `Sequenciador parceiro ${Date.now()}`;
  await page.goto("/cadastros/equipamentos");
  await page.getByRole("button", { name: /^Novo equipamento/ }).first().click();
  const ficha = page.getByRole("dialog");
  await ficha.getByLabel(/^Nome/).fill(nome);
  await ficha.getByLabel(/^Quantidade/).fill("1");
  await ficha.getByLabel(/^Custo unitário/).fill("0");
  await ficha.getByLabel(/^Manutenção anual \(fração\)/).fill("");
  await ficha.getByLabel(/^Custo do parceiro por amostra/).fill("35");
  await ficha.getByLabel(/^Valor do parceiro é estimativa/).check();
  await ficha.getByLabel(/^De onde veio o valor/).fill("Proposta de 10/12");
  await ficha.getByRole("button", { name: /^(Criar|Salvar|Cadastrar)/ }).click();
  await expect(ficha).toBeHidden();

  await page.goto("/cadastros/equipamentos");
  await page.getByRole("row", { name: new RegExp(nome) }).getByRole("button", { name: "Abrir ações do registro" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await expect(ficha.getByLabel(/^Custo do parceiro por amostra/)).toHaveValue(/^35/);
  await expect(ficha.getByLabel(/^Valor do parceiro é estimativa/)).toBeChecked();
  await expect(ficha.getByLabel(/^De onde veio o valor/)).toHaveValue("Proposta de 10/12");
});
