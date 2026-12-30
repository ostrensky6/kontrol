import { describe, expect, it } from "vitest";

import { montarDocumentoProposta, type DemandaDoc } from "./documento-proposta";
import { calcularPropostaEconomica, parametrosDeRates } from "./engine-economica";
import { docDeTextoPlano } from "./texto-rico";
import type { TextosProposta } from "./textos-proposta";
import { montarVisaoInterna } from "./visao-interna";

const economia = calcularPropostaEconomica({
  custoLaboratorioTecnico: 1260,
  custoDiretoProjeto: 5740,
  parametros: parametrosDeRates({ impostos_legacy: 10, incubacao: 5, reserva: 2.5, investimentos: 1, lucro: 2 }),
});
const visao = montarVisaoInterna({
  itensLaboratorio: [
    { codigo_analise: "ExtDNA", n_amostras: 12, custo_unitario: 45, preco_unitario: 70 },
    { codigo_analise: "qPCR16S", n_amostras: 12, custo_unitario: 60, preco_unitario: 95 },
  ],
  custosProjeto: [
    { rubrica: "PE", descricao: "Técnico de laboratório", quantidade: 1, custo_unitario: 1200, meses_selecionados: [1, 2, 3, 4] },
    { rubrica: "MC", descricao: "Kit de extração", quantidade: 2, unidade: "un", custo_unitario: 300 },
    { rubrica: "MC", descricao: "Ponteiras com filtro", quantidade: 4, unidade: "cx", custo_unitario: 85 },
  ],
  analisesProjeto: [],
  parametros: economia.parametros,
  total: economia.totalFinal,
  legado: false,
  nomesAnalises: { ExtDNA: "Extração de DNA", qPCR16S: "qPCR 16S" },
});

const demanda: DemandaDoc = {
  titulo: "Monitoramento microbiológico do ar",
  instituicao: "ATGC",
  modalidade: "analises",
  cliente_nome: "Cliente Homologacao ATGC",
  cliente_cnpj: "00.000.000/0001-91",
  cliente_contato: "Contato ATGC",
  cliente_email: "contato@cliente.com.br",
  cliente_telefone: null,
  cliente_endereco: null,
  matriz_amostra: "Ar interno",
  quantidade_amostras_estimada: 12,
  prazo_tecnico_dias: 30,
};

const textos: TextosProposta = {
  descricao: docDeTextoPlano("Avaliar a presença de microrganismos no ar."),
  secoes: [
    { chave: "prazos", titulo: "Prazos e entregas", texto: docDeTextoPlano("Relatório em até 30 dias.") },
    { chave: "responsabilidades", titulo: "Responsabilidades das partes", texto: null },
    { chave: "condicoes", titulo: "Condições comerciais", texto: docDeTextoPlano("Pagamento em 30 dias.") },
  ],
};

const versao = {
  numero: "OF-2026-0004-v1",
  versao: 1,
  status: "emitido",
  criado_em: "2026-07-02T19:21:12Z",
  valido_ate: "2999-08-01",
  validade_dias: 30,
  total_final: 8750,
};

function montar(extra: Partial<Parameters<typeof montarDocumentoProposta>[0]> = {}) {
  return montarDocumentoProposta({ versao, demanda, visao, textos, empresa: null, ...extra });
}

describe("montarDocumentoProposta", () => {
  it("agrupa os serviços com nomes do cliente, sem códigos de rubrica", () => {
    const doc = montar();
    expect(doc.servicos.grupos.map((g) => g.titulo)).toEqual([
      "Análises laboratoriais",
      "Pessoal técnico",
      "Material de consumo",
    ]);
    const visivel = doc.servicos.grupos.flatMap((g) => [g.titulo, ...g.itens.flatMap((i) => [i.descricao, i.quantidade])]);
    expect(visivel.join(" ")).not.toMatch(/\b(PE|MC)\b/);
    expect(doc.servicos.grupos[0].itens[0]).toEqual({
      descricao: "Extração de DNA",
      quantidade: "12 amostras",
      valorUnitario: 56.25,
      valorTotal: 675,
    });
    expect(doc.servicos.grupos[1].itens[0].quantidade).toBe("4 meses");
    expect(doc.servicos.total).toBe(8750);
    const soma = doc.servicos.grupos.flatMap((g) => g.itens).reduce((a, i) => a + i.valorTotal, 0);
    expect(Math.round(soma * 100) / 100).toBe(8750);
  });

  it("por serviço: uma linha por análise e uma só para o projeto, sem abrir pessoal nem material", () => {
    const doc = montar({ textos: { ...textos, detalhamento: "servico" } });
    expect(doc.servicos.detalhamento).toBe("servico");
    expect(doc.servicos.grupos).toHaveLength(1);
    expect(doc.servicos.grupos[0].itens).toEqual([
      { descricao: "Extração de DNA", quantidade: "12 amostras", valorUnitario: 56.25, valorTotal: 675 },
      { descricao: "qPCR 16S", quantidade: "12 amostras", valorUnitario: 75, valorTotal: 900 },
      { descricao: "Execução do projeto", quantidade: "1", valorUnitario: 7175, valorTotal: 7175 },
    ]);
    expect(JSON.stringify(doc.servicos)).not.toMatch(/Pessoal|Técnico|Kit|Ponteiras/);
  });

  it("versão sem a escolha gravada continua item a item, como foi enviada", () => {
    expect(montar().servicos.detalhamento).toBe("itens");
    expect(montar().servicos.imposto).toBeNull();
  });

  it("usa o nome escrito para o cliente na tabela e no escopo", () => {
    const servicos = [{ codigo: "qPCR16S", nome: "PCR em tempo real para bactérias" }];
    const doc = montar({ textos: { ...textos, detalhamento: "servico", servicos } });
    expect(doc.servicos.grupos[0].itens.map((i) => i.descricao)).toEqual([
      "Extração de DNA",
      "PCR em tempo real para bactérias",
      "Execução do projeto",
    ]);
    expect(doc.escopo?.analises).toEqual(["Extração de DNA", "PCR em tempo real para bactérias"]);
    expect(doc.servicos.analises[1]).toEqual({ codigo: "qPCR16S", nomeCatalogo: "qPCR 16S", quantidade: 12 });
  });

  it("divide a mesma análise em linhas sem mudar o valor dela", () => {
    const servicos = [
      { codigo: "qPCR16S", linhas: [{ descricao: "qPCR, reservatório", quantidade: 7 }, { descricao: "qPCR, rio", quantidade: 5 }] },
    ];
    const doc = montar({ textos: { ...textos, servicos } });
    expect(doc.servicos.grupos[0].itens.slice(1)).toEqual([
      { descricao: "qPCR, reservatório", quantidade: "7 amostras", valorUnitario: 75, valorTotal: 525 },
      { descricao: "qPCR, rio", quantidade: "5 amostras", valorUnitario: 75, valorTotal: 375 },
    ]);
    expect(doc.servicos.grupos[0].subtotal).toBe(1575);
    expect(doc.servicos.total).toBe(8750);
  });

  it("divisão que não fecha com as amostras volta a uma linha e avisa a equipe", () => {
    const servicos = [{ codigo: "ExtDNA", linhas: [{ descricao: "A", quantidade: 7 }, { descricao: "B", quantidade: 7 }] }];
    const doc = montar({ textos: { ...textos, servicos } });
    expect(doc.servicos.grupos[0].itens.map((i) => i.descricao)).toEqual(["Extração de DNA", "qPCR 16S"]);
    expect(doc.avisos.join(" ")).toMatch(/Extração de DNA soma 14 amostras e o orçamento tem 12 amostras/);
  });

  it("imposto em linha separada: serviços sem imposto, mesmo total", () => {
    for (const detalhamento of ["servico", "itens"] as const) {
      const doc = montar({ textos: { ...textos, detalhamento, impostoSeparado: true } });
      expect(doc.servicos.imposto).toBe(875);
      expect(doc.servicos.total).toBe(8750);
      const soma = doc.servicos.grupos.flatMap((g) => g.itens).reduce((a, i) => a + i.valorTotal, 0);
      expect(Math.round(soma * 100) / 100).toBe(7875);
      expect(Math.round(doc.servicos.grupos.reduce((a, g) => a + g.subtotal, 0) * 100) / 100).toBe(7875);
    }
  });

  it("proposta isenta não oferece a linha de imposto", () => {
    const isenta = { ...visao, operacionais: visao.operacionais.filter((o) => o.tipo !== "imposto") };
    const doc = montar({ visao: isenta, textos: { ...textos, impostoSeparado: true } });
    expect(doc.servicos.temImposto).toBe(false);
    expect(doc.servicos.imposto).toBeNull();
  });

  it("avisa quando o valor unitário foi arredondado", () => {
    expect(montar().servicos.unitarioArredondado).toBe(false);
    const quebrada = {
      ...visao,
      grupos: visao.grupos.map((g) => ({ ...g, itens: g.itens.map((i) => (i.codigo === "ExtDNA" ? { ...i, naProposta: 675.01 } : i)) })),
    };
    expect(montar({ visao: quebrada }).servicos.unitarioArredondado).toBe(true);
  });

  it("traz o total por extenso", () => {
    expect(montar().resumo.totalPorExtenso).toBe("oito mil setecentos e cinquenta reais");
  });

  it("numera as seções depois de objeto, escopo e serviços, sem as vazias", () => {
    const doc = montar();
    expect(doc.numeracao).toEqual({ objeto: 1, escopo: 2, servicos: 3, aceite: 6 });
    expect(doc.secoes.map((s) => [s.numero, s.chave])).toEqual([
      [4, "prazos"],
      [5, "condicoes"],
    ]);
  });

  it("põe a validade como linha automática dos prazos", () => {
    const doc = montar();
    expect(doc.secoes[0].linhasAutomaticas[0]).toBe("Validade da proposta: 30 dias a partir da emissão (até 01/08/2999).");
  });

  it("escopo técnico com matriz, amostras, análises e prazo", () => {
    const doc = montar();
    expect(doc.escopo).toEqual({
      matriz: "Ar interno",
      amostras: 12,
      analises: ["Extração de DNA", "qPCR 16S"],
      prazoDias: 30,
    });
  });

  it("sem escopo técnico a numeração sobe", () => {
    const doc = montar({
      demanda: { ...demanda, matriz_amostra: null, quantidade_amostras_estimada: null, prazo_tecnico_dias: null },
      visao: { ...visao, grupos: visao.grupos.filter((g) => g.id !== "laboratorio") },
    });
    expect(doc.escopo).toBeNull();
    expect(doc.numeracao.servicos).toBe(2);
  });

  it("cliente só com o que existe e aviso de empresa sem cadastro", () => {
    const doc = montar();
    expect(doc.cliente).toEqual({
      nome: "Cliente Homologacao ATGC",
      rotuloNome: "Razão social",
      documento: "00.000.000/0001-91",
      rotuloDocumento: "CNPJ",
      endereco: null,
      contato: "Contato ATGC",
      email: "contato@cliente.com.br",
      telefone: null,
    });
    expect(doc.empresa.nomeLegal).toBe("ATGC Genética Ambiental Ltda.");
    expect(doc.avisos.join(" ")).toMatch(/Documento da proposta/);
  });

  // Auditoria de 30/12: o documento chamava pessoa física de "Razão social".
  it("chama o cliente pelo que ele é: CNPJ com razão social, CPF com nome", () => {
    const pessoa = { ...demanda, cliente_nome: "Maria Silva", cliente_cnpj: "123.456.789-09" };
    expect(montar({ demanda: pessoa }).cliente).toMatchObject({ nome: "Maria Silva", rotuloNome: "Nome", rotuloDocumento: "CPF" });
    // sem documento, ou com um número que não é CPF nem CNPJ, não dá para afirmar o que é
    expect(montar({ demanda: { ...demanda, cliente_cnpj: null } }).cliente).toMatchObject({ rotuloNome: "Nome", rotuloDocumento: "CNPJ/CPF" });
    expect(montar({ demanda: { ...demanda, cliente_cnpj: "12345" } }).cliente).toMatchObject({ rotuloNome: "Nome", rotuloDocumento: "CNPJ/CPF" });
  });

  it("avisa quando o texto cita o prazo técnico e ele está em branco", () => {
    const comPrazo = { ...textos, secoes: [{ chave: "prazos", titulo: "Prazos", texto: docDeTextoPlano("Relatório no prazo técnico informado.") }] };
    const semPrazo = { ...demanda, prazo_tecnico_dias: null };
    expect(montar({ textos: comPrazo, demanda: semPrazo }).avisos.join(" ")).toMatch(/prazo técnico em branco/i);
    expect(montar({ textos: comPrazo }).avisos.join(" ")).not.toMatch(/prazo técnico em branco/i);
    expect(montar({ demanda: semPrazo }).avisos.join(" ")).not.toMatch(/prazo técnico em branco/i);
  });

  it("traz quem assina e avisa a equipe enquanto a escolha falta", () => {
    const falta = /quem assina/;
    expect(montar().assinante).toBeNull();
    expect(montar().avisos.join(" ")).toMatch(falta);
    expect(montar({ rascunho: true }).avisos.join(" ")).toMatch(falta);
    // proposta encerrada não muda mais: não há o que escolher
    expect(montar({ versao: { ...versao, status: "aprovado" } }).avisos.join(" ")).not.toMatch(falta);
    const escolhida = montar({ textos: { ...textos, assinante: { nome: "Ana Souza", cargo: "Bióloga" } } });
    expect(escolhida.assinante).toEqual({ nome: "Ana Souza", cargo: "Bióloga" });
    expect(escolhida.avisos.join(" ")).not.toMatch(falta);
  });

  it("prévia da elaboração não tem número", () => {
    const doc = montar({ rascunho: true });
    expect(doc.numero).toBe("Prévia");
    expect(doc.statusRotulo).toBe("Prévia, ainda não emitida");
  });
});
