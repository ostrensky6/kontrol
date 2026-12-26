import { describe, expect, it } from "vitest";
import { CADASTROS } from "./config";
import { ESQUEMA_INSUMO, interpretarInsumo, mensagemInsumo } from "./leitura-insumo";

const LIDO = {
  nome: "Etanol absoluto 99,8% 1 L",
  marca: "Merck",
  codigo: "1.00983.1000",
  categoria: "Reagente de uso geral",
  tipo_embalagem: "frasco",
  quantidade_embalagem: 1000,
  unidade: "mL",
  duvida: null,
};

describe("leitura do insumo", () => {
  it("preenche os campos do cadastro", () => {
    expect(interpretarInsumo(LIDO)).toEqual({
      campos: {
        especificacao: "Etanol absoluto 99,8% 1 L",
        fabricante: "Merck",
        codigo_fabricante: "1.00983.1000",
        nome_item: "Reagente de uso geral",
        tipo_embalagem: "frasco",
        quantidade_embalagem: "1000",
        unidade: "mL",
      },
      avisos: [],
    });
  });

  it("vazio, fora da lista ou inválido fica em branco; a dúvida vira aviso", () => {
    const { campos, avisos } = interpretarInsumo({ categoria: "Vidraria", tipo_embalagem: "não sei", quantidade_embalagem: 0, duvida: "Código ilegível." });
    expect(new Set(Object.values(campos))).toEqual(new Set([""]));
    expect(avisos).toEqual(["Código ilegível."]);
  });

  it("todo campo lido existe no cadastro e toda opção vale nele", () => {
    const campos = CADASTROS.insumos.campos;
    for (const nome of Object.keys(interpretarInsumo(LIDO).campos)) expect(campos.map((c) => c.name)).toContain(nome);
    const lista = (nome: string) => campos.find((c) => c.name === nome)?.opcoes?.map((o) => o.value);
    const pedidas = (nome: string) => (ESQUEMA_INSUMO.schema.properties as Record<string, { enum: string[] }>)[nome].enum.filter((o) => o !== "não sei");
    expect(pedidas("categoria")).toEqual(lista("nome_item"));
    expect(pedidas("tipo_embalagem")).toEqual(lista("tipo_embalagem"));
  });

  it("a mensagem leva a descrição ou aponta para o arquivo", () => {
    expect(mensagemInsumo("luva P")).toMatch(/Descrição:\nluva P$/);
    expect(mensagemInsumo("")).toMatch(/no arquivo/);
  });
});
