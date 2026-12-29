import { describe, expect, it } from "vitest";

import { avisoDeLeitura, garantirLeitura, LeituraFalhouError } from "./conferir-leitura";

const ok = { data: [], error: null };
const fora = { data: null, error: { message: "canceling statement due to statement timeout", code: "57014" } };
const semLinha = { data: null, error: { message: "0 rows", code: "PGRST116" } };

describe("leitura que decide uma gravação", () => {
  it("não avisa quando todas responderam, mesmo sem linhas", () => {
    expect(avisoDeLeitura("o lote", ok, semLinha)).toBeNull();
    expect(() => garantirLeitura("o lote", ok, semLinha)).not.toThrow();
  });

  it("avisa em português, sem a mensagem técnica do banco", () => {
    expect(avisoDeLeitura("o lote", ok, fora)).toBe("Não foi possível ler o lote. Nada foi gravado: tente de novo.");
    expect(() => garantirLeitura("o lote", fora)).toThrow(LeituraFalhouError);
  });
});
