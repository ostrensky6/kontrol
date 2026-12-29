import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Guarda da auditoria de 29/12 (item 1): fora das páginas (que têm a guarda
 * delas em src/app/leitura-guarda.test.ts), consulta cujo erro ninguém lê vira
 * lista vazia, zero ou gravação errada.
 *
 * Em ações, bibliotecas, componentes e rotas, toda consulta precisa de um destes:
 *  - estar dentro de `leitura.de("rótulo", consulta)`;
 *  - ter o `error` lido (`{ data, error }` ou `x.error`);
 *  - passar por `avisoDeLeitura(...)` ou `garantirLeitura(...)`;
 *  - devolver a resposta inteira para quem chamou;
 *  - levar, nas linhas acima, `leitura-sem-aviso: <motivo>`.
 *
 * O que ainda não foi revisto está contado em FALTAM, por arquivo. O número só
 * pode diminuir: arquivo novo começa em zero.
 */
const SRC = fileURLToPath(new URL("../../", import.meta.url));
const MARCA = "leitura-sem-aviso:";
const GRAVACOES = new Set(["insert", "update", "delete", "upsert"]);

const FALTAM: Record<string, number> = {
  // perfil da pessoa: sem ele o app já nega tudo; falta dizer que foi a leitura
  "app/layout.tsx": 1,
  "lib/auth/roles.ts": 1,
  // previsão do insumo: a tela mostra "sem dado", sem dizer a causa
  "lib/estoque/consumo-mensal.ts": 2,
  // nome de quem coordena o laboratório
  "lib/pedido/areas.ts": 1,
  // leitura por IA
  "lib/actions/leitura-orcamento.ts": 1,
  "lib/ia/servidor.ts": 1,
};

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return nome === "testing" ? [] : arquivos(caminho);
    const fora = /\.test\.tsx?$|^page\.tsx$|^database\.types\.ts$/.test(nome);
    return /\.tsx?$/.test(nome) && !fora ? [caminho] : [];
  });
}

/** Linhas das consultas cujo erro ninguém lê. */
export function leiturasSemConferencia(texto: string, nome = "a.tsx"): string[] {
  if (!/\.(from|rpc)\(/.test(texto)) return [];
  const sf = ts.createSourceFile(nome, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const linhas = texto.split("\n");
  const achadas: string[] = [];

  const conferido = (alvo: ts.BindingName | undefined) => {
    if (!alvo) return false;
    if (ts.isObjectBindingPattern(alvo)) {
      return alvo.elements.some((el) => (el.propertyName ?? el.name).getText() === "error");
    }
    if (!ts.isIdentifier(alvo)) return false;
    return (
      new RegExp(`\\b${alvo.text}\\??\\.error\\b`).test(texto) ||
      new RegExp(`(avisoDeLeitura|garantirLeitura|exigirFonte)\\([^;]*\\b${alvo.text}\\b`).test(texto) ||
      // conferidas em grupo: `[a, b].some((r) => r.error)` ou `leituras.some((r) => r.error)`
      new RegExp(`(\\[[^\\];]*\\b${alvo.text}\\b[^\\];]*\\]|\\b${alvo.text})\\s*\\.(some|map|find)\\([^;]*\\??\\.error`).test(texto)
    );
  };

  /** Quem recebe a resposta: o nome da variável, "devolve" ou ninguém. */
  const destino = (n: ts.Node): ts.BindingName | "devolve" | undefined => {
    let atual = n;
    for (let p = atual.parent; p; atual = p, p = p.parent) {
      if (ts.isReturnStatement(p)) return "devolve";
      if (ts.isVariableDeclaration(p)) return p.name;
      if (ts.isArrayLiteralExpression(p)) {
        const indice = p.elements.indexOf(atual as ts.Expression);
        const chamada = p.parent;
        const declaracao = ts.isCallExpression(chamada) && ts.isAwaitExpression(chamada.parent) ? chamada.parent.parent : null;
        if (!declaracao || !ts.isVariableDeclaration(declaracao)) return undefined;
        if (!ts.isArrayBindingPattern(declaracao.name)) return declaracao.name;
        const el = declaracao.name.elements[indice];
        return el && ts.isBindingElement(el) ? el.name : undefined;
      }
      if (ts.isArrowFunction(p) && !ts.isCallExpression(p.parent)) return "devolve";
      const atravessa =
        ts.isParenthesizedExpression(p) ||
        ts.isAsExpression(p) ||
        ts.isNonNullExpression(p) ||
        ts.isAwaitExpression(p) ||
        ts.isConditionalExpression(p) ||
        ts.isArrowFunction(p) ||
        (ts.isCallExpression(p) && /lerTudo|lerEmLotes|blocos/.test(p.expression.getText()));
      if (!atravessa) return undefined;
    }
    return undefined;
  };

  const acompanhada = (n: ts.Node) => {
    for (let p = n.parent; p; p = p.parent) {
      // contar() do resumo semanal lança quando a leitura falha
      if (ts.isCallExpression(p) && /^(leitura\w*\.de|contar)$/.test(p.expression.getText())) return true;
    }
    return false;
  };

  const visita = (n: ts.Node) => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ["from", "rpc"].includes(n.expression.name.text) &&
      !/^(Array|Object|Buffer)$|storage$/.test(n.expression.expression.getText())
    ) {
      let topo: ts.Node = n;
      const metodos: string[] = [];
      while (
        topo.parent &&
        (ts.isPropertyAccessExpression(topo.parent) ||
          (ts.isCallExpression(topo.parent) && topo.parent.expression === topo))
      ) {
        if (ts.isPropertyAccessExpression(topo.parent)) metodos.push(topo.parent.name.text);
        topo = topo.parent;
      }
      if (!metodos.some((m) => GRAVACOES.has(m))) {
        const alvo = destino(topo);
        const linha = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const acima = linhas.slice(Math.max(0, linha - 5), linha).join("\n");
        if (alvo !== "devolve" && !acompanhada(n) && !acima.includes(MARCA) && !conferido(alvo)) {
          achadas.push(`${linha}: ${n.getText().replace(/\s+/g, " ").slice(0, 60)}`);
        }
      }
    }
    ts.forEachChild(n, visita);
  };
  visita(sf);
  return achadas;
}

describe("guarda: leitura sem conferência fora das páginas", () => {
  const achadas = Object.fromEntries(
    arquivos(SRC)
      .map((caminho): [string, string[]] => [
        relative(SRC, caminho).replaceAll("\\", "/"),
        leiturasSemConferencia(readFileSync(caminho, "utf8"), caminho),
      ])
      .filter(([, linhas]) => linhas.length > 0),
  );

  it("nenhum arquivo ganha leitura sem conferência", () => {
    const amais = Object.entries(achadas)
      .filter(([arquivo, linhas]) => linhas.length > (FALTAM[arquivo] ?? 0))
      .map(([arquivo, linhas]) => `${arquivo} (até ${FALTAM[arquivo] ?? 0}):\n  ${linhas.join("\n  ")}`);
    expect(amais.join("\n")).toBe("");
  });

  it("a conta só diminui: quem corrigiu baixa o número em FALTAM", () => {
    const folga = Object.entries(FALTAM)
      .filter(([arquivo, limite]) => (achadas[arquivo]?.length ?? 0) < limite)
      .map(([arquivo]) => `${arquivo}: agora são ${achadas[arquivo]?.length ?? 0}`);
    expect(folga).toEqual([]);
  });

  it("reconhece a leitura solta e aceita as formas conferidas", () => {
    const acao = (corpo: string) => leiturasSemConferencia(`export async function a() {\n${corpo}\n}`);

    expect(acao('const { data } = await db.from("x").select("*");')).toHaveLength(1);
    expect(acao('const [{ data: a }] = await Promise.all([db.from("x").select("*")]);')).toHaveLength(1);
    expect(acao('const r = await db.from("x").select("*");\nusar(r.data);')).toHaveLength(1);

    expect(acao('const { data, error } = await db.from("x").select("*");')).toEqual([]);
    expect(acao('const r = await db.from("x").select("*");\nif (r.error) throw r.error;')).toEqual([]);
    expect(acao('const r = await db.from("x").select("*");\ngarantirLeitura("o lote", r);')).toEqual([]);
    expect(acao('const [r] = await Promise.all([db.from("x").select("*")]);\nconst m = avisoDeLeitura("o lote", r);')).toEqual([]);
    expect(acao('const [a, b] = await Promise.all([db.from("x").select("*"), db.from("y").select("*")]);\nif ([a, b].some((r) => r.error)) parar();')).toEqual([]);
    expect(acao('const { data } = await leitura.de("x", db.from("x").select("*"));')).toEqual([]);
    expect(acao('return db.from("x").select("*");')).toEqual([]);
    expect(acao('// leitura-sem-aviso: só enfeita\nconst { data } = await db.from("x").select("*");')).toEqual([]);

    // gravação, arquivo guardado e Array.from não são leitura do banco
    expect(acao('await db.from("x").insert({ a: 1 });\nArray.from(b);\ndb.storage.from("c").remove([]);')).toEqual([]);
  });
});
