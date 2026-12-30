import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/actions/privilegios", () => ({ salvarMatrizPrivilegios: vi.fn() }));

import { PrivilegiosMatriz } from "./PrivilegiosMatriz";
import { PAPEIS } from "@/lib/auth/permissions";
import { buildPermissoesPorCategoria, gruposDePermissoes } from "@/lib/auth/permission-categories";

const html = renderToStaticMarkup(
  createElement(PrivilegiosMatriz, { permissoesPorCategoria: buildPermissoesPorCategoria([]) }),
);
const totalDePrivilegios = gruposDePermissoes().reduce((total, [, permissoes]) => total + permissoes.length, 0);

// Auditoria de 29/12: no celular, a matriz era o único lugar do app com coisa escondida à direita.
describe("matriz de privilégios no celular", () => {
  it("mostra uma função por vez, escolhida numa lista que só aparece no celular", () => {
    const lista = html.match(/<select[^>]*id="privilegios-funcao-celular"[\s\S]*?<\/select>/)?.[0] ?? "";
    expect(lista).not.toBe("");
    for (const papel of PAPEIS) expect(lista).toContain(`>${papel.label}</option>`);
    expect(html).toMatch(/<label[^>]*for="privilegios-funcao-celular"[^>]*>Função mostrada<\/label>/);
    // a lista não entra no que é salvo
    expect(lista).not.toMatch(/<select[^>]*\sname=/);
  });

  it("no celular some toda coluna que não é a da função escolhida; no computador ficam todas", () => {
    const cabecalhos = [...html.matchAll(/<th[^>]*data-papel="([^"]+)"[^>]*>/g)];
    expect(cabecalhos.map((c) => c[1])).toEqual(PAPEIS.map((p) => p.value));
    const escondidos = cabecalhos.filter((c) => c[0].includes("max-md:hidden")).map((c) => c[1]);
    expect(escondidos).toEqual(PAPEIS.slice(1).map((p) => p.value));
    // a tabela só exige largura mínima do computador para cima
    expect(html).toContain("md:min-w-[900px]");
    expect(html).not.toMatch(/class="[^"]*(?<![:\w-])min-w-\[900px\]/);
  });

  it("as caixinhas das funções escondidas continuam no formulário: salvar pelo celular não apaga nenhuma", () => {
    for (const papel of PAPEIS) {
      const caixas = html.match(new RegExp(`name="permissoes:${papel.value}"`, "g")) ?? [];
      expect(caixas.length, papel.label).toBe(totalDePrivilegios);
    }
  });

  it("com uma coluna só, a explicação de cada privilégio cabe e aparece também no celular", () => {
    expect(html).not.toContain("hidden text-xs text-muted-foreground sm:block");
  });
});
