import { describe, expect, it } from "vitest";

import { registrosSemAprovacao } from "./outros-registros";

const evento = (id: number, de: string | null, para: string, criado_em: string, observacao: string | null = null) => ({
  id,
  de_status: de,
  para_status: para,
  usuario: "rafaela@example.com",
  observacao,
  criado_em,
});
const aprovacao = (de: string | null, para: string, criado_em: string) => ({ status_origem: de, status_destino: para, criado_em });

/** Ajuste 5 de 02/12/2026: a Linha do tempo saiu; o que só ela mostrava fica em "Outros registros". */
describe("registros do pedido que não repetem as aprovações e decisões", () => {
  it("o exemplo do relatório: envio, laboratório, financeiro e cotação já estão no quadro; sobra o registro do pedido", () => {
    const eventos = [
      evento(5, "aguardando_cotacao", "aguardando_conferencia", "2026-12-01T19:10:00Z"),
      evento(4, "aguardando_financeiro", "aguardando_projeto", "2026-12-01T19:05:00Z"),
      evento(3, "aguardando_area", "aguardando_financeiro", "2026-12-01T19:02:00Z"),
      evento(2, "rascunho", "aguardando_area", "2026-12-01T19:00:01Z"),
      evento(1, null, "rascunho", "2026-12-01T19:00:00Z", "Pedido registrado."),
    ];
    const aprovacoes = [
      aprovacao("aguardando_cotacao", "aguardando_conferencia", "2026-12-01T19:10:00Z"),
      aprovacao("aguardando_financeiro", "aguardando_projeto", "2026-12-01T19:05:00Z"),
      aprovacao("aguardando_area", "aguardando_financeiro", "2026-12-01T19:02:00Z"),
      aprovacao("rascunho", "aguardando_area", "2026-12-01T19:00:01Z"),
    ];
    expect(registrosSemAprovacao(eventos, aprovacoes).map((e) => e.id)).toEqual([1]);
  });

  it("urgência, passagem pelo ciclo e estorno de chegada não têm decisão: continuam à vista, do mais recente para o mais antigo", () => {
    const eventos = [
      evento(7, "aprovado_para_compra", "aprovado_para_compra", "2026-12-02T10:00:00Z", "Urgência definida como Alta: reagente acabou."),
      evento(8, "compra_fechada", "compra_fechada", "2026-12-03T10:00:00Z", "Recebimento estornado."),
    ];
    expect(registrosSemAprovacao(eventos, []).map((e) => e.id)).toEqual([8, 7]);
  });

  it("cada decisão cobre um evento só, e o evento gravado pela tela logo depois ainda conta como o mesmo", () => {
    const eventos = [
      // cancelamento: a decisão é gravada pelo banco e o evento pela tela, segundos depois
      evento(3, "aguardando_area", "cancelado", "2026-12-01T12:00:08Z", "Pedido duplicado"),
      // duas mudanças de situação iguais; só uma tem decisão
      evento(2, "compra_fechada", "compra_fechada", "2026-12-01T11:00:30Z", "Entrega confirmada."),
      evento(1, "compra_fechada", "compra_fechada", "2026-12-01T11:00:00Z", "Urgência definida como Alta."),
    ];
    const aprovacoes = [
      aprovacao("aguardando_area", "cancelado", "2026-12-01T12:00:00Z"),
      aprovacao("compra_fechada", "compra_fechada", "2026-12-01T11:00:30Z"),
    ];
    expect(registrosSemAprovacao(eventos, aprovacoes).map((e) => e.id)).toEqual([1]);
  });

  it("a mesma passagem em outro dia não é a mesma decisão", () => {
    const eventos = [evento(1, "rascunho", "aguardando_area", "2026-12-05T09:00:00Z")];
    expect(registrosSemAprovacao(eventos, [aprovacao("rascunho", "aguardando_area", "2026-12-01T09:00:00Z")])).toHaveLength(1);
  });
});
