import { expect, test, type Locator } from "@playwright/test";

// 0180 (13/11/2026): função Administrativo, troca de função direto na lista e
// lixeira que remove quem saiu da equipe guardando o histórico.

/**
 * Escolhe a opção e confere o efeito. Logo que a página abre, o HTML do
 * servidor já mostra a lista suspensa, mas o React ainda está assumindo a
 * página: a troca feita nesse instante se perde e o React volta ao valor do
 * servidor. Se o efeito não aparecer, escolhe de novo.
 */
async function escolherEConferir(lista: Locator, opcao: string, efeito: Locator) {
  await expect(async () => {
    await lista.selectOption(opcao);
    await expect(efeito).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
}

test("troca a função na lista e remove o usuário guardando o histórico", async ({ page }) => {
  const email = `adm.${Date.now()}@example.com`;
  await page.goto("/usuarios");
  await page.getByRole("button", { name: "Novo usuário" }).click();
  await page.locator("#novo-usuario-nome").fill("Pessoa Lab E2E");
  await page.locator("#novo-usuario-email").fill(email);
  await expect(page.locator("#novo-usuario-papel option", { hasText: "Administrativo" })).toHaveCount(1);
  await page.getByRole("button", { name: "Cadastrar usuário" }).click();
  // o texto "senha provisória" já está na tela antes do cadastro (no formulário e na lista);
  // a senha gerada só aparece quando a conta existe, e é ela que o roteiro espera
  await expect(page.getByTestId("senha-provisoria-gerada")).toBeVisible();

  await page.goto("/usuarios");
  const funcao = page.getByRole("combobox", { name: "Função de Pessoa Lab E2E" });
  await expect(funcao).toHaveValue("laboratorio");
  const trocar = page.getByRole("dialog", { name: "Trocar a função" });
  await escolherEConferir(funcao, "administrativo", trocar);
  await expect(trocar).toContainText("Solicitante");
  await trocar.getByRole("button", { name: "Passar para Administrativo" }).click();
  await expect(page.getByText("Pessoa Lab E2E agora é Administrativo.")).toBeVisible();
  await expect(funcao).toHaveValue("administrativo");

  // o próprio Administrador não tem lixeira
  await expect(page.getByRole("button", { name: "Remover Admin E2E" })).toHaveCount(0);

  await page.getByRole("button", { name: "Remover Pessoa Lab E2E" }).click();
  const remover = page.getByRole("dialog", { name: "Remover usuário" });
  await expect(remover).toContainText("continuam com o nome dele");
  await remover.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(page.getByText(/Pessoa Lab E2E foi removido/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Função de Pessoa Lab E2E" })).toHaveCount(0);

  await page.getByRole("link", { name: /Mostrar removidos/ }).click();
  await expect(page).toHaveURL(/removidos=1/);
  const linha = page.getByRole("row", { name: /Pessoa Lab E2E/ });
  await expect(linha.getByText("Removido")).toBeVisible();
});
