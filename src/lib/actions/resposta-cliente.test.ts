import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/orcamento/cliente-link-publico", () => ({ clienteDoLinkPublico: vi.fn(async () => ({ rpc })) }));

const formulario = (campos: Record<string, string>) => {
  const dados = new FormData();
  for (const [campo, valor] of Object.entries(campos)) dados.set(campo, valor);
  return dados;
};
const responder = async (campos: Record<string, string>) =>
  (await import("./resposta-cliente")).responderPropostaPublica({ ok: false }, formulario(campos));

describe("responder à proposta pelo link", () => {
  beforeEach(() => {
    rpc.mockReset();
    revalidatePath.mockReset();
  });

  it("grava o pedido de ajuste e atualiza a página do cliente e a da equipe", async () => {
    rpc.mockResolvedValue({ data: { registrada: true, repetida: false, versao_id: 9 }, error: null });
    const estado = await responder({ token: "abc", tipo: "ajuste", nome: " Maria ", mensagem: " Mudar o prazo " });
    expect(rpc).toHaveBeenCalledWith("responder_orcamento_publico", { p_token: "abc", p_tipo: "ajuste", p_nome: "Maria", p_mensagem: "Mudar o prazo" });
    expect(estado).toEqual({ ok: true, message: "Pedido de ajuste enviado. A equipe foi avisada." });
    expect(revalidatePath).toHaveBeenCalledWith("/aprovar/abc");
    expect(revalidatePath).toHaveBeenCalledWith("/orcamento/final/9");
  });

  it("aceita a recusa sem motivo", async () => {
    rpc.mockResolvedValue({ data: { registrada: true, versao_id: 9 }, error: null });
    const estado = await responder({ token: "abc", tipo: "recusa", nome: "Maria", mensagem: "" });
    expect(rpc).toHaveBeenCalledWith("responder_orcamento_publico", expect.objectContaining({ p_tipo: "recusa", p_mensagem: undefined }));
    expect(estado).toEqual({ ok: true, message: "Resposta enviada. A equipe foi avisada." });
  });

  it("devolve o motivo em palavras e não perde o texto digitado", async () => {
    rpc.mockResolvedValue({ data: { registrada: false, motivo: "versao_nova" }, error: null });
    const estado = await responder({ token: "abc", tipo: "ajuste", nome: "Maria", mensagem: "x" });
    expect(estado).toEqual({ ok: false, message: "Existe uma versão mais nova desta proposta. Peça o link atualizado ao responsável." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("não chama o banco com tipo estranho nem sem link", async () => {
    expect((await responder({ token: "abc", tipo: "aprovar", nome: "Maria" })).ok).toBe(false);
    expect((await responder({ token: "", tipo: "ajuste", nome: "Maria", mensagem: "x" })).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("não mostra ao cliente o erro técnico do banco", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "permission denied for function" } });
    const estado = await responder({ token: "abc", tipo: "ajuste", nome: "Maria", mensagem: "x" });
    expect(estado).toEqual({ ok: false, message: "Não foi possível enviar agora. Tente de novo em instantes." });
  });
});
