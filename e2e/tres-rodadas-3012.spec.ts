import { expect, test, type Page } from "@playwright/test";

// Três rodadas de auditoria e ajustes de 30/12/2026, rodada 1: o que a auditoria
// achou no módulo Orçamentos, cada item com o comportamento certo conferido na tela.

const resumoDe = (page: Page) => page.getByRole("group", { name: "Resumo do orçamento" });
const abaProposta = (page: Page) =>
  page.getByRole("navigation", { name: "Etapas do orçamento" }).getByRole("link", { name: /Proposta final/ });

/** Emite uma versão do orçamento 1 e devolve o número dela. Outro roteiro pode já ter emitido antes. */
async function emitirVersao(page: Page) {
  await page.goto("/orcamento/demandas/1?etapa=final");
  const abrir = page.getByRole("link", { name: /^Abrir versão / });
  await expect(page.getByRole("button", { name: "Emitir versão final" })).toBeEnabled();
  const anterior = (await abrir.count()) > 0 ? await abrir.innerText() : "";
  await page.getByRole("button", { name: "Emitir versão final" }).click();
  await page.getByRole("dialog", { name: "Emitir versão final?" }).getByRole("button", { name: "Emitir", exact: true }).click();
  await expect(abrir).toHaveText(/^Abrir versão emitida \(/);
  if (anterior) await expect(abrir).not.toHaveText(anterior);
  const numero = /\((.+)\)$/.exec(await abrir.innerText())?.[1] ?? "";
  expect(numero).not.toBe("");
  return { numero, abrir };
}

/** Na proposta aberta, registra o retorno do cliente pelo controle da própria página. */
async function registrarRetorno(page: Page, numero: string, situacao: string) {
  await page.getByText("Registrar retorno do cliente").click();
  await page.getByLabel(`Nova situação da proposta ${numero}`).selectOption({ label: situacao });
  await page.getByRole("button", { name: "Registrar situação" }).click();
}

test("sem empresa emissora o orçamento não fica pronto para emitir, e a tela leva até o campo", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova?copiar=1");
  // o campo traz a marca do que é cobrado na emissão
  await expect(page.locator('label[for="demanda-instituicao"]')).toContainText("*");
  await page.getByLabel(/^Título/).fill("Rodada 1 sem empresa emissora");
  await page.getByLabel("Nome do cliente").fill("Cliente da rodada 1");
  await page.locator("#demanda-instituicao").selectOption("");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+$/);

  await resumoDe(page).getByRole("button", { name: /para emitir$/ }).click();
  await page.getByRole("link", { name: "Escolher a empresa emissora" }).click();
  await expect(page).toHaveURL(/etapa=demanda$/);

  await expect(page.locator('label[for="orcamento-instituicao"]')).toContainText("*");
  await page.locator("#orcamento-instituicao").selectOption({ label: "ATGC Genética Ambiental" });
  await page.getByRole("button", { name: "Salvar orçamento" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Último salvamento" })).toBeVisible();

  // a cópia ainda tem o que fazer nos custos, mas a empresa saiu da lista
  await resumoDe(page).getByRole("button", { name: /para emitir$/ }).click();
  await expect(page.getByRole("link", { name: /custos/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Escolher a empresa emissora" })).toHaveCount(0);
});

test("depois de emitir, o orçamento mostra a situação real da proposta e a proposta registra o retorno do cliente", async ({ page }) => {
  test.setTimeout(120_000);
  const { numero, abrir } = await emitirVersao(page);

  // emitida: a aba da etapa e o resumo deixam de dizer "pronto"
  await expect(abaProposta(page)).toContainText("Emitida");
  await page.goto("/orcamento/demandas/1?etapa=demanda");
  await expect(resumoDe(page).getByRole("link", { name: `Proposta ${numero} emitida` })).toBeVisible();
  await expect(resumoDe(page)).not.toContainText("Pronto para emitir");

  // na proposta, a barra do topo continua em Orçamentos e o retorno se registra ali mesmo
  await page.goto("/orcamento/demandas/1?etapa=final");
  await abrir.click();
  await expect(page).toHaveURL(/\/orcamento\/final\/\d+$/);
  const proposta = page.url();
  const barra = page.getByRole("navigation", { name: "Navegação de Orçamentos" });
  await expect(barra.getByRole("link", { name: "Orçamentos", exact: true })).toHaveAttribute("aria-current", "page");
  await registrarRetorno(page, numero, "Enviada ao cliente");
  await expect(page.getByRole("main").getByText("Enviada", { exact: true }).first()).toBeVisible();

  // enviada: o orçamento diz que está com o cliente, e continua abrindo a mesma versão
  await page.goto("/orcamento/demandas/1?etapa=final");
  await expect(page.locator("#final").getByText("Enviada ao cliente", { exact: true }).first()).toBeVisible();
  await expect(abrir).toHaveText(`Abrir versão emitida (${numero})`);
  await expect(abaProposta(page)).toContainText("Enviada ao cliente");
  await page.goto("/orcamento/demandas/1?etapa=demanda");
  await expect(resumoDe(page).getByRole("link", { name: `Proposta ${numero} enviada ao cliente` })).toHaveAttribute("href", new URL(proposta).pathname);

  // o número do Início conta esta proposta e abre a lista só com as que esperam o cliente
  await page.goto("/");
  const cartao = page.getByRole("region", { name: "Indicadores" }).getByRole("link", { name: /^Propostas com o cliente: / });
  await expect(cartao).toHaveAttribute("href", "/orcamento/historico?status=aguardando");
  const quantas = Number(/: (\d+)\./.exec((await cartao.getAttribute("aria-label")) ?? "")?.[1]);
  expect(quantas).toBeGreaterThanOrEqual(1);
  await cartao.click();
  await expect(page).toHaveURL(/\/orcamento\/historico\?status=aguardando$/);
  await expect(page.locator("#historico-status")).toHaveValue("aguardando");
  await expect(page.getByRole("main").getByText(new RegExp(`^${quantas} vers(ão|ões) · ${quantas} aguardando o cliente`))).toBeVisible();
  await expect(page.getByRole("link", { name: numero, exact: true })).toBeVisible();

  // recusada: o orçamento mostra a recusa e leva à versão recusada
  await page.goto(proposta);
  await registrarRetorno(page, numero, "Recusada");
  await expect(page.getByRole("main").getByText("Recusada", { exact: true }).first()).toBeVisible();
  await page.goto("/orcamento/demandas/1?etapa=final");
  await expect(page.getByRole("link", { name: `Abrir versão recusada (${numero})` })).toBeVisible();
  await expect(abaProposta(page)).toContainText("Recusada");
  await page.goto("/orcamento/historico?status=aguardando");
  await expect(page.getByRole("link", { name: numero, exact: true })).toHaveCount(0);

  // etapa Histórico e auditoria: a proposta é chamada de Proposta, com a situação de hoje, e abre
  await page.goto("/orcamento/demandas/1?etapa=historico");
  const historico = page.locator("#historico");
  const linha = historico.getByRole("row").filter({ hasText: numero });
  await expect(linha.getByRole("link", { name: numero, exact: true })).toHaveAttribute("href", new URL(proposta).pathname);
  await expect(linha).toContainText("Proposta");
  await expect(linha).toContainText("Recusada");
  await expect(historico).not.toContainText("Orçamento final");
  const linhas = await historico.getByRole("row").count();
  await expect(historico.getByText(`${linhas - 1} registros`)).toBeVisible();
});

test("Parâmetros: a tabela de projeto mostra a versão e o impacto em reais, e os custos não somam média com total", async ({ page }) => {
  await page.goto("/orcamento/parametros");
  const tabela = page.getByRole("region", { name: "Impacto dos parâmetros de projeto" });
  const linhas = tabela.getByRole("row").filter({ has: page.getByRole("cell") });
  // a página chega em partes: espera a tabela antes de contar as linhas
  await expect(linhas.first()).toBeVisible();
  const quantas = await linhas.count();
  expect(quantas).toBeGreaterThan(0);
  for (let i = 0; i < quantas; i += 1) {
    const celulas = linhas.nth(i).getByRole("cell");
    await expect(celulas).toHaveCount(4);
    await expect(celulas.nth(2)).toHaveText(/^(v\d+|sem registro)$/);
    await expect(celulas.nth(3)).toHaveText(/^R\$\s/);
  }
  const custos = page.locator("section", { has: page.getByRole("heading", { name: "Custos usados na simulação" }) });
  await expect(custos).toContainText("custo médio por análise");
  await expect(custos).not.toContainText("Consolidado");
});

test("custos com a revisão concluída aparecem como Revisado, não como Enviado", async ({ page }) => {
  await page.goto("/orcamento/demandas/1?etapa=historico");
  const historico = page.locator("#historico");
  await expect(historico.getByRole("row").filter({ hasText: "Custos laboratoriais" }).first()).toContainText("Revisado");
  await expect(historico.getByRole("row").filter({ hasText: "Custos de projeto" }).first()).toContainText("Revisado");
  await expect(historico.getByRole("cell", { name: "Enviado", exact: true })).toHaveCount(0);
});

// Rodada 2: o que ficou da primeira auditoria e o que apareceu ao reler o resultado da rodada 1.

test("rodada 2: pessoa física sai como Nome e CPF no documento, e as etapas dizem o que falta em vez de Bloqueado", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova?copiar=1");
  // a marca diz o que é exigido agora e o que só é cobrado na emissão
  await expect(page.locator('label[for="nd-titulo"] [title="Obrigatório"]')).toHaveCount(1);
  await expect(page.locator('label[for="demanda-instituicao"] [title="Cobrado na hora de emitir a proposta"]')).toHaveCount(1);
  await page.getByLabel(/^Título/).fill("Rodada 2 pessoa física");
  await page.getByLabel("Nome do cliente").fill("Maria da Silva");
  await page.locator("#nd-cliente-cnpj").fill("123.456.789-09");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+$/);
  const orcamento = page.url();

  const etapas = page.getByRole("navigation", { name: "Etapas do orçamento" });
  await expect(etapas).not.toContainText("Bloqueado");
  await expect(etapas.getByRole("link", { name: /Proposta final/ })).toContainText("Com pendências");
  await expect(etapas.getByRole("link", { name: /Parâmetros econômicos/ })).toContainText(/Preencher|Aguardando custos/);

  await page.goto(`${orcamento}?etapa=final&aba=documento`);
  const cliente = page.getByRole("article").locator("dl").first();
  await expect(cliente.locator("dt", { hasText: /^Nome$/ })).toBeVisible();
  await expect(cliente.locator("dt", { hasText: /^CPF$/ })).toBeVisible();
  await expect(cliente).toContainText("Maria da Silva");
  await expect(cliente).not.toContainText("Razão social");
});

test("rodada 2: imposto e lucro em branco aparecem como a informar, com o total a calcular", async ({ page }) => {
  await page.goto("/orcamento/demandas/nova");
  await page.getByLabel(/^Título/).fill("Rodada 2 percentuais em branco");
  await page.getByRole("button", { name: "Criar orçamento" }).click();
  await expect(page).toHaveURL(/\/orcamento\/demandas\/\d+$/);
  await page.goto(`${page.url()}?etapa=parametros`);

  const etapa = page.locator("#parametros");
  // imposto e lucro, no quadro dos parâmetros aplicados
  await expect(etapa.getByText("a informar", { exact: true })).toHaveCount(2);
  await expect(etapa.getByText("a calcular", { exact: true }).first()).toBeVisible();
  await expect(etapa.getByText("Aguardando custos")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Etapas do orçamento" }).getByRole("link", { name: /Parâmetros econômicos/ })).toContainText("Preencher");
});

test("rodada 2: cada sugestão de reposição em Compras leva à ficha do insumo", async ({ page }) => {
  await page.goto("/compras");
  await expect(page.getByRole("heading", { name: /^Sugestões de reposição/ })).toBeVisible();
  const primeira = page.getByRole("main").locator('li a[href^="/estoque/insumos/"]').first();
  await expect(primeira).toHaveAttribute("href", /^\/estoque\/insumos\/\d+$/);
  await expect(primeira).not.toHaveText("");
  await primeira.click();
  await expect(page).toHaveURL(/\/estoque\/insumos\/\d+$/);
});

// Rodada 3: o caminho mais comum de uma proposta não tinha teste de tela (o cliente aprova
// pelo link), e com a proposta aprovada a tela ainda oferecia emitir outra, que o banco recusa.
test("rodada 3: o cliente aprova pelo link a proposta enviada por e-mail, e a emissão espera a reformulação ou o cancelamento", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { numero, abrir } = await emitirVersao(page);
  await abrir.click();
  await expect(page).toHaveURL(/\/orcamento\/final\/\d+$/);
  const proposta = new URL(page.url()).pathname;

  // a mensagem pronta conta que o ajuste também se pede pelo link
  await page.getByRole("button", { name: "Enviar por e-mail" }).click();
  const dialogo = page.getByRole("dialog", { name: `Enviar a proposta ${numero}` });
  await expect(dialogo).toContainText("O cliente recebe o link para ler, aprovar ou pedir um ajuste.");
  await expect(dialogo.getByLabel("Mensagem")).toHaveValue(/peça pelo mesmo link ou responda a esta mensagem/);
  await dialogo.getByLabel("E-mail do cliente").fill("cliente@example.invalid");
  await dialogo.getByRole("button", { name: "Enviar ao cliente" }).click();
  await expect(page.getByText(`Proposta ${numero} enviada a cliente@example.invalid.`)).toBeVisible();

  // o endereço enviado não fica guardado: o roteiro abre outro link da mesma versão
  await page.getByText("Link de aprovação do cliente:").click();
  await page.getByRole("button", { name: "Criar link de aprovação" }).click();
  const endereco = await page.getByLabel("Endereço do link de aprovação").inputValue();

  const visitante = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const cliente = await visitante.newPage();
  await cliente.goto(new URL(endereco).pathname);
  const resposta = cliente.getByRole("region", { name: "Resposta à proposta" });
  await resposta.getByLabel("Seu nome (para registro da aprovação)").fill("Maria Cliente");
  await resposta.getByRole("button", { name: "Aprovar proposta" }).click();
  await expect(resposta.getByText(/^✓ Proposta aprovada por Maria Cliente em /)).toBeVisible();
  await expect(resposta.getByRole("button", { name: "Aprovar proposta" })).toHaveCount(0);
  await visitante.close();

  // a equipe vê a aprovação na proposta e no orçamento
  await page.goto(proposta);
  await expect(page.getByRole("main").getByText("Aprovada", { exact: true }).first()).toBeVisible();
  await page.goto("/orcamento/demandas/1?etapa=final");
  await expect(abaProposta(page)).toContainText("Aprovada");
  await expect(page.getByRole("link", { name: `Abrir versão aprovada (${numero})` })).toHaveAttribute("href", proposta);

  // aprovada, não se emite outra por cima: a tela diz os dois caminhos em vez de deixar o banco recusar
  const final = page.locator("#final");
  await expect(final.getByRole("button", { name: "Emitir versão final" })).toHaveCount(0);
  const aviso = final.getByRole("note").filter({ hasText: `A proposta ${numero} está aprovada` });
  await expect(aviso).toContainText("Para mudar o que foi combinado");
  await expect(aviso.getByRole("link", { name: "reformule pelos custos de projeto" })).toHaveAttribute("href", "/orcamento/demandas/1?etapa=projeto");
  await expect(aviso.getByRole("link", { name: "cancele a aprovação" })).toHaveAttribute("href", proposta);
  await expect(final).not.toContainText("Emissão bloqueada");

  // cancelada a aprovação, o orçamento volta a poder emitir
  await aviso.getByRole("link", { name: "cancele a aprovação" }).click();
  await expect(page).toHaveURL(new RegExp(`${proposta}$`));
  await page.getByRole("button", { name: "Cancelar proposta" }).click();
  const cancelar = page.getByRole("dialog", { name: "Cancelar esta proposta?" });
  await cancelar.getByLabel("Motivo do cancelamento").fill("Roteiro de teste da rodada 3");
  await cancelar.getByRole("button", { name: "Cancelar proposta" }).click();
  await expect(page.getByRole("main").getByText("Cancelada", { exact: true }).first()).toBeVisible();
  await page.goto("/orcamento/demandas/1?etapa=final");
  await expect(final.getByRole("button", { name: "Emitir versão final" })).toBeEnabled();
  await expect(final.getByRole("note").filter({ hasText: "está aprovada" })).toHaveCount(0);
});

test.describe("rodada 3 no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Privilégios: uma função por vez, sem nada escondido à direita", async ({ page }) => {
    await page.goto("/governanca/privilegios");
    const funcao = page.getByLabel("Função mostrada");
    await expect(funcao).toBeVisible();
    const caixa = page.locator("form table").first().locator("xpath=..");
    const sobraParaOLado = () => caixa.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(await sobraParaOLado()).toBeLessThanOrEqual(1);
    await expect(page.getByRole("columnheader", { name: "Solicitante", exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Supervisor", exact: true })).toBeHidden();

    await funcao.selectOption({ label: "Supervisor" });
    await expect(page.getByRole("columnheader", { name: "Supervisor", exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Solicitante", exact: true })).toBeHidden();
    expect(await sobraParaOLado()).toBeLessThanOrEqual(1);
    // trocar a função mostrada não é uma alteração de privilégio
    await expect(page.getByText("Alterações não salvas")).toBeHidden();

    // mexer numa caixinha é; nada é salvo aqui, para não mudar os privilégios dos outros testes
    await page.getByRole("checkbox", { name: /^Supervisor: / }).first().click();
    await expect(page.getByText("Alterações não salvas")).toBeVisible();
  });
});
