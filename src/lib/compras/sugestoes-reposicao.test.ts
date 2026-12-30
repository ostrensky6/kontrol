import { describe, expect, it } from "vitest";

import { sugestoesDeReposicao } from "./sugestoes-reposicao";

// Auditoria de 30/12: a linha da sugestão não levava à ficha do insumo e, sem
// especificação, ficava sem nome nenhum.
describe("sugestões de reposição em Compras", () => {
  it("cada linha leva à ficha do insumo, na unidade do saldo", () => {
    expect(
      sugestoesDeReposicao(
        [{ insumo_id: 7, especificacao: "Mix PCR", disponivel: "2", qtd_sugerida_compra: 10, unidade: "mL", unidade_saldo: "frasco", categoria_compra: "critico" }],
        8,
      ),
    ).toEqual([{ insumoId: 7, nome: "Mix PCR", href: "/estoque/insumos/7", disponivel: 2, sugerido: 10, unidade: "frasco", critico: true }]);
  });

  it("sem especificação, a linha ainda diz qual insumo é", () => {
    const [linha] = sugestoesDeReposicao([{ insumo_id: 3, especificacao: "  ", qtd_sugerida_compra: 4, unidade: "un" }], 8);
    expect(linha).toMatchObject({ nome: "Insumo nº 3", href: "/estoque/insumos/3", unidade: "un", critico: false, disponivel: 0 });
  });

  it("sem o número do insumo, não inventa endereço", () => {
    const [linha] = sugestoesDeReposicao([{ insumo_id: null, especificacao: null, qtd_sugerida_compra: 4 }], 8);
    expect(linha).toMatchObject({ nome: "Insumo sem nome", href: null, unidade: "" });
  });

  it("só o que há para repor, até o limite da tela", () => {
    const linhas = [
      { insumo_id: 1, especificacao: "A", qtd_sugerida_compra: 0 },
      { insumo_id: 2, especificacao: "B", qtd_sugerida_compra: 5 },
      { insumo_id: 3, especificacao: "C", qtd_sugerida_compra: 3 },
    ];
    expect(sugestoesDeReposicao(linhas, 1).map((s) => s.nome)).toEqual(["B"]);
    expect(sugestoesDeReposicao(null, 8)).toEqual([]);
  });
});
