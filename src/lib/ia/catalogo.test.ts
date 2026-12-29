import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { FUNCOES_IA, MODELOS, PROVEDORES, custoEmDolar, modeloDoProvedor, picoDeepSeek, problemaDaChave } from "./catalogo";

const FORA_DO_PICO = new Date("2026-12-23T15:00:00Z"); // quarta, meio-dia em Brasília
const NO_PICO = new Date("2026-12-23T02:00:00Z"); // terça, 23h em Brasília
const MILHAO = { entrada: 1_000_000, cache: 0, saida: 1_000_000 };

describe("custo estimado", () => {
  it("PDF no DeepSeek: soma a leitura, cobrada por página", () => {
    const tokens = { entrada: 0, cache: 0, saida: 0, paginas: 1000 };
    expect(custoEmDolar("deepseek", "deepseek-flash", tokens, FORA_DO_PICO)).toBeCloseTo(0.225);
    expect(custoEmDolar("openai", "gpt-6.2-sol", tokens, FORA_DO_PICO)).toBe(0);
  });

  it("DeepSeek dobra no horário de pico e não tem pico no fim de semana", () => {
    expect(custoEmDolar("deepseek", "deepseek-flash", MILHAO, FORA_DO_PICO)).toBeCloseTo(0.75, 6);
    expect(custoEmDolar("deepseek", "deepseek-flash", MILHAO, NO_PICO)).toBeCloseTo(1.5, 6);
    expect(picoDeepSeek(new Date("2026-12-26T02:00:00Z"))).toBe(false); // sábado
    expect(picoDeepSeek(new Date("2026-12-23T04:00:00Z"))).toBe(false); // fim do primeiro pico
    expect(picoDeepSeek(new Date("2026-12-23T09:59:00Z"))).toBe(true);
  });

  it("cobra a parte em cache pela tarifa menor", () => {
    const custo = custoEmDolar("anthropic", "claude-sonnet-5-6", { entrada: 1000, cache: 400, saida: 100 }, FORA_DO_PICO);
    expect(custo).toBeCloseTo((600 * 2 + 400 * 0.1 + 100 * 10) / 1_000_000, 12);
  });

  it("usa a tarifa longa na consulta inteira quando a entrada passa do limite", () => {
    const curta = custoEmDolar("anthropic", "claude-haiku-5-5", { entrada: 100_000, cache: 0, saida: 0 }, FORA_DO_PICO);
    const longa = custoEmDolar("anthropic", "claude-haiku-5-5", { entrada: 100_001, cache: 0, saida: 0 }, FORA_DO_PICO);
    expect(curta).toBeCloseTo(0.01, 6);
    expect(longa).toBeCloseTo(0.05, 4);
  });

  it("modelo fora da lista não inventa preço", () => {
    expect(custoEmDolar("openai", "outro", MILHAO, FORA_DO_PICO)).toBe(0);
    expect(modeloDoProvedor("openai", "deepseek-flash")).toBeNull();
  });
});

describe("chave colada", () => {
  const chave = "sk-" + "a".repeat(32);

  it("aceita a chave inteira e recusa vazia, curta ou com espaço", () => {
    expect(problemaDaChave("deepseek", chave)).toBeNull();
    expect(problemaDaChave("deepseek", "")).toMatch(/Cole a chave/);
    expect(problemaDaChave("deepseek", "sk-curta")).toMatch(/incompleta/);
    expect(problemaDaChave("deepseek", `${chave} ${chave}`)).toMatch(/espaços/);
  });

  it("não deixa a chave de um provedor ir para outro", () => {
    expect(problemaDaChave("deepseek", "sk-ant-" + "a".repeat(32))).toBe("Esta chave é da Anthropic. Cole na linha certa.");
    expect(problemaDaChave("anthropic", "sk-proj-" + "a".repeat(32))).toMatch(/da OpenAI/);
    expect(problemaDaChave("anthropic", "sk-ant-" + "a".repeat(32))).toBeNull();
  });
});

describe("o app e as migrations 0197 e 0199 falam das mesmas coisas", () => {
  const sql = ["0197_configuracoes_ia", "0199_novas_funcoes_ia"].map((nome) => readFileSync(`supabase/migrations/${nome}.sql`, "utf8")).join("\n");

  it("motores, modelos iniciais e funções", () => {
    for (const provedor of PROVEDORES) {
      const inicial = sql.match(new RegExp(`\\('${provedor}', '([^']+)'\\)`))?.[1];
      expect(modeloDoProvedor(provedor, inicial), provedor).not.toBeNull();
      expect(MODELOS[provedor].length).toBeGreaterThan(0);
    }
    for (const funcao of FUNCOES_IA) expect(sql).toMatch(new RegExp(`\\('${funcao.id}', (true|false)\\)`));
  });
});
