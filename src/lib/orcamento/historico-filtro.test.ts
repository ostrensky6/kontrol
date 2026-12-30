import { describe, expect, it } from "vitest";
import { dadosDaVersao, OPCOES_STATUS_HISTORICO, repartirPreco, versaoAtendeFiltros, type VersaoFiltravel } from "./historico-filtro";
import { rotuloStatusVersaoFinal } from "./rotulos-status";

const versao: VersaoFiltravel = {
  numero: "ORC-7-V1",
  status: "emitido",
  // 22h30 de 10/12 em São Paulo
  criado_em: "2026-12-11T01:30:00Z",
  criado_por: "ana@exemplo.test",
  valido_ate: "2027-01-10",
  total_final: 1500,
};
const dados = dadosDaVersao(
  { titulo: "Peixes do rio", cliente_nome: "Usina Azul", modalidade: "analises_projeto" },
  { titulo: "Título trocado depois", cliente_nome: "Outro", responsavel_interno: "Bruno" },
);

describe("filtro do histórico de propostas", () => {
  it("usa o que foi congelado na emissão e completa com os dados atuais", () => {
    expect(dados).toEqual({
      titulo: "Peixes do rio",
      cliente_nome: "Usina Azul",
      responsavel_interno: "Bruno",
      modalidade: "analises_projeto",
    });
    expect(versaoAtendeFiltros(versao, dados, { cliente: "usina" })).toBe(true);
    expect(versaoAtendeFiltros(versao, dados, { cliente: "outro" })).toBe(false);
  });

  it("compara o dia da emissão no horário de São Paulo", () => {
    expect(versaoAtendeFiltros(versao, dados, { emitido_ate: "2026-12-10" })).toBe(true);
    expect(versaoAtendeFiltros(versao, dados, { emitido_de: "2026-12-11" })).toBe(false);
  });

  it("filtra o tipo pela forma atual, mesmo em código antigo", () => {
    expect(versaoAtendeFiltros(versao, dados, { modalidade: "projeto_com_analises" })).toBe(true);
    expect(versaoAtendeFiltros(versao, dados, { modalidade: "analises" })).toBe(false);
  });

  it("aplica valor, validade e situação; campo vazio não filtra", () => {
    expect(versaoAtendeFiltros(versao, dados, { valor_min: "1500", valor_max: "1500", status: "", modalidade: "" })).toBe(true);
    expect(versaoAtendeFiltros(versao, dados, { valor_max: "1499.99" })).toBe(false);
    expect(versaoAtendeFiltros(versao, dados, { validade_de: "2027-01-11" })).toBe(false);
    expect(versaoAtendeFiltros(versao, dados, { status: "aprovado" })).toBe(false);
  });

  // o número "Propostas com o cliente" do Início abre o Histórico com este filtro
  it("'aguardando' junta emitida, enviada e reenviada", () => {
    for (const status of ["emitido", "enviado", "alterado_reenviado"]) {
      expect(versaoAtendeFiltros({ ...versao, status }, dados, { status: "aguardando" }), status).toBe(true);
    }
    for (const status of ["vencido", "aprovado", "recusado", "substituido", "cancelado"]) {
      expect(versaoAtendeFiltros({ ...versao, status }, dados, { status: "aguardando" }), status).toBe(false);
    }
  });

  it("o filtro de situação oferece 'Aguardando o cliente' e usa as mesmas palavras da tabela", () => {
    expect(OPCOES_STATUS_HISTORICO[0]).toEqual(["", "Todas as situações"]);
    expect(OPCOES_STATUS_HISTORICO[1]).toEqual(["aguardando", "Aguardando o cliente"]);
    for (const [valor, rotulo] of OPCOES_STATUS_HISTORICO.slice(2)) {
      expect(rotulo, valor).toBe(rotuloStatusVersaoFinal(valor));
    }
    expect(OPCOES_STATUS_HISTORICO.map(([valor]) => valor)).toEqual([
      "", "aguardando", "emitido", "enviado", "alterado_reenviado", "aprovado", "rejeitado", "recusado", "vencido", "substituido", "cancelado", "convertido_projeto",
    ]);
  });
});

describe("repartição do preço congelado", () => {
  const parametros = [
    { key: "impostos", label: "Impostos", amount: 140 },
    { key: "incubacao", label: "Incubação", amount: 60 },
    { key: "reserva", label: "Reserva", amount: 100 },
    { key: "investimentos", label: "Investimentos", amount: 50 },
    { key: "lucro", label: "Lucro", amount: 0 },
  ];

  it("lucro zero continua zero: os fundos não viram lucro", () => {
    expect(repartirPreco({ totalFinal: 1350, subtotalCustos: 1000, parametros })).toEqual({
      taxasImpostos: 200,
      margemLucro: 0,
      fundosInvestimentos: 150,
    });
  });

  it("versão antiga sem percentuais: a diferença aparece como margem", () => {
    expect(repartirPreco({ totalFinal: 1350, subtotalCustos: 1000, parametros: [] }).margemLucro).toBe(350);
  });
});
