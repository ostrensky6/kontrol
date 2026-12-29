import { describe, expect, it } from "vitest";
import { comRetorno } from "./com-retorno";

describe("retorno das ações de formulário", () => {
  it("devolve a mensagem de sucesso quando nada foi recusado", async () => {
    expect(await comRetorno(async () => {}, "Salvo.")).toEqual({ ok: true, message: "Salvo." });
  });

  it("mostra o motivo escrito em português em vez de derrubar a tela", async () => {
    const retorno = await comRetorno(async () => { throw new Error("Selecione um equipamento."); });
    expect(retorno).toEqual({ ok: false, message: "Selecione um equipamento." });
  });

  it("não mostra texto técnico do banco", async () => {
    const retorno = await comRetorno(async () => { throw new Error('null value in column "nome" violates not-null constraint'); });
    expect(retorno.ok).toBe(false);
    expect(retorno.message).not.toMatch(/column|violates/);
  });

  it("deixa passar o redirecionamento do Next", async () => {
    const redirecionar = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/orcamento;307;" });
    await expect(comRetorno(async () => { throw redirecionar; })).rejects.toBe(redirecionar);
  });
});
