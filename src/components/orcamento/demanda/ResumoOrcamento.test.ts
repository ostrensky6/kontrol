import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ResumoOrcamento } from "./ResumoOrcamento";

type Props = Parameters<typeof ResumoOrcamento>[0];

const base: Props = { custo: 1240, total: 2234.23, pendencias: [], avisoPercentuais: null, hrefParametros: "/orcamento/demandas/1?etapa=parametros" };
const proposta = (extras: Partial<NonNullable<Props["proposta"]>> = {}) => ({
  numero: "106/2026",
  situacao: "enviada" as const,
  href: "/orcamento/final/32",
  valoresMudaram: false,
  ...extras,
});
const html = (extras: Partial<Props> = {}) => renderToStaticMarkup(createElement(ResumoOrcamento, { ...base, ...extras }));

// Auditoria de 30/12: depois de emitir, o resumo continuava dizendo "Pronto para emitir".
describe("resumo do orçamento depois da emissão", () => {
  it("sem proposta, diz que está pronto para emitir", () => {
    expect(html()).toContain("Pronto para emitir");
  });

  it("com proposta valendo, mostra o número, a situação e abre a proposta", () => {
    const saida = html({ proposta: proposta() });
    expect(saida).toContain('href="/orcamento/final/32"');
    expect(saida).toContain("Proposta 106/2026 enviada ao cliente");
    expect(saida).not.toContain("Pronto para emitir");
    expect(html({ proposta: proposta({ situacao: "emitida" }) })).toContain("Proposta 106/2026 emitida");
    expect(html({ proposta: proposta({ situacao: "aprovada" }) })).toContain("Proposta 106/2026 aprovada");
  });

  it("avisa quando os valores mudaram depois da emissão", () => {
    expect(html({ proposta: proposta() })).not.toContain("valores mudaram");
    expect(html({ proposta: proposta({ valoresMudaram: true }) })).toContain("Os valores mudaram desde a emissão");
  });

  it("vencida ou recusada continua à vista, e o orçamento volta a dizer se está pronto", () => {
    const saida = html({ proposta: proposta({ situacao: "vencida" }) });
    expect(saida).toContain("Proposta 106/2026 vencida");
    expect(saida).toContain("Pronto para emitir");
    expect(html({ proposta: proposta({ situacao: "recusada" }) })).toContain("Proposta 106/2026 recusada");
  });

  it("o que falta para emitir continua aparecendo com proposta valendo", () => {
    const saida = html({ proposta: proposta(), pendencias: [{ texto: "Escolher a empresa emissora", href: "/x" }] });
    expect(saida).toContain("Proposta 106/2026 enviada ao cliente");
    expect(saida).toContain("Falta 1 item para emitir");
  });
});
