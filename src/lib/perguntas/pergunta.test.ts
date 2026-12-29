import { describe, expect, it } from "vitest";

import { AJUDA_TOPICOS } from "@/lib/ajuda/topics";
import { interpretarPergunta, mensagemPergunta, procurar, secaoDeAjuda } from "./pergunta";

describe("interpretarPergunta", () => {
  it("fica só com o que o Kontrol conhece", () => {
    expect(interpretarPergunta({ assunto: "validade", termo: " etanol ", ate: "2027-01-31", situacao: "xyz", secao_ajuda: null })).toEqual({
      assunto: "validade", termo: "etanol", ate: "2027-01-31", situacao: "em_andamento", secaoAjuda: null,
    });
    expect(interpretarPergunta({ assunto: "validade", ate: "2027-02-31" })?.ate).toBeNull();
    expect(interpretarPergunta({ assunto: "outro" })).toBeNull();
    expect(interpretarPergunta({ assunto: "apagar_tudo" })).toBeNull();
    expect(interpretarPergunta({})).toBeNull();
  });

  it("ajuda só vale com uma seção que existe", () => {
    expect(interpretarPergunta({ assunto: "ajuda", secao_ajuda: "estoque.1" })).toMatchObject({ assunto: "ajuda", secaoAjuda: "estoque.1" });
    expect(interpretarPergunta({ assunto: "ajuda", secao_ajuda: "estoque.999" })).toBeNull();
    expect(interpretarPergunta({ assunto: "ajuda" })).toBeNull();
  });
});

describe("mensagemPergunta", () => {
  it("leva a data, o índice da Ajuda e a pergunta, e cada código do índice volta à sua seção", () => {
    const mensagem = mensagemPergunta("o que vence esta semana?", "2026-12-29");
    expect(mensagem).toContain("Hoje é 2026-12-29, terça-feira.");
    expect(mensagem.endsWith("Pergunta: o que vence esta semana?")).toBe(true);
    const codigos = [...mensagem.matchAll(/^([a-z-]+\.\d+) /gm)].map(([, codigo]) => codigo);
    expect(codigos).toHaveLength(AJUDA_TOPICOS.reduce((total, topico) => total + topico.secoes.length, 0));
    for (const codigo of codigos) expect(secaoDeAjuda(codigo)).not.toBeNull();
  });
});

describe("procurar", () => {
  const nomes = ["Ponteira 200 µL com filtro", "Ponteira 1000 µL", "Álcool etílico absoluto", "Luva nitrílica P"];
  const achar = (termo: string | null) => procurar(nomes, termo, (nome) => [nome]);

  it("acha sem acento, no plural e com as palavras fora de ordem", () => {
    expect(achar("filtro ponteiras")).toEqual({ achados: [nomes[0]], exato: true });
    expect(achar("alcool")).toEqual({ achados: [nomes[2]], exato: true });
    expect(achar(null)).toEqual({ achados: nomes, exato: true });
  });

  it("sem todas as palavras, devolve os mais parecidos e avisa", () => {
    expect(achar("luva de vinil")).toEqual({ achados: [nomes[3]], exato: false });
    expect(achar("centrífuga")).toEqual({ achados: [], exato: false });
  });
});
