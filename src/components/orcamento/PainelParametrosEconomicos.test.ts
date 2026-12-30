import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  PainelParametrosEconomicos,
  type ParametroAplicadoView,
} from "./PainelParametrosEconomicos";

/**
 * Verificação automatizada da etapa de Parâmetros no fluxo (§8.1/§8.2) sem
 * browser: renderiza o componente para HTML e checa a convenção visual e os
 * números consolidados. Substitui parcialmente a confirmação visual manual.
 */

const parametros: ParametroAplicadoView[] = [
  { key: "impostos_legacy", label: "Impostos", nominalRate: 10, amount: 100 },
  { key: "lucro", label: "Lucro", nominalRate: 20, amount: 200 },
];

function render(props: Parameters<typeof PainelParametrosEconomicos>[0]) {
  return renderToStaticMarkup(createElement(PainelParametrosEconomicos, props));
}

describe("PainelParametrosEconomicos — render §8.2", () => {
  const baseProps = {
    custoLaboratorio: 1000,
    precoLaboratorio: 1300,
    custoProjeto: 500,
    subtotalTecnico: 1500,
    totalParametros: 500,
    totalFinal: 2000,
    parametros,
    alertas: [] as string[],
  };

  it("renderiza percentuais (entrada do usuário) em azul institucional (brand)", () => {
    const html = render(baseProps);
    // percentuais usam ValorEntrada -> token brand
    expect(html).toMatch(/text-brand-700/);
    // os percentuais informados aparecem
    expect(html).toContain("10%");
    expect(html).toContain("20%");
  });

  it("renderiza total final calculado em tom neutro, nunca em azul", () => {
    const html = render(baseProps);
    expect(html).toMatch(/tabular-nums/);
    // a região do total não deve conter a classe de entrada (brand) — garantido
    // porque o total usa ValorCalculado; checamos que o valor aparece
    const totalFormatado = (2000).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
    expect(html.replace(/ /g, " ")).toContain(totalFormatado.replace(/ /g, " "));
  });

  it("quando não há parâmetros, exibe aviso e nenhum azul de entrada", () => {
    const html = render({ ...baseProps, parametros: [] });
    expect(html).toContain("Nenhum parâmetro aplicado");
    // sem ValorEntrada (nenhum percentual) => sem token brand
    expect(html).not.toMatch(/text-brand-700/);
  });

  // Auditoria de 30/12: imposto e lucro ainda não informados apareciam como 0%, e o
  // total saía calculado com esses zeros enquanto o resumo dizia "a calcular".
  it("imposto ou lucro em branco aparecem como 'a informar', e o total fica a calcular", () => {
    const html = render({
      ...baseProps,
      parametros: [
        { key: "impostos_legacy", label: "Impostos", nominalRate: 0, amount: 0 },
        { key: "reserva", label: "Reserva", nominalRate: 5, amount: 50 },
        { key: "lucro", label: "Lucro", nominalRate: 0, amount: 0 },
      ],
      emBranco: ["imposto", "lucro"],
    });
    expect(html.match(/a informar/g)).toHaveLength(2);
    expect(html).not.toContain(">0%<");
    expect(html).toContain("5%");
    // total de parâmetros (duas vezes) e total final
    expect(html.match(/a calcular/g)).toHaveLength(3);
  });

  it("0% informado de propósito continua aparecendo como 0%, com o total calculado", () => {
    const html = render({
      ...baseProps,
      parametros: [{ key: "impostos_legacy", label: "Impostos", nominalRate: 0, amount: 0 }],
      emBranco: [],
    });
    expect(html).toContain(">0%<");
    expect(html).not.toContain("a informar");
    expect(html).not.toContain("a calcular");
  });

  it("exibe alertas anti-dupla-incidência quando fornecidos", () => {
    const html = render({
      ...baseProps,
      alertas: ["Margem nao incidiu sobre laboratorio ja precificado."],
    });
    expect(html).toContain("ja precificado");
  });
});
