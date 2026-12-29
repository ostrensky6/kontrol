import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  COLUNAS_BEM,
  CAMPOS_BEM,
  FICHA_VAZIA,
  FILTRO_OUTRAS,
  FILTRO_VAZIO,
  camposFaltantes,
  chaveCodigoParecido,
  duplicidadesPossiveis,
  donoDoCodigo,
  fichaDoBem,
  filtrarBens,
  indiceDuplicidade,
  lerFiltrosBens,
  linhaDoBanco,
  padronizarProprietario,
  resolverEquipamento,
  resolverLocal,
  resolverProjeto,
  resolverRegime,
  resumirBens,
  rotuloSituacao,
  validarFicha,
  valoresEmUso,
  type BemPatrimonial,
  type FichaBem,
} from "@/lib/equipamentos/bens";

const HOJE = "2026-12-29";

function bem(parcial: Partial<BemPatrimonial>): BemPatrimonial {
  return {
    id: 1, codigo_patrimonio: null, bem: null, proprietario: null, proprietario_tipo: null, regime_uso: null, tipo_bem: null,
    responsavel_guarda: null, origem_recursos: null, data_aquisicao: null, nota_fiscal_aquisicao: null, projeto_id: null, projeto: null,
    local_id: null, local_uso: null, inicio_uso: null, valor_referencia: null, garantia_ate: null, vida_util_meses: null, valor_residual: null,
    evidencia: null, equipamento_id: null, numero_serie: null, fabricante: null, modelo: null, status_operacional: "operacional", ativo: true,
    observacoes: null, cadastro_completo: false, ...parcial,
  };
}

const COMPLETA: FichaBem = {
  ...FICHA_VAZIA,
  codigo_patrimonio: "PAT-1",
  bem: "Centrífuga",
  patrimonio_de: "UFPR",
  projeto_id: 1,
  local_uso: "Galpão",
  inicio_uso: "2025-02-01",
  evidencia: "Termo 1",
};

const campos = (erros: { campo: string }[]) => erros.map((erro) => erro.campo);

describe("campos da planilha padrão", () => {
  it("são os 17 pedidos, na ordem, com os 7 obrigatórios", () => {
    expect(CAMPOS_BEM.map((campo) => campo.rotulo)).toEqual([
      "Código patrimonial", "Bem (descrição)", "Proprietário", "Regime de uso", "Tipo do bem", "Responsável pela guarda",
      "Origem dos recursos", "Data de aquisição", "Nota fiscal de aquisição", "Projeto", "Local de uso", "Início do uso",
      "Valor de referência (R$)", "Garantia até", "Vida útil em meses", "Valor residual (R$)", "Evidência ou protocolo",
    ]);
    expect(CAMPOS_BEM.filter((campo) => campo.obrigatorio).map((campo) => campo.rotulo)).toEqual([
      "Código patrimonial", "Bem (descrição)", "Proprietário", "Projeto", "Local de uso", "Início do uso", "Evidência ou protocolo",
    ]);
  });
});

describe("proprietário padronizado", () => {
  it("ATGC e UFPR têm uma grafia só", () => {
    for (const texto of ["atgc", " ATGC ", "ATGC Genética Ambiental Ltda.", "atgc genetica ambiental"]) {
      expect(padronizarProprietario(texto)).toEqual({ valor: "ATGC" });
    }
    for (const texto of ["ufpr", "Universidade Federal do Paraná", "UFPR - Universidade Federal do Paraná"]) {
      expect(padronizarProprietario(texto)).toEqual({ valor: "UFPR" });
    }
  });

  it("outra instituição guarda o nome, com a grafia já usada", () => {
    expect(padronizarProprietario("Instituto  Exemplo")).toEqual({ valor: "Instituto Exemplo" });
    expect(padronizarProprietario("INSTITUTO EXEMPLO", ["Instituto Exemplo"])).toEqual({ valor: "Instituto Exemplo" });
    // nome já usado no Kontrol continua valendo
    expect(padronizarProprietario("Márcio")).toEqual({ valor: "Márcio" });
  });

  it("“outra instituição” sem o nome é erro, e nome que contém UFPR só avisa", () => {
    expect(padronizarProprietario("Outra instituição").erro).toMatch(/escreva o nome/);
    expect(padronizarProprietario("Terceiros").valor).toBeNull();
    const parecido = padronizarProprietario("Grupo X / UFPR");
    expect(parecido.valor).toBe("Grupo X / UFPR");
    expect(parecido.aviso).toMatch(/escreva só UFPR/);
    expect(padronizarProprietario("  ")).toEqual({ valor: null });
  });
});

describe("regime, projeto, local e catálogo", () => {
  const projetos = [{ id: 1, nome: "Projeto Rio" }, { id: 2, nome: "Monitoramento" }, { id: 3, nome: "monitoramento" }];

  it("regime aceita o rótulo e as variações comuns", () => {
    expect(resolverRegime("Próprio da ATGC").regime).toBe("proprio_atgc");
    expect(resolverRegime("de terceiros").regime).toBe("terceiro");
    expect(resolverRegime("comodato").regime).toBe("comodato");
    expect(resolverRegime("").regime).toBeNull();
    expect(resolverRegime("alugado").erro).toMatch(/Próprio da ATGC, Comodato/);
  });

  it("projeto precisa existir; nome repetido pede o número", () => {
    expect(resolverProjeto("projeto RIO", projetos).projeto_id).toBe(1);
    expect(resolverProjeto("Monitoramento", projetos).erro).toMatch(/2 projetos com o nome.*nº 2.*nº 3/);
    expect(resolverProjeto("Monitoramento (nº 2)", projetos).projeto_id).toBe(2);
    expect(resolverProjeto("Projeto", projetos).erro).toMatch(/Seria “Projeto Rio”/);
    expect(resolverProjeto("Inexistente", projetos).erro).toMatch(/não está nos projetos/);
  });

  it("local cadastrado vira ligação; o resto fica escrito", () => {
    const locais = [{ id: 5, nome: "Sala 1" }, { id: 6, nome: "Freezer" }, { id: 7, nome: "Freezer" }];
    expect(resolverLocal("sala 1", locais)).toEqual({ local_id: 5, local_uso: "Sala 1" });
    expect(resolverLocal("Freezer", locais)).toEqual({ local_id: null, local_uso: "Freezer" });
    expect(resolverLocal("Galpão", locais)).toEqual({ local_id: null, local_uso: "Galpão" });
  });

  it("liga ao catálogo só quando o nome é igual e único", () => {
    const equipamentos = [{ id: 1, nome: "Centrífuga" }, { id: 2, nome: "Balança" }, { id: 3, nome: "balança" }];
    expect(resolverEquipamento("centrifuga", equipamentos)).toBe(1);
    expect(resolverEquipamento("Balança", equipamentos)).toBeNull();
    expect(resolverEquipamento("Mesa", equipamentos)).toBeNull();
  });
});

describe("validação da ficha", () => {
  it("ficha completa passa; vazia cobra os 7 obrigatórios", () => {
    expect(validarFicha(COMPLETA, { hoje: HOJE })).toEqual({ erros: [], avisos: [], faltam: [] });
    expect(campos(validarFicha(FICHA_VAZIA, { hoje: HOJE }).erros)).toEqual([
      "codigo_patrimonio", "bem", "patrimonio_de", "projeto", "local_uso", "inicio_uso", "evidencia",
    ]);
  });

  it("só a importação aceita bem novo sem projeto", () => {
    const ficha: FichaBem = { ...COMPLETA, projeto_id: null };
    expect(campos(validarFicha(ficha, { hoje: HOJE }).erros)).toEqual(["projeto"]);
    const importada = validarFicha(ficha, { hoje: HOJE, semProjeto: true });
    expect(importada.erros).toEqual([]);
    expect(importada.faltam.map((campo) => campo.chave)).toEqual(["projeto"]);
    // quem já tinha projeto não o perde
    expect(campos(validarFicha(ficha, { hoje: HOJE, anterior: COMPLETA, semProjeto: true }).erros)).toEqual(["projeto"]);
  });

  it("bem antigo incompleto pode ser completado aos poucos, sem apagar o que já tinha", () => {
    const anterior: FichaBem = { ...FICHA_VAZIA, codigo_patrimonio: "PAT-1", bem: "Centrífuga" };
    const parcial = validarFicha({ ...anterior, patrimonio_de: "ATGC" }, { hoje: HOJE, anterior });
    expect(parcial.erros).toEqual([]);
    expect(parcial.faltam.map((campo) => campo.chave)).toEqual(["projeto", "local_uso", "inicio_uso", "evidencia"]);
    expect(campos(validarFicha({ ...anterior, codigo_patrimonio: null }, { hoje: HOJE, anterior }).erros)).toEqual(["codigo_patrimonio"]);
    expect(campos(validarFicha({ ...anterior, bem: null }, { hoje: HOJE, anterior }).erros)).toEqual(["bem"]);
  });

  it("recusa datas, valores e vida útil fora da regra", () => {
    const erros = (parcial: Partial<FichaBem>) => campos(validarFicha({ ...COMPLETA, ...parcial }, { hoje: HOJE }).erros);
    expect(erros({ inicio_uso: "2027-01-01" })).toEqual(["inicio_uso"]);
    expect(erros({ data_aquisicao: "2027-01-01", inicio_uso: "2026-01-01" })).toContain("data_aquisicao");
    expect(erros({ data_aquisicao: "2025-03-01" })).toEqual(["inicio_uso"]);
    expect(erros({ data_aquisicao: "2025-01-01", garantia_ate: "2024-12-31" })).toEqual(["garantia_ate"]);
    expect(erros({ vida_util_meses: 1.5 })).toEqual(["vida_util_meses"]);
    expect(erros({ vida_util_meses: 1201 })).toEqual(["vida_util_meses"]);
    expect(erros({ custo_aquisicao: 100, valor_residual: 101 })).toEqual(["valor_residual"]);
    expect(erros({ custo_aquisicao: -1 })).toEqual(["custo_aquisicao"]);
    expect(erros({ evidencia: "a".repeat(501) })).toEqual(["evidencia"]);
    expect(erros({ custo_aquisicao: 100, valor_residual: 100, vida_util_meses: 120, garantia_ate: "2030-01-01" })).toEqual([]);
  });

  it("avisa quando o regime não combina com o dono", () => {
    expect(validarFicha({ ...COMPLETA, regime_uso: "proprio_atgc" }, { hoje: HOJE }).avisos).toHaveLength(1);
    expect(validarFicha({ ...COMPLETA, patrimonio_de: "ATGC", regime_uso: "comodato" }, { hoje: HOJE }).avisos).toHaveLength(1);
    expect(validarFicha({ ...COMPLETA, regime_uso: "comodato" }, { hoje: HOJE }).avisos).toEqual([]);
  });
});

describe("duplicidade", () => {
  const base = [
    bem({ id: 1, codigo_patrimonio: "PAT-0001", bem: "Centrífuga", numero_serie: "SN 1234" }),
    bem({ id: 2, codigo_patrimonio: "PAT-0002", bem: "Mesa", nota_fiscal_aquisicao: "NF 10" }),
  ];
  const indice = indiceDuplicidade(base);

  it("o mesmo código, com outra caixa, é do bem que já existe", () => {
    expect(donoDoCodigo("pat-0001", indice)?.id).toBe(1);
    expect(donoDoCodigo("PAT-0001", indice, 1)).toBeNull();
    expect(donoDoCodigo("PAT-0009", indice)).toBeNull();
  });

  it("código parecido, mesma série e mesma nota só avisam", () => {
    expect(chaveCodigoParecido("PAT-0001")).toBe(chaveCodigoParecido("pat 1"));
    expect(chaveCodigoParecido("PAT-0010")).not.toBe(chaveCodigoParecido("PAT-0001"));
    expect(duplicidadesPossiveis({ ...COMPLETA, codigo_patrimonio: "PAT 1" }, indice)[0]).toMatch(/parecido com PAT-0001 \(Centrífuga\)/);
    expect(duplicidadesPossiveis({ ...COMPLETA, codigo_patrimonio: "X", numero_serie: "sn-1234" }, indice)[0]).toMatch(/mesmo número de série/);
    expect(duplicidadesPossiveis({ ...COMPLETA, codigo_patrimonio: "X", bem: "mesa", nota_fiscal_aquisicao: "NF 10" }, indice)[0]).toMatch(/mesma nota fiscal/);
    expect(duplicidadesPossiveis(COMPLETA, indice, 1)).toEqual([]);
    // "s/n" não identifica aparelho
    expect(duplicidadesPossiveis({ ...COMPLETA, codigo_patrimonio: "X", numero_serie: "S/N" }, indiceDuplicidade([bem({ id: 3, numero_serie: "s/n" })]))).toEqual([]);
  });
});

describe("gravação, filtros e resumo", () => {
  it("nome igual ao do catálogo não é copiado, e local cadastrado dispensa o texto", () => {
    const linha = linhaDoBanco({ ...COMPLETA, local_id: 4, local_uso: "Sala" }, { id: 9, nome: "centrífuga" });
    expect(linha).toMatchObject({ equipamento_id: 9, descricao: null, local_id: 4, local_uso: null });
    expect(linhaDoBanco(COMPLETA, null)).toMatchObject({ equipamento_id: null, descricao: "Centrífuga", local_id: null, local_uso: "Galpão" });
  });

  const base = [
    bem({ id: 1, codigo_patrimonio: "PAT-1", bem: "Centrífuga", proprietario: "ATGC", proprietario_tipo: "atgc", projeto_id: 1, projeto: "Rio", local_uso: "Sala 1", responsavel_guarda: "Ana", valor_referencia: "100.50", cadastro_completo: true }),
    bem({ id: 2, codigo_patrimonio: "PAT-2", bem: "Barco", proprietario: "UFPR", proprietario_tipo: "ufpr", projeto_id: 2, projeto: "Mar", local_uso: "Marina", responsavel_guarda: "ANA" }),
    bem({ id: 3, bem: "Mesa", proprietario: "Instituto Exemplo", proprietario_tipo: "outra", valor_referencia: 10 }),
    bem({ id: 4, bem: "Balança" }),
  ];
  const ids = (filtros: Parameters<typeof filtrarBens>[1]) => filtrarBens(base, filtros).map((item) => item.id);

  it("filtra por proprietário, projeto, local, guarda, cadastro e busca", () => {
    expect(ids({})).toEqual([1, 2, 3, 4]);
    expect(ids({ proprietario: "UFPR" })).toEqual([2]);
    expect(ids({ proprietario: FILTRO_OUTRAS })).toEqual([3]);
    expect(ids({ proprietario: FILTRO_VAZIO })).toEqual([4]);
    expect(ids({ projeto: "1" })).toEqual([1]);
    expect(ids({ projeto: FILTRO_VAZIO })).toEqual([3, 4]);
    expect(ids({ local: "marina" })).toEqual([2]);
    expect(ids({ guarda: "Ana" })).toEqual([1, 2]);
    expect(ids({ guarda: "Ana", proprietario: "ATGC" })).toEqual([1]);
    expect(ids({ cadastro: "incompleto" })).toEqual([2, 3, 4]);
    expect(ids({ cadastro: "completo" })).toEqual([1]);
    expect(ids({ q: "centrifuga pat" })).toEqual([1]);
  });

  it("lê os filtros do endereço e resume a base", () => {
    expect(lerFiltrosBens({ q: ["  barco "], projeto: "2", outro: "x", local: "" })).toEqual({ q: "barco", projeto: "2" });
    expect(resumirBens(base)).toEqual({ total: 4, atgc: 1, ufpr: 1, outras: 1, semDono: 1, incompletos: 3, valor: 110.5 });
    expect(valoresEmUso(["Ana", "ANA", null, " ", "Bia"])).toEqual(["Ana", "Bia"]);
  });

  it("a ficha do bem cadastrado volta com números e diz o que falta", () => {
    const ficha = fichaDoBem(base[0]);
    expect(ficha.custo_aquisicao).toBe(100.5);
    expect(camposFaltantes(ficha).map((campo) => campo.chave)).toEqual(["inicio_uso", "evidencia"]);
    expect(rotuloSituacao("operacional", false)).toBe("Inativo");
    expect(rotuloSituacao("descartado", false)).toBe("Descartado");
  });
});

describe("leitura da base", () => {
  it("toda coluna que a tela lê existe na view da migration 0200", () => {
    const sql = readFileSync("supabase/migrations/0200_patrimonio_bens.sql", "utf8").replaceAll("\r\n", "\n");
    const corpo = sql.slice(sql.indexOf("create view public.v_patrimonio_bens"), sql.indexOf("from public.equipamento_unidades u\n"));
    // nome de cada coluna: "u.x," ou "... as x,"
    const colunas = new Set([...corpo.matchAll(/^ {2}(?:u\.(\w+)|.*\bas (\w+)),?$/gm)].map((achado) => achado[1] ?? achado[2]));
    expect(COLUNAS_BEM.split(", ").filter((coluna) => !colunas.has(coluna))).toEqual([]);
  });
});
