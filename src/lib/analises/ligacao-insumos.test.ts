import { describe, expect, it } from "vitest";
import { agruparSemLigacao, conferirUnidade, lerLigacoes, sugerirInsumo, type LinhaReceita } from "./ligacao-insumos";

const linha = (id: number, nome: string | null, extra: Partial<LinhaReceita> = {}): LinhaReceita => ({
  id,
  codigo_analise: "qPCR_F",
  especificacao_insumo: nome,
  unidade: "un",
  quantidade_por_amostra: 1,
  insumo_id: null,
  ...extra,
});

const insumo = (id: number, especificacao: string, extra = {}) => ({ id, especificacao, unidade: "un", unidade_consumo: null, custo_unitario: 1, fator_conversao: 1, sinonimos: [], ...extra });

describe("insumos das receitas que ainda não têm ligação com o cadastro", () => {
  it("junta as linhas do mesmo insumo, em todas as análises, numa decisão só", () => {
    const grupos = agruparSemLigacao([
      linha(1, "Microtubo 1,5 mL"),
      linha(2, "microtubo  1,5 ml ", { codigo_analise: "Sanger" }),
      linha(3, "Proteinase K"),
    ]);
    expect(grupos).toEqual([
      { nome: "Microtubo 1,5 mL", linhas: [1, 2], analises: ["qPCR_F", "Sanger"], unidades: ["un"], emUso: true },
      { nome: "Proteinase K", linhas: [3], analises: ["qPCR_F"], unidades: ["un"], emUso: true },
    ]);
  });

  it("deixa de fora o que já está ligado e a linha sem nome", () => {
    expect(agruparSemLigacao([linha(1, "Etanol", { insumo_id: 9 }), linha(2, null), linha(3, "  ")])).toEqual([]);
  });

  it("alternativa com quantidade zero vai para o fim e não conta como em uso", () => {
    const grupos = agruparSemLigacao([linha(1, "A kit alternativo", { quantidade_por_amostra: 0 }), linha(2, "Z reagente")]);
    expect(grupos.map((g) => [g.nome, g.emUso])).toEqual([["Z reagente", true], ["A kit alternativo", false]]);
  });
});

describe("sugestão de insumo do cadastro", () => {
  it("nome igual, sem ligar para acento, maiúscula e espaço, é sugestão segura", () => {
    expect(sugerirInsumo("Proteínase K  Ludwig", [insumo(1, "PROTEINASE K LUDWIG")])).toEqual({ id: 1, igual: true });
  });

  it("nome parecido é sugestão para conferir", () => {
    expect(sugerirInsumo("Ponteira 200 μL com filtro - Jet Biofil (pacote 1000)", [
      insumo(1, "Ponteira 1000 μL com filtro (pacote com 1000)"),
      insumo(2, "Ponteira 200 μL com filtro (pacote 1000)"),
    ])).toEqual({ id: 2, igual: false });
  });

  it("não confunde volumes diferentes", () => {
    expect(sugerirInsumo("Microtubo 0,2 mL parede fina", [insumo(1, "Microtubo 1,5mL (500 un)")])).toBeNull();
  });

  it("0,45 μm e 0,45 μL não são a mesma medida, e 1.5mL é igual a 1,5 mL", () => {
    expect(sugerirInsumo("Microtubo 1,5 mL", [insumo(1, "Microtubo 1.5mL (500 un)")])?.id).toBe(1);
    expect(sugerirInsumo("Membrana filtrante 0,45 μm", [insumo(1, "Membrana filtrante 0,45 μL")])).toBeNull();
  });

  it("não troca ponteira com filtro por ponteira sem filtro", () => {
    expect(sugerirInsumo("Ponteira 1000 μL sem filtro", [insumo(1, "Ponteira 1000 μL com filtro (pacote com 1000)")])).toBeNull();
  });

  it("entre dois parecidos, fica com o nome mais simples", () => {
    expect(sugerirInsumo("Microtubo 1,5 mL", [
      insumo(1, "DNA Safe Tube (1.5mL). Microtubo Baixa Aderência para Recuperação de DNA"),
      insumo(2, "Microtubo 1,5mL (500 un)"),
    ])?.id).toBe(2);
  });

  it("usa os sinônimos do cadastro", () => {
    expect(sugerirInsumo("Trizol", [insumo(1, "Quick-Zol", { sinonimos: ["trizol"] })])?.id).toBe(1);
  });

  it("não troca um reagente por outro só porque o resto do nome coincide", () => {
    expect(sugerirInsumo("Hipoclorito de sódio (10-12%)", [insumo(1, "Tiossulfato de Sódio")])).toBeNull();
    expect(sugerirInsumo("Isopropanol 99.8 PA ACS ISO", [insumo(1, "EMSURE; ACS, ISO, Reag. Ph Eur Ethanol")])).toBeNull();
  });

  it("palavra solta em comum não basta", () => {
    expect(sugerirInsumo("Tubo de PCR 0,2 ml", [insumo(1, "Microplaca de PCR Meia Borda, 96 poços")])).toBeNull();
    expect(sugerirInsumo("Quantinova Probe kit (2500 reações)", [insumo(1, "GeneJET Gel Extraction Kit (250)")])).toBeNull();
  });
});

describe("unidade da receita e do cadastro", () => {
  it("trata un, Un. e unidade como a mesma unidade", () => {
    expect(conferirUnidade(["un"], insumo(1, "x", { unidade: "Un." }))).toBe("igual");
    expect(conferirUnidade(["unidades"], insumo(1, "x", { unidade: "Caixa", unidade_consumo: "un" }))).toBe("igual");
    expect(conferirUnidade(["µL"], insumo(1, "x", { unidade: "uL" }))).toBe("igual");
  });

  it("avisa quando a receita usa mL e o cadastro custa por frasco", () => {
    expect(conferirUnidade(["mL"], insumo(1, "x", { unidade: "Frasco" }))).toBe("diferente");
  });

  it("avisa quando só uma das receitas usa outra unidade", () => {
    expect(conferirUnidade(["un", "mL"], insumo(1, "x"))).toBe("diferente");
  });

  it("sem unidade em um dos lados, não dá para conferir", () => {
    expect(conferirUnidade([], insumo(1, "x"))).toBe("sem_unidade");
    expect(conferirUnidade(["un"], insumo(1, "x", { unidade: null }))).toBe("sem_unidade");
  });
});

describe("o que foi marcado na tela", () => {
  it("lê só os marcados que têm insumo escolhido", () => {
    const fd = new FormData();
    fd.append("grupo", "0");
    fd.append("grupo", "2");
    fd.set("linhas_0", "1,2");
    fd.set("insumo_0", "7");
    fd.set("nome_0", "Agarose");
    fd.set("linhas_1", "3");
    fd.set("insumo_1", "8");
    fd.set("linhas_2", "4");
    fd.set("insumo_2", "");
    fd.set("nome_2", "Etanol");
    expect(lerLigacoes(fd)).toEqual({ ligacoes: [{ nome: "Agarose", insumoId: 7, linhas: [1, 2] }], semEscolha: ["Etanol"] });
  });

  it("ignora número inválido", () => {
    const fd = new FormData();
    fd.append("grupo", "0");
    fd.set("linhas_0", "1,abc,-3,1");
    fd.set("insumo_0", "7");
    expect(lerLigacoes(fd).ligacoes).toEqual([{ nome: "um insumo", insumoId: 7, linhas: [1] }]);
  });
});
