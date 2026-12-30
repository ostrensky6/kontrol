import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { MarcaCampo } from "./MarcaCampo";

// Auditoria de 30/12: o asterisco dos formulários de orçamento era lido como "obrigatório"
// em campos que só são cobrados na emissão (dono, 28/09: criar e custear sem travar).
describe("asterisco dos formulários de orçamento", () => {
  it("campo exigido para salvar: diz obrigatório", () => {
    const html = renderToStaticMarkup(createElement(MarcaCampo));
    expect(html).toContain('title="Obrigatório"');
    expect(html).toContain("(obrigatório)");
  });

  it("campo cobrado só na emissão: diz isso a quem passa o mouse e a quem usa leitor de tela", () => {
    const html = renderToStaticMarkup(createElement(MarcaCampo, { naEmissao: true }));
    expect(html).toContain('title="Cobrado na hora de emitir a proposta"');
    expect(html).toContain("(cobrado na hora de emitir a proposta)");
    expect(html).not.toContain("obrigatório");
  });

  it("os dois formulários de orçamento usam a marca, sem asterisco solto", () => {
    for (const arquivo of ["./DemandaForm.tsx", "./demanda/DemandaDados.tsx"]) {
      const fonte = readFileSync(new URL(arquivo, import.meta.url), "utf8");
      expect(fonte, arquivo).toContain("<MarcaCampo");
      // o asterisco da legenda, dentro do "?", continua; o dos rótulos é sempre a marca
      expect(fonte, arquivo).not.toMatch(/const obrigatorio\b|function Obrigatorio\b/);
      const rotulos = fonte.split(/\r?\n/).filter((linha) => linha.includes("<label"));
      expect(rotulos.join("\n"), arquivo).not.toMatch(/>\*<\/span>/);
    }
  });
});
