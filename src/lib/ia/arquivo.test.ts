import { describe, expect, it } from "vitest";
import { arquivoParaIa, paginasDoPdf, tipoDoArquivo } from "./arquivo";

const bytes = (...partes: (string | number[])[]) =>
  new Uint8Array(partes.flatMap((parte) => (typeof parte === "string" ? [...parte].map((c) => c.charCodeAt(0)) : parte)));

describe("arquivo para a IA", () => {
  it("reconhece pelo conteúdo", () => {
    expect(tipoDoArquivo(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(tipoDoArquivo(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoDoArquivo(bytes([0x89], "PNG\r\n", [0x1a, 0x0a]))).toBe("image/png");
    expect(tipoDoArquivo(bytes("RIFF", [0, 0, 0, 0], "WEBP"))).toBe("image/webp");
    expect(tipoDoArquivo(bytes("PK", [3, 4]))).toBeNull();
    expect(tipoDoArquivo(bytes())).toBeNull();
  });

  it("planilha com nome de PDF é recusada", async () => {
    expect(await arquivoParaIa(new Blob([bytes("PK", [3, 4])], { type: "application/pdf" }), "orcamento.pdf")).toBeNull();
  });

  it("conta as páginas; na dúvida, uma", () => {
    expect(paginasDoPdf(bytes("<< /Type /Pages /Count 2 >> << /Type /Page >> <</Type/Page/Parent 1 0 R>>"))).toBe(2);
    expect(paginasDoPdf(bytes("%PDF-1.7 comprimido"))).toBe(1);
  });
});
