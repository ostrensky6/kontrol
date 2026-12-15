import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import {
  HISTORICAL_ROLE_RECONCILIATION,
  PERMISSOES,
  defaultPermissionsForRole,
  normalizePermissions,
  selectedPermissionsFromForm,
} from "./permissions";

describe("permissoes reconciliadas", () => {
  it("preserva capacidades granulares historicas no catalogo atual", () => {
    const keys = PERMISSOES.map((permissao) => permissao.key);

    expect(keys).toEqual(expect.arrayContaining([
      "analises.ver",
      "analises.editar",
      "estoque.lote.aceitar",
      "estoque.lote.gerir",
      "orcamento.parametros.editar",
      "planejamento.executar",
      "orcamentos.fundos",
      "orcamentos.modelos",
    ]));
  });

  it("gestão de acessos não é delegável por caixinha: fica só com o admin", () => {
    const keys = PERMISSOES.map((permissao) => permissao.key as string);
    expect(keys).not.toContain("usuarios.gerenciar");
    expect(keys).not.toContain("privilegios.gerenciar");
    expect(keys).not.toContain("backups.gerenciar");
  });

  it("padrões por papel reproduzem o acesso anterior à 0124", () => {
    expect(defaultPermissionsForRole("laboratorio")).toEqual(expect.arrayContaining([
      "recebimento.registrar",
      "planejamento.executar",
    ]));
    expect(defaultPermissionsForRole("laboratorio")).not.toContain("estoque.lote.aceitar");
    expect(defaultPermissionsForRole("coordenador")).toEqual(expect.arrayContaining([
      "orcamentos.cancelar",
      "compras.cancelar",
      "estoque.lote.gerir",
    ]));
    // D5 (dono, 28/09): sem gestor, o coordenador bloqueia e descarta lotes
    expect(defaultPermissionsForRole("coordenador")).toContain("estoque.descartar_bloquear");
  });

  it("documenta que o papel administrativo historico nao foi colapsado silenciosamente", () => {
    expect(HISTORICAL_ROLE_RECONCILIATION).toContainEqual(expect.objectContaining({
      historico: "administrativo",
      atual: "administrativo",
    }));
  });

  it("mantem admin como superconjunto de todas as permissoes", () => {
    expect(defaultPermissionsForRole("admin")).toEqual(PERMISSOES.map((permissao) => permissao.key));
    expect(Object.values(normalizePermissions("admin", {})).every(Boolean)).toBe(true);
  });

  it("nao reduz os defaults funcionais ja existentes", () => {
    expect(defaultPermissionsForRole("laboratorio")).toEqual(expect.arrayContaining([
      "orcamentos.visualizar",
      "orcamentos.criar_editar",
      "compras.solicitar",
      "estoque.movimentar",
    ]));
    expect(defaultPermissionsForRole("gestor")).toEqual(expect.arrayContaining([
      "orcamentos.cancelar",
      "estoque.descartar_bloquear",
      "auditoria.visualizar",
    ]));
  });

  it("salario dos tecnicos: configuravel nas telas e, por padrao, somente admin", () => {
    const salario = PERMISSOES.find((permissao) => permissao.key === "tecnicos.salario.ver");
    expect(salario).toMatchObject({ label: "Ver salário dos técnicos", modulo: "Cadastros" });

    expect(normalizePermissions("admin", {})["tecnicos.salario.ver"]).toBe(true);
    for (const papel of ["laboratorio", "coordenador", "gestor"]) {
      expect(defaultPermissionsForRole(papel)).not.toContain("tecnicos.salario.ver");
      expect(normalizePermissions(papel, {})["tecnicos.salario.ver"]).toBe(false);
    }
    // concessao individual (perfis.permissoes) prevalece sobre o padrao da categoria
    expect(normalizePermissions("laboratorio", { "tecnicos.salario.ver": true })["tecnicos.salario.ver"]).toBe(true);
  });

  it("valores de pessoal no orçamento: coordenador, gestor e admin por padrão; técnico não", () => {
    const pessoal = PERMISSOES.find((permissao) => permissao.key === "orcamentos.pessoal");
    expect(pessoal).toMatchObject({ label: "Valores de pessoal no orçamento", modulo: "Orçamentos" });

    for (const papel of ["coordenador", "gestor", "admin"]) {
      expect(normalizePermissions(papel, {})["orcamentos.pessoal"]).toBe(true);
    }
    expect(defaultPermissionsForRole("laboratorio")).not.toContain("orcamentos.pessoal");
    expect(normalizePermissions("laboratorio", {})["orcamentos.pessoal"]).toBe(false);
    // o administrador pode tirar de um coordenador específico
    expect(normalizePermissions("coordenador", { "orcamentos.pessoal": false })["orcamentos.pessoal"]).toBe(false);
  });

  it("forca permissoes completas para formulario de admin", () => {
    const formData = new FormData();
    formData.append("permissoes", "analises.ver");

    expect(Object.values(selectedPermissionsFromForm(formData, "admin")).every(Boolean)).toBe(true);
  });

  it("distingue zero permissoes explicitas de formulario sem sentinel", () => {
    const explicitamenteVazio = new FormData();
    explicitamenteVazio.set("permissoes_presentes", "1");
    const semFormularioExplicito = new FormData();

    expect(
      Object.values(selectedPermissionsFromForm(explicitamenteVazio, "laboratorio")).every(
        (enabled) => enabled === false,
      ),
    ).toBe(true);
    expect(selectedPermissionsFromForm(semFormularioExplicito, "laboratorio")).toMatchObject(
      normalizePermissions("laboratorio", {}),
    );
    expect(Object.values(selectedPermissionsFromForm(explicitamenteVazio, "admin")).every(Boolean)).toBe(true);
  });
});

describe("seis funções (06/11/2026, migration 0146)", () => {
  it("as funções de hoje (0196): Solicitante, Administrativo, os dois Coordenadores, Supervisor e Administrador", async () => {
    const { PAPEIS } = await import("./permissions");
    expect(PAPEIS.map((papel) => papel.label)).toEqual([
      "Solicitante",
      "Administrativo",
      "Coordenador de projeto",
      "Coordenador de campo / laboratório",
      "Supervisor",
      "Administrador",
    ]);
    for (const saiu of ["tecnico", "compra", "cadastro", "gestor"]) {
      expect(PAPEIS.map((papel) => papel.value)).not.toContain(saiu);
    }
  });

  it("Laboratório herda exatamente o padrão do antigo Técnico, que segue como apelido", () => {
    expect(defaultPermissionsForRole("tecnico")).toEqual(defaultPermissionsForRole("laboratorio"));
  });

  it("nível: Solicitante = Administrativo < coordenadores < Supervisor < Administrador; chaves antigas mantêm o nível", async () => {
    const { nivelPapel, papelAlcanca } = await import("./permissions");
    expect(nivelPapel("laboratorio")).toBe(nivelPapel("administrativo"));
    expect(nivelPapel("tecnico")).toBe(nivelPapel("laboratorio"));
    expect(nivelPapel("compra")).toBe(nivelPapel("laboratorio"));
    expect(nivelPapel("cadastro")).toBe(nivelPapel("laboratorio"));
    expect(nivelPapel("laboratorio")).toBeLessThan(nivelPapel("coordenador"));
    expect(nivelPapel("coordenador_area")).toBe(nivelPapel("coordenador"));
    expect(nivelPapel("coordenador")).toBeLessThan(nivelPapel("gestor"));
    expect(nivelPapel("gestor")).toBeLessThan(nivelPapel("supervisor"));
    expect(nivelPapel("supervisor")).toBeLessThan(nivelPapel("admin"));
    expect(papelAlcanca("supervisor", "gestor")).toBe(true);
    expect(papelAlcanca("coordenador", "gestor")).toBe(false);
    expect(papelAlcanca("supervisor", "admin")).toBe(false);
    expect(nivelPapel("inventado")).toBe(-1);
    expect(papelAlcanca("administrativo", "coordenador")).toBe(false);
    expect(papelAlcanca("inventado", "laboratorio")).toBe(false);
  });

  it("disputa de reserva: decidem Coordenador de projeto, Supervisor e Administrador (0178)", async () => {
    const { PAPEIS, PAPEIS_DECIDEM_DISPUTA_RESERVA, decideDisputaReserva, papelAlcanca } = await import("./permissions");
    const decidem = PAPEIS.map((papel) => papel.value).filter((papel) => decideDisputaReserva(papel));
    expect(decidem).toEqual(["coordenador", "supervisor", "admin"]);
    // Não é nível: o Gestor está acima do Coordenador e mesmo assim não decide.
    expect(papelAlcanca("gestor", "coordenador")).toBe(true);
    expect(decideDisputaReserva("gestor")).toBe(false);
    for (const papel of ["laboratorio", "compra", "cadastro", "tecnico", "inventado", "", null, undefined]) {
      expect(decideDisputaReserva(papel)).toBe(false);
    }
    // A tela e o banco usam a mesma lista.
    const { readFileSync } = await import("node:fs");
    const sql = readFileSync("supabase/migrations/0178_disputa_reservas_sem_gestor.sql", "utf8");
    const lista = /current_papel\(\) in \(([^)]*)\)/.exec(sql)?.[1] ?? "";
    const noBanco = [...lista.matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort();
    expect(noBanco).toEqual([...PAPEIS_DECIDEM_DISPUTA_RESERVA].sort());
  });

  it("quem estava numa função que saiu recebe o padrão da função para onde foi (0196)", () => {
    expect(defaultPermissionsForRole("compra")).toEqual(defaultPermissionsForRole("administrativo"));
    expect(defaultPermissionsForRole("cadastro")).toEqual(defaultPermissionsForRole("administrativo"));
    expect(defaultPermissionsForRole("gestor")).toEqual(defaultPermissionsForRole("supervisor"));
  });

  it("Coordenador de campo / laboratório: a operação do Coordenador de projeto, sem orçamentos, projetos e compras", () => {
    const area = new Set(defaultPermissionsForRole("coordenador_area"));
    for (const chave of ["pedido.aprovar", "planejamento.editar", "estoque.lote.gerir", "estoque.descartar_bloquear", "analises.editar", "insumos.editar"] as const) {
      expect(area.has(chave), chave).toBe(true);
    }
    for (const chave of ["projetos.editar", "orcamentos.emitir", "orcamentos.cancelar", "orcamentos.pessoal", "compras.aprovar", "compras.cancelar", "tecnicos.salario.ver"] as const) {
      expect(area.has(chave), chave).toBe(false);
    }
    for (const chave of area) expect(defaultPermissionsForRole("coordenador"), chave).toContain(chave);
  });

  it("a migration 0196 guarda backup e não apaga tabela, coluna, RLS nem trigger", () => {
    const sql = readFileSync("supabase/migrations/0196_funcoes_solicitante_coordenadores.sql", "utf8");
    const semComentarios = sql.replace(/--.*$/gm, "");
    expect(semComentarios).not.toMatch(/drop\s+(table|column|policy|trigger|schema)/i);
    expect(semComentarios).not.toMatch(/\btruncate\b|disable\s+row\s+level/i);
    expect(semComentarios).toContain("create table kontrol_private.backup_0196_perfis");
    expect(semComentarios).toContain("caixinha(s) mudariam de valor na troca de função");
    // a categoria nova tira do Coordenador de projeto as mesmas caixinhas que o app
    for (const chave of ["projetos.editar", "orcamentos.emitir", "orcamentos.cancelar", "orcamentos.pessoal", "compras.aprovar", "compras.cancelar"]) {
      expect(semComentarios).toContain("'" + chave + "', false");
    }
  });
});

describe("Administrativo (13/11/2026, migration 0180)", () => {
  it("é uma função própria, diferente do Administrador do sistema", async () => {
    const { PAPEIS, nivelPapel, papelAlcanca } = await import("./permissions");
    expect(PAPEIS.find((papel) => papel.value === "administrativo")?.label).toBe("Administrativo");
    expect(nivelPapel("administrativo")).toBe(nivelPapel("laboratorio"));
    expect(papelAlcanca("administrativo", "coordenador")).toBe(false);
  });

  it("nasce com compras, financeiro e planejamento, sem administrar o sistema", () => {
    const padrao = defaultPermissionsForRole("administrativo");
    for (const chave of ["pedido.aprovar", "compras.aprovar", "planejamento.editar", "orcamentos.fundos", "custeio.ver", "tecnicos.salario.ver"]) {
      expect(padrao).toContain(chave);
    }
    for (const chave of ["usuarios.gerenciar", "privilegios.gerenciar", "backups.gerenciar", "estoque.movimentar"]) {
      expect(padrao).not.toContain(chave);
    }
  });

  it("a lista do código é a da migration 0180 mais a permissão da urgência (0183)", () => {
    const sql = readFileSync("supabase/migrations/0180_funcao_administrativo_remover_usuario.sql", "utf8");
    const bloco = sql.slice(sql.indexOf("from unnest(array["), sql.indexOf("]::text[]) as k"));
    const da0180 = [...bloco.matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]);
    // 0183: "Definir urgência do pedido" entra marcada só para o Administrativo
    const sql0183 = readFileSync("supabase/migrations/0183_urgencia_definida_por_permissao.sql", "utf8");
    expect(sql0183).toMatch(/\|\| '\{"pedido\.urgencia": true\}'::jsonb\s+where papel = 'administrativo'/);
    expect([...da0180, "pedido.urgencia"].sort()).toEqual([...defaultPermissionsForRole("administrativo")].sort());
  });

  it("definir a urgência do pedido é só do Administrativo (e do Administrador, que tem tudo)", async () => {
    const { PERMISSOES } = await import("./permissions");
    expect(PERMISSOES.find((p) => p.key === "pedido.urgencia")?.label).toBe("Definir urgência do pedido");
    for (const papel of ["laboratorio", "coordenador", "coordenador_area", "supervisor"] as const) {
      expect(defaultPermissionsForRole(papel), papel).not.toContain("pedido.urgencia");
    }
    expect(defaultPermissionsForRole("administrativo")).toContain("pedido.urgencia");
    expect(defaultPermissionsForRole("admin")).toContain("pedido.urgencia");
  });
});

describe("Conduzir a compra inteira (24/11/2026, migration 0184)", () => {
  it("a 0184 deu à função Compra todas as caixinhas de Compras", () => {
    const sql = readFileSync("supabase/migrations/0184_conduzir_compra_inteira.sql", "utf8");
    const bloco = sql.slice(sql.indexOf("from unnest(array["), sql.indexOf("]::text[]) as k"));
    const da0184 = [...bloco.matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]);
    const deCompras = PERMISSOES.filter((p) => p.modulo === "Compras").map((p) => p.key);
    expect([...da0184].sort()).toEqual([...deCompras].sort());
  });

  it("desde a 0196 (Compra saiu) nenhuma função nasce conduzindo a compra inteira; o Administrador tem tudo", () => {
    expect(PERMISSOES.find((p) => p.key === "compras.conduzir")?.label).toBe("Conduzir a compra inteira");
    for (const papel of ["laboratorio", "administrativo", "coordenador", "coordenador_area", "supervisor"] as const) {
      expect(defaultPermissionsForRole(papel), papel).not.toContain("compras.conduzir");
    }
    expect(defaultPermissionsForRole("admin")).toContain("compras.conduzir");
  });
});
