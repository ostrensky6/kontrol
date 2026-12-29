import { describe, expect, it } from "vitest";
import type { Pendencia } from "@/components/dashboard/aguardando";
import { AVISOS_SEM_LEITURA, AVISOS_VAZIOS, juntarAvisos, type AvisosDoSino } from "./tipos";

const pendencia = { chave: "pedidos" } as unknown as Pendencia;
const antes: AvisosDoSino = {
  ...AVISOS_VAZIOS,
  pendencias: [pendencia],
  avisos: [{ id: 1, titulo: "Lote vencendo", corpo: null, href: null, criadoEm: "2026-12-29T12:00:00Z" }],
  naoLidos: 1,
};

describe("o sino depois de reler", () => {
  it("leitura que falhou guarda o que já estava na tela e se marca incompleta", () => {
    expect(juntarAvisos(antes, AVISOS_SEM_LEITURA)).toEqual({
      ...antes,
      pendenciasIncompletas: true,
      avisosIncompletos: true,
    });
  });

  it("leitura completa vale, mesmo vazia: a pessoa resolveu tudo", () => {
    expect(juntarAvisos(antes, AVISOS_VAZIOS)).toBe(AVISOS_VAZIOS);
  });

  it("os mesmos dados voltam como o mesmo objeto, para a primeira tela não ser refeita", () => {
    expect(juntarAvisos(antes, antes)).toBe(antes);
    expect(juntarAvisos(AVISOS_SEM_LEITURA, AVISOS_SEM_LEITURA)).toBe(AVISOS_SEM_LEITURA);
  });

  it("leitura pela metade não some com o que ela mesma trouxe", () => {
    const lidos: AvisosDoSino = { ...AVISOS_VAZIOS, pendencias: [pendencia, pendencia], pendenciasIncompletas: true };
    expect(juntarAvisos(antes, lidos)).toMatchObject({ pendencias: [pendencia, pendencia], pendenciasIncompletas: true, naoLidos: 0 });
  });
});
