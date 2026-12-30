import { describe, expect, it } from "vitest";

import { formatDate, formatPeriodo, instanteDigitadoIso } from "./formatters";

describe("formatDate", () => {
  it("mostra datas de calendário sem voltar um dia no fuso de São Paulo", () => {
    expect(formatDate("2026-10-25")).toBe("25/10/2026");
    expect(formatDate("2026-01-01")).toBe("01/01/2026");
  });

  it("converte instantes para o fuso de São Paulo", () => {
    expect(formatDate("2026-10-25T02:00:00Z")).toBe("24/10/2026");
    expect(formatDate("2026-10-25T15:00:00Z")).toBe("25/10/2026");
  });

  it("trata vazios e inválidos", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("")).toBe("—");
    expect(formatDate("não é data")).toBe("—");
  });
});

describe("formatPeriodo", () => {
  it("abrevia o início quando o período cabe no mesmo ano", () => {
    expect(formatPeriodo("2026-06-22", "2026-06-30")).toBe("22/06 a 30/06/2026");
  });

  it("mostra o ano nas duas pontas quando o período vira o ano", () => {
    expect(formatPeriodo("2026-12-22", "2027-01-05")).toBe("22/12/2026 a 05/01/2027");
  });

  it("mostra só a data que existe e nunca o formato do banco", () => {
    expect(formatPeriodo("2026-06-22", null)).toBe("22/06/2026");
    expect(formatPeriodo(null, "2026-06-30")).toBe("30/06/2026");
    expect(formatPeriodo(null, null)).toBe("—");
    expect(formatPeriodo("2026-06-22", "2026-06-22")).toBe("22/06/2026");
  });
});

describe("instanteDigitadoIso", () => {
  it("lê a data e hora no relógio de Brasília, qualquer que seja o fuso do servidor", () => {
    expect(instanteDigitadoIso("2026-12-30T08:00")).toBe("2026-12-30T11:00:00.000Z");
    // 22h em Brasília já é o dia seguinte em UTC
    expect(instanteDigitadoIso("2026-12-30T22:15")).toBe("2026-12-31T01:15:00.000Z");
  });

  it("recusa data que não existe e texto fora do formato", () => {
    expect(instanteDigitadoIso("2026-02-31T08:00")).toBeNull();
    expect(instanteDigitadoIso("2026-12-30T25:00")).toBeNull();
    expect(instanteDigitadoIso("30/12/2026 08:00")).toBeNull();
  });
});
