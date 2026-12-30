import { describe, expect, it } from "vitest";

import { contarPropostasComOCliente, funilDeOrcamentos, HREF_PROPOSTAS_COM_O_CLIENTE } from "./orcamentos-inicio";

const HOJE = "2026-12-30";

// Auditoria de 30/12: o Início contava custos de laboratório pela situação crua do banco.
// "Enviado" ali é revisão concluída, e o número aparecia como proposta enviada ao cliente.
describe("Propostas com o cliente", () => {
  it("conta a proposta emitida, a enviada e a reenviada que ainda valem", () => {
    expect(
      contarPropostasComOCliente(
        [
          { status: "emitido", valido_ate: "2027-01-10" },
          { status: "enviado", valido_ate: "2026-12-30" },
          { status: "alterado_reenviado", valido_ate: null },
        ],
        HOJE,
      ),
    ).toBe(3);
  });

  it("não conta a vencida, a decidida, a substituída nem a cancelada", () => {
    expect(
      contarPropostasComOCliente(
        [
          { status: "enviado", valido_ate: "2026-12-29" },
          { status: "vencido", valido_ate: "2026-12-01" },
          { status: "aprovado", valido_ate: "2027-01-10" },
          { status: "recusado", valido_ate: "2027-01-10" },
          { status: "substituido", valido_ate: "2027-01-10" },
          { status: "cancelado", valido_ate: "2027-01-10" },
        ],
        HOJE,
      ),
    ).toBe(0);
  });

  it("o número abre o Histórico já filtrado pelo que espera o cliente", () => {
    expect(HREF_PROPOSTAS_COM_O_CLIENTE).toBe("/orcamento/historico?status=aguardando");
  });
});

describe("Funil de orçamentos do Início", () => {
  const funil = (args: Partial<Parameters<typeof funilDeOrcamentos>[0]>) =>
    Object.fromEntries(
      funilDeOrcamentos({ orcamentos: [], versoes: [], laboratorio: [], projetos: [], hoje: HOJE, ...args }).map((f) => [f.status, f.total]),
    );

  it("conta um orçamento por fase, pela mesma regra da lista de Orçamentos", () => {
    expect(
      funil({
        orcamentos: [
          { id: 1, status: "nova" }, // só custos em rascunho
          { id: 2, status: "em_analise" }, // custos de laboratório com a revisão concluída
          { id: 3, status: "orcada" }, // proposta com o cliente
          { id: 4, status: "orcada" }, // proposta aprovada
          { id: 5, status: "orcada" }, // proposta recusada
          { id: 6, status: "orcada" }, // proposta vencida continua entre as emitidas
          { id: 7, status: "nova" }, // sem nada ainda
        ],
        laboratorio: [
          { demanda_id: 1, status: "rascunho", status_operacional: "preenchido" },
          { demanda_id: 2, status: "enviado", status_operacional: "revisado" },
          { demanda_id: 3, status: "enviado", status_operacional: "revisado" },
        ],
        projetos: [{ demanda_id: 4, status: "enviado" }],
        versoes: [
          { demanda_id: 3, status: "enviado", valido_ate: "2027-01-10" },
          { demanda_id: 4, status: "aprovado", valido_ate: "2027-01-10" },
          { demanda_id: 5, status: "recusado", valido_ate: "2027-01-10" },
          { demanda_id: 6, status: "emitido", valido_ate: "2026-12-01" },
        ],
      }),
    ).toEqual({ Elaboração: 2, Revisão: 1, Emitidas: 2, Aprovadas: 1, Recusadas: 1 });
  });

  it("custos de laboratório com revisão concluída não viram proposta enviada", () => {
    const resultado = funil({
      orcamentos: [{ id: 1, status: "em_analise" }],
      laboratorio: [{ demanda_id: 1, status: "enviado", status_operacional: "revisado" }],
    });
    expect(resultado.Emitidas).toBe(0);
    expect(resultado.Revisão).toBe(1);
  });

  it("orçamento cancelado fica fora do funil; custos sem orçamento também", () => {
    expect(
      funil({
        orcamentos: [{ id: 1, status: "cancelada" }],
        laboratorio: [{ demanda_id: null, status: "enviado", status_operacional: "revisado" }],
        versoes: [{ demanda_id: 1, status: "aprovado", valido_ate: "2027-01-10" }],
      }),
    ).toEqual({ Elaboração: 0, Revisão: 0, Emitidas: 0, Aprovadas: 0, Recusadas: 0 });
  });
});
