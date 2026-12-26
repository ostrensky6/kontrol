/**
 * Diminui a foto no navegador antes de enviar: a câmera do celular gera
 * arquivos de vários MB e a leitura não ganha nada acima de 2.000 pixels.
 */
const LADO_MAXIMO = 2_000;
const JA_PEQUENA = 1_000_000;

export async function reduzirFoto(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith("image/")) return arquivo;
  try {
    const imagem = await createImageBitmap(arquivo);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
    if (escala === 1 && arquivo.size <= JA_PEQUENA) return arquivo;
    const tela = document.createElement("canvas");
    tela.width = Math.round(imagem.width * escala);
    tela.height = Math.round(imagem.height * escala);
    const desenho = tela.getContext("2d");
    if (!desenho) return arquivo;
    // JPEG não tem transparência: sem o fundo branco, ela vira preto
    desenho.fillStyle = "#fff";
    desenho.fillRect(0, 0, tela.width, tela.height);
    desenho.drawImage(imagem, 0, 0, tela.width, tela.height);
    const reduzida = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, "image/jpeg", 0.85));
    return reduzida ? new File([reduzida], "foto.jpg", { type: "image/jpeg" }) : arquivo;
  } catch {
    // formato que o navegador não abre (ex.: HEIC): o servidor explica o que aceita
    return arquivo;
  }
}
