import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/actions/demandas", () => ({ salvarParametrosEconomicosDaDemanda: vi.fn() }));

import { DemandaParametros } from "./DemandaParametros";
import { consolidarOrcamentoFinal } from "@/lib/orcamento/orcamento-final";
import { resolverParametrosProposta } from "@/lib/orcamento/parametros-proposta";

const padroes = { impostos_legacy: 0, incubacao: 0, reserva: 5, investimentos: 0, lucro: 0 };

function render(args: { proposta: Parameters<typeof resolverParametrosProposta>[0]["proposta"]; podeConsolidar: boolean }) {
  const parametrosProposta = resolverParametrosProposta({ projeto: null, proposta: args.proposta, padroes });
  const orcamentoFinal = consolidarOrcamentoFinal({
    laboratorioExigido: true,
    projetoExigido: false,
    laboratorioRevisado: args.podeConsolidar,
    projetoRevisado: true,
    itensLaboratorio: [{ n_amostras: 10, custo_unitario: 100, preco_unitario: 150 }],
    itensProjeto: [],
    parametrosProjeto: parametrosProposta.rates,
  });
  return renderToStaticMarkup(
    createElement(DemandaParametros, {
      classePasso: "",
      podeConsolidar: args.podeConsolidar,
      orcamentoFinal,
      parametrosProposta,
      demandaId: 1,
      erroParametros: undefined,
      parametrosSalvos: undefined,
      autorizadoParametros: true,
    }),
  );
}

const semPercentuais = null;
const comPercentuais = { param_impostos: 10, param_incubacao: 0, param_reserva: 5, param_investimentos: 0, param_lucro: 20 };

// Auditoria de 30/12: a etapa dizia uma coisa na aba e outra no selo, e mostrava o total
// calculado com imposto e lucro em 0% enquanto o resumo dizia "a calcular".
describe("etapa Parâmetros econômicos", () => {
  it("com os custos por fechar, o selo diz o mesmo que a aba: Aguardando custos", () => {
    const html = render({ proposta: comPercentuais, podeConsolidar: false });
    expect(html).toContain("Aguardando custos");
    expect(html).not.toContain("Aguardando revisão");
  });

  it("com os custos fechados, o selo diz Liberado", () => {
    expect(render({ proposta: comPercentuais, podeConsolidar: true })).toContain("Liberado");
  });

  it("imposto e lucro em branco: nenhum total calculado com zero aparece na etapa", () => {
    const html = render({ proposta: semPercentuais, podeConsolidar: true });
    // custo de R$ 1.000 com 5% de reserva e o resto em branco daria R$ 1.052,63
    expect(html).not.toContain("1.052,63");
    expect(html).toContain("a calcular");
    expect(html).toContain("a informar");
  });

  it("percentuais informados: o total aparece calculado", () => {
    const html = render({ proposta: comPercentuais, podeConsolidar: true });
    // R$ 1.000 ÷ (1 − 35%) = R$ 1.538,46
    expect(html).toContain("1.538,46");
    expect(html).not.toContain("a calcular");
  });
});
