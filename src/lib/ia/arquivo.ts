/** Arquivos que a IA lê: PDF ou foto. O tipo vem do conteúdo, nunca do nome. */
export const TIPOS_ARQUIVO_IA = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export type TipoArquivoIa = (typeof TIPOS_ARQUIVO_IA)[number];

export type ArquivoIa = { nome: string; tipo: TipoArquivoIa; dados: Uint8Array<ArrayBuffer> };

export const SO_PDF_OU_FOTO = "A leitura automática aceita PDF ou foto (JPG, PNG ou WebP). Preencha este à mão.";

const ascii = (dados: Uint8Array, inicio: number, fim: number) => String.fromCharCode(...dados.subarray(inicio, fim));

export function tipoDoArquivo(dados: Uint8Array): TipoArquivoIa | null {
  // o PDF pode ter alguns bytes antes do cabeçalho
  if (ascii(dados, 0, 1024).includes("%PDF-")) return "application/pdf";
  if (dados[0] === 0xff && dados[1] === 0xd8 && dados[2] === 0xff) return "image/jpeg";
  if (ascii(dados, 0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (ascii(dados, 0, 4) === "RIFF" && ascii(dados, 8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * Páginas do PDF, só para estimar o custo da leitura no DeepSeek (cobrada por
 * página). PDF que comprime o índice esconde a conta: nesse caso, uma página.
 */
export function paginasDoPdf(dados: Uint8Array): number {
  const conteudo = new TextDecoder("latin1").decode(dados);
  return Math.max(1, conteudo.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0);
}

/** Lê e confere o arquivo enviado. Null quando não é PDF nem foto. */
export async function arquivoParaIa(arquivo: Blob, nome: string): Promise<ArquivoIa | null> {
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = tipoDoArquivo(dados);
  return tipo ? { nome, tipo, dados } : null;
}
