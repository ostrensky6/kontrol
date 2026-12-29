import { describe, expect, it } from "vitest";
import { custoHoraCompensado, lerPercentuais, percentuaisSuspeitos } from "./percentuais-custeio";

function formulario(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

describe("porcentagens do custeio (técnicos e overhead)", () => {
  it("devolve só o que mudou, aceitando vírgula", () => {
    const r = lerPercentuais(formulario({ antes_1: "0.5", pct_1: "50", antes_2: "15", pct_2: "15", antes_3: "0.3", pct_3: "12,5" }));
    expect(r.erros).toEqual({});
    expect(r.mudancas).toEqual([
      { id: 1, antes: 0.5, depois: 50 },
      { id: 3, antes: 0.3, depois: 12.5 },
    ]);
  });

  it("recusa vazio, texto, negativo e acima de 100, sem gravar os demais", () => {
    const r = lerPercentuais(formulario({ antes_1: "5", pct_1: "", antes_2: "5", pct_2: "abc", antes_3: "5", pct_3: "-1", antes_4: "5", pct_4: "101", antes_5: "5", pct_5: "6" }));
    expect(Object.keys(r.erros)).toEqual(["pct_1", "pct_2", "pct_3", "pct_4"]);
  });

  it("conta as porcentagens de até 1%, que costumam ser fração escrita no lugar da porcentagem", () => {
    expect(percentuaisSuspeitos([{ percentual: 0.5 }, { percentual: 1 }, { percentual: 0 }, { percentual: 15 }])).toBe(2);
  });

  it("soma o custo por hora com as porcentagens digitadas", () => {
    const linhas = [
      { id: 1, base: 4500 / 450, percentual: 50 },
      { id: 2, base: 1730 / 173, percentual: 15 },
    ];
    expect(custoHoraCompensado(linhas)).toBeCloseTo(6.5);
    expect(custoHoraCompensado(linhas, { 1: 100 })).toBeCloseTo(11.5);
  });
});
