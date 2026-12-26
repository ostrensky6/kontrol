import { describe, expect, it } from "vitest";

import type { PedidoItemCatalogo } from "@/components/pedido/PedidoItemCamposAssistidos";
import { interpretarItens, mensagemItens, montarItens, type ItemLido } from "./texto-livre";

const PONTEIRA: PedidoItemCatalogo = {
  id: 10,
  especificacao: "Ponteira com filtro 200 µL",
  nomeItem: "Plástico",
  unidade: "Un",
  fabricante: "Kasvi",
  codigoFabricante: "K9-200",
  emFrascos: true,
  conteudoEmbalagem: 1000,
  tipoEmbalagem: "pacote",
  custoEmbalagem: 80,
  custoUnitario: 0.08,
  fornecedores: ["Loja A"],
};
const ETANOL: PedidoItemCatalogo = { id: 11, especificacao: "Etanol absoluto", unidade: "mL", custoUnitario: 0.05, emFrascos: false };
const CATALOGO = [PONTEIRA, ETANOL];

const lido = (dados: Partial<ItemLido>): ItemLido => ({
  trecho: "trecho",
  insumoId: null,
  nome: "Produto",
  tipo: "material",
  quantidade: 1,
  unidade: "",
  marca: "",
  codigo: "",
  duvida: "",
  ...dados,
});
const montar = (dados: Partial<ItemLido>, catalogo = CATALOGO) => montarItens([lido(dados)], catalogo)[0];

describe("mensagemItens", () => {
  it("manda número, nome e sinônimos, com o pedido no fim", () => {
    const mensagem = mensagemItens("2 tips", [{ id: 10, nome: "Ponteira", sinonimos: ["tip", "pipette tip"] }, { id: 11, nome: "Etanol", sinonimos: [] }]);
    expect(mensagem).toBe("Insumos do cadastro (número | nome):\n10 | Ponteira | também: tip, pipette tip\n11 | Etanol\n\nPedido:\n2 tips");
  });
});

describe("interpretarItens", () => {
  it("limpa o que voltou e descarta linha sem produto", () => {
    const itens = interpretarItens({
      itens: [
        { trecho: "2 kits", insumo_id: "10", nome: " Kit  X ", tipo: "outro", quantidade: "2", unidade: null, marca: "null", codigo: 5, duvida: null },
        { trecho: "nada", insumo_id: null, nome: null },
        "lixo",
      ],
    });
    expect(itens).toEqual([
      { trecho: "2 kits", insumoId: 10, nome: "Kit X", tipo: "material", quantidade: 2, unidade: "", marca: "", codigo: "5", duvida: "" },
    ]);
  });

  it("quantidade zero ou negativa conta como não dita; resposta sem lista não quebra", () => {
    expect(interpretarItens({ itens: [{ nome: "A", quantidade: 0 }, { nome: "B", quantidade: -2 }] }).map((item) => item.quantidade)).toEqual([null, null]);
    expect(interpretarItens({})).toEqual([]);
    expect(interpretarItens({ itens: "2 kits" })).toEqual([]);
  });
});

describe("montarItens: insumo do cadastro", () => {
  it("leva nome, embalagem, marca com código, fornecedor e preço do cadastro", () => {
    expect(montar({ insumoId: 10, quantidade: 2, unidade: "pacotes" })).toEqual({
      trecho: "trecho",
      avisos: [],
      campos: expect.objectContaining({
        insumo_id: "10",
        especificacao: "Ponteira com filtro 200 µL",
        quantidade: "2",
        unidade: "pacote",
        volume: "1000 Un",
        modelo: "Kasvi · cód. K9-200",
        fornecedor_sugerido: "Loja A",
        orcamento_previo: "80",
      }),
    });
  });

  it.each([
    [2000, "unidades", "2"],
    [2500, "un", "3"],
    [100, "und", "1"],
  ])("%s %s viram %s pacote(s), com aviso", (quantidade, unidade, pacotes) => {
    const item = montar({ insumoId: 10, quantidade, unidade });
    expect(item.campos).toMatchObject({ quantidade: pacotes, unidade: "pacote" });
    expect(item.avisos).toHaveLength(1);
    expect(item.avisos[0]).toContain(`viraram ${pacotes} pacote`);
  });

  it("outra embalagem ou unidade não dita: conta como no cadastro e avisa", () => {
    for (const unidade of ["caixas", "", "embalagens"]) {
      const item = montar({ insumoId: 10, quantidade: 3, unidade });
      expect(item.campos).toMatchObject({ quantidade: "3", unidade: "pacote" });
      expect(item.avisos).toEqual(["Contei em pacotes de 1.000 Un, como no cadastro."]);
    }
  });

  it("unidade que não combina com a embalagem pede correção", () => {
    expect(montar({ insumoId: 10, quantidade: 3, unidade: "mL" }).avisos[0]).toContain("Corrija a quantidade");
  });

  it("insumo por volume: mantém a unidade do texto e tira o preço, que é por outra unidade", () => {
    expect(montar({ insumoId: 11, quantidade: 500, unidade: "ml" })).toMatchObject({ avisos: [], campos: { unidade: "mL", orcamento_previo: "0.05" } });
    const item = montar({ insumoId: 11, quantidade: 2, unidade: "litros" });
    expect(item.campos).toMatchObject({ quantidade: "2", unidade: "litros", orcamento_previo: "" });
    expect(item.avisos[0]).toContain("Confira");
  });

  it("o código do fabricante escrito no pedido vale mais que o palpite da IA", () => {
    expect(montar({ insumoId: 11, codigo: "k9 200", unidade: "pacote" }).campos.insumo_id).toBe("10");
  });

  it("avisa o que já existe, para não pedir duas vezes", () => {
    const comEstoque = {
      ...PONTEIRA,
      estoque: { disponivel: 6, reservado: 0, aCaminho: 2, aguardandoAprovacao: 0, aCaminhoAtrasado: 0, unidade: "pacote(s) de 1000 Un", locais: [] },
    };
    expect(montar({ insumoId: 10, unidade: "pacote" }, [comEstoque]).avisos).toEqual([
      "Já há 6 pacote(s) de 1000 Un no estoque, 2 pacote(s) de 1000 Un a caminho.",
    ]);
  });
});

describe("montarItens: item novo", () => {
  it("número de insumo que não existe vira item novo, nunca um vínculo errado", () => {
    const item = montar({ insumoId: 999, nome: "Corante azul" });
    expect(item.campos).toMatchObject({ insumo_id: "", especificacao: "Corante azul", unidade: "un" });
    expect(item.avisos).toEqual(["Entrou como item novo: não achei no cadastro."]);
    expect(montarItens([lido({ insumoId: 999, nome: "" })], CATALOGO)).toEqual([]);
  });

  it("aponta os parecidos e a dúvida, e diz quando faltou a quantidade", () => {
    const item = montar({ nome: "Ponteira 200", quantidade: null, duvida: "Com ou sem filtro?" });
    expect(item.campos.quantidade).toBe("1");
    expect(item.avisos).toEqual([
      "O texto não diz a quantidade: coloquei 1.",
      "Entrou como item novo. Parecidos no cadastro: Ponteira com filtro 200 µL.",
      "Com ou sem filtro?",
    ]);
  });

  it("serviço não se liga a insumo", () => {
    expect(montar({ insumoId: 10, tipo: "servico", nome: "Calibração de pipeta" })).toMatchObject({
      avisos: [],
      campos: { tipo: "servico", insumo_id: "", especificacao: "Calibração de pipeta", unidade: "serviço" },
    });
  });
});
