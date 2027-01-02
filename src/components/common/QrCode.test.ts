import {
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { gerarUrlCurtaKontrol } from "@/lib/scanner/urls";
import { QrCode } from "./QrCode";

const PRODUCAO = "https://kontrol-atgc.vercel.app";

const desenhar = (value: string) => renderToStaticMarkup(createElement(QrCode, { value, label: "QR" }));

/** Lê a etiqueta desenhada com a mesma biblioteca do leitor do Kontrol. */
function lerEtiqueta(html: string): string {
  const modulos = Number(html.match(/viewBox="0 0 (\d+) /)![1]);
  const escala = 4;
  const lado = modulos * escala;
  const pixels = new Uint8ClampedArray(lado * lado).fill(255);
  for (const [, x, y] of html.matchAll(/<rect x="(\d+)" y="(\d+)" width="1"/g)) {
    for (let linha = 0; linha < escala; linha += 1) {
      const inicio = (Number(y) * escala + linha) * lado + Number(x) * escala;
      pixels.fill(0, inicio, inicio + escala);
    }
  }
  const imagem = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, lado, lado)));
  return new QRCodeReader().decode(imagem, new Map([[DecodeHintType.TRY_HARDER, true]])).getText();
}

describe("QrCode", () => {
  it("renderiza um SVG com o nome da etiqueta", () => {
    const html = desenhar("/s/lote/123");
    expect(html).toContain("<svg");
    expect(html).toContain("aria-label=\"QR\"");
  });

  it.each([
    ["caminho curto", "/s/lote/123"],
    ["lote em produção", gerarUrlCurtaKontrol("lote", 9999, PRODUCAO)],
    // 02/01/2027: 56 bytes passavam do limite de 53 e derrubavam a ficha do bem
    ["equipamento em produção", gerarUrlCurtaKontrol("equipamento_unidade", 73, PRODUCAO)],
    ["equipamento com número grande", gerarUrlCurtaKontrol("equipamento_unidade", 9_999_999, PRODUCAO)],
  ])("o leitor lê de volta o endereço: %s", (_, url) => {
    expect(lerEtiqueta(desenhar(url))).toBe(url);
  });

  it.each([1, 53, 54, 78, 79, 106])("lê de volta um texto de %i bytes", (tamanho) => {
    const texto = "k".repeat(tamanho);
    expect(lerEtiqueta(desenhar(texto))).toBe(texto);
  });

  it("texto que não cabe vira aviso no lugar do QR, sem derrubar a tela", () => {
    const html = desenhar("k".repeat(107));
    expect(html).toContain("QR indisponível");
    expect(html).not.toContain("<svg");
  });
});
