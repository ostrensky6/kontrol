import { describe, expect, it } from "vitest";
import { consultaCom, consultaSemResposta } from "@/lib/testing/consulta";
import { buscarIdentificadorAtivo, codigosBarrasPorInsumo, conflitosCodigos } from "./vinculos-codigo";

const banco = (consulta: never) => ({ from: () => consulta }) as never;
const linha = { id: 1, codigo: "7891234567895", codigo_normalizado: "7891234567895", entidade_tipo: "insumo", entidade_id: 9, formato: "codigo_barras" };

describe("códigos de barras com leitura que falha (auditoria de 29/12)", () => {
  it("não responde “código livre” nem “insumo sem códigos”", async () => {
    const fora = banco(consultaSemResposta());
    await expect(buscarIdentificadorAtivo(fora, linha.codigo)).rejects.toThrow(/tente de novo/);
    await expect(conflitosCodigos(fora, 3, [linha.codigo])).rejects.toThrow(/tente de novo/);
    // lista vazia aqui desativaria os códigos do insumo quando a pessoa salvasse o cadastro
    await expect(codigosBarrasPorInsumo(fora)).rejects.toThrow(/tente de novo/);
  });

  it("com resposta, segue como antes", async () => {
    await expect(buscarIdentificadorAtivo(banco(consultaCom({ data: [linha], error: null })), linha.codigo)).resolves.toMatchObject({ entidade_id: 9 });
    await expect(buscarIdentificadorAtivo(banco(consultaCom({ data: [], error: null })), linha.codigo)).resolves.toBeNull();
  });
});
