import { describe, expect, it } from "vitest";

import { aprovadaQueSeguraEmissao, rotuloAbrirVersao, versaoVigente } from "./versao-vigente";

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

// Rodada 3 de 30/12: com a proposta aprovada, a tela ainda oferecia "Emitir versão final" e
// só o banco recusava, depois do clique. A regra é a da emissão no banco (0126 e 0139).
describe("proposta aprovada segura a emissão de outra versão", () => {
  const aprovada = { id: 7, ...v("107/2026", "aprovado"), versao: 1 };

  it("sem proposta aprovada, nada segura a emissão", () => {
    expect(aprovadaQueSeguraEmissao([], null)).toBeNull();
    expect(aprovadaQueSeguraEmissao([{ id: 1, ...v("106/2026", "enviado"), versao: 1 }], null)).toBeNull();
    expect(aprovadaQueSeguraEmissao([{ id: 2, ...v("106/2026", "cancelado"), versao: 1 }], null)).toBeNull();
  });

  it("aprovada, ou já virada em projeto, sem reformulação aberta: segura", () => {
    expect(aprovadaQueSeguraEmissao([aprovada], null)).toMatchObject({ id: 7, numero: "107/2026" });
    expect(aprovadaQueSeguraEmissao([{ ...aprovada, status: "convertido_projeto" }], null)).toMatchObject({ id: 7 });
  });

  it("a reformulação aberta dessa mesma proposta libera a emissão", () => {
    expect(aprovadaQueSeguraEmissao([aprovada], 7)).toBeNull();
  });

  it("reformulação de outra versão não libera; com duas aprovadas vale a de maior versão", () => {
    expect(aprovadaQueSeguraEmissao([aprovada], 3)).toMatchObject({ id: 7 });
    const nova = { id: 9, ...v("107/2026-v2", "aprovado"), versao: 2 };
    expect(aprovadaQueSeguraEmissao([aprovada, nova], 7)).toMatchObject({ id: 9 });
    expect(aprovadaQueSeguraEmissao([nova, aprovada], 9)).toBeNull();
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
