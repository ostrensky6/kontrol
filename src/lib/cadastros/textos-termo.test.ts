import { describe, expect, it } from "vitest";
import { interpretarTermo, mensagemTermo } from "./textos-termo";

const PRODUTO = { nome: "Luva nitrílica P", marca: "Supermax", codigo: "", categoria: "EPI", tipoEmbalagem: "caixa", quantidade: "100", unidade: "un", uso: "" };

describe("textos do termo de referência", () => {
  it("manda só os dados do produto", () => {
    expect(mensagemTermo(PRODUTO)).toBe(
      "Redija os textos deste insumo.\n\nProduto: Luva nitrílica P\nMarca de referência: Supermax\nCategoria: EPI\nEmbalagem: caixa com 100 un\nPara que serve no laboratório: não informado",
    );
    expect(mensagemTermo({ ...PRODUTO, quantidade: "", tipoEmbalagem: "" })).not.toContain("Embalagem");
  });

  it("aceita texto com linhas ou lista, e avisa o que confirmar", () => {
    expect(
      interpretarTermo({ descricao: "Luva  descartável.", justificativa: null, especificacoes: "Sem pó.\n\nTamanho P.", criterios: ["1) Caixa íntegra.", "2) Validade."], a_confirmar: ["número do CA", null] }),
    ).toEqual({
      campos: {
        descricao_detalhada: "Luva descartável.",
        justificativa_tr: "",
        especificacoes_tr: "Sem pó.\nTamanho P.",
        criterio_aceitabilidade: "1) Caixa íntegra.\n2) Validade.",
      },
      avisos: ["Confirmar: número do CA"],
    });
  });

  it("não passa do limite do banco", () => {
    expect(interpretarTermo({ descricao: "a\n".repeat(5_000) }).campos.descricao_detalhada.length).toBeLessThanOrEqual(4_000);
  });
});
