import { describe, expect, it } from "vitest";

import { rotuloAbrirVersao, versaoVigente } from "./versao-vigente";

const HOJE = "2026-12-30";
const v = (numero: string, status: string, valido_ate: string | null = "2027-01-29") => ({ numero, status, valido_ate });

// Auditoria de 30/12: a etapa Proposta final só reconhecia a situação "emitido". Enviada,
// aprovada, recusada ou vencida, o selo voltava a "Pronta para emitir" e o botão sumia.
describe("versão que vale hoje para o orçamento", () => {
  it("sem versão nenhuma não há o que abrir", () => {
    expect(versaoVigente([], HOJE)).toBeNull();
  });

  it("a emitida e a enviada dentro da validade valem, cada uma com a sua situação", () => {
    expect(versaoVigente([v("106/2026", "emitido")], HOJE)).toMatchObject({ situacao: "emitida", versao: { numero: "106/2026" } });
    expect(versaoVigente([v("106/2026", "enviado")], HOJE)).toMatchObject({ situacao: "enviada" });
    expect(versaoVigente([v("106/2026-v2", "alterado_reenviado"), v("106/2026", "substituido")], HOJE)).toMatchObject({
      situacao: "enviada",
      versao: { numero: "106/2026-v2" },
    });
  });

  it("a aprovada vale mesmo com versões antigas substituídas", () => {
    expect(versaoVigente([v("107/2026-v2", "aprovado"), v("107/2026", "substituido")], HOJE)).toMatchObject({
      situacao: "aprovada",
      versao: { numero: "107/2026-v2" },
    });
    expect(versaoVigente([v("107/2026", "convertido_projeto")], HOJE)).toMatchObject({ situacao: "aprovada" });
  });

  it("reformulação esperando o cliente aparece antes da aprovada que ela pode substituir", () => {
    expect(versaoVigente([v("107/2026-v2", "enviado"), v("107/2026", "aprovado")], HOJE)).toMatchObject({
      situacao: "enviada",
      versao: { numero: "107/2026-v2" },
    });
  });

  // Os testes de tela mostraram: quando a lista chega da mais antiga para a mais nova, a
  // proposta antiga (enviada) passava na frente da versão que acabou de ser emitida.
  it("não depende da ordem em que as versões chegam: a de maior versão vem primeiro", () => {
    const antiga = { ...v("106/2026", "enviado"), versao: 1 };
    const nova = { ...v("106/2026-v2", "emitido"), versao: 2 };
    expect(versaoVigente([antiga, nova], HOJE)).toMatchObject({ situacao: "emitida", versao: { numero: "106/2026-v2" } });
    expect(versaoVigente([nova, antiga], HOJE)).toMatchObject({ situacao: "emitida", versao: { numero: "106/2026-v2" } });
    // a mais nova cancelada não deixa a antiga vencida reaparecer
    const cancelada = { ...v("110/2026-v2", "cancelado"), versao: 2 };
    const vencida = { ...v("110/2026", "vencido", "2026-11-01"), versao: 1 };
    expect(versaoVigente([vencida, cancelada], HOJE)).toBeNull();
  });

  it("validade passada vira vencida, sem esperar a rotina da noite", () => {
    expect(versaoVigente([v("108/2026", "enviado", "2026-12-29")], HOJE)).toMatchObject({ situacao: "vencida" });
    expect(versaoVigente([v("108/2026", "vencido", "2026-12-01")], HOJE)).toMatchObject({ situacao: "vencida" });
  });

  it("a recusada pelo cliente continua à vista", () => {
    expect(versaoVigente([v("109/2026", "recusado")], HOJE)).toMatchObject({ situacao: "recusada" });
    expect(versaoVigente([v("109/2026", "rejeitado")], HOJE)).toMatchObject({ situacao: "recusada" });
  });

  it("cancelada ou substituída por último: nenhuma proposta vale", () => {
    expect(versaoVigente([v("110/2026", "cancelado")], HOJE)).toBeNull();
    expect(versaoVigente([v("110/2026-v2", "cancelado"), v("110/2026", "vencido", "2026-11-01")], HOJE)).toBeNull();
  });
});

describe("texto do botão que abre a versão", () => {
  it("emitida e enviada abrem como 'versão emitida'; as outras dizem a situação", () => {
    expect(rotuloAbrirVersao("emitida", "106/2026")).toBe("Abrir versão emitida (106/2026)");
    expect(rotuloAbrirVersao("enviada", "106/2026")).toBe("Abrir versão emitida (106/2026)");
    expect(rotuloAbrirVersao("aprovada", "106/2026")).toBe("Abrir versão aprovada (106/2026)");
    expect(rotuloAbrirVersao("recusada", "106/2026")).toBe("Abrir versão recusada (106/2026)");
    expect(rotuloAbrirVersao("vencida", "106/2026")).toBe("Abrir versão vencida (106/2026)");
  });
});
