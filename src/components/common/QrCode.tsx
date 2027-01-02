import { cn } from "@/lib/utils";

/**
 * Tamanhos de QR (correção L, um bloco só). O texto usa o menor em que cabe:
 * os curtos seguem no 3, e o endereço de um equipamento em produção
 * (https://kontrol-atgc.vercel.app/s/equipamento_unidade/73, 56 bytes) vai no 4.
 */
const VERSOES = [
  { versao: 3, dados: 55, correcao: 15, alinhamento: 22 },
  { versao: 4, dados: 80, correcao: 20, alinhamento: 26 },
  { versao: 5, dados: 108, correcao: 26, alinhamento: 30 },
] as const;
type Versao = (typeof VERSOES)[number];

/** o cabeçalho do QR (modo e comprimento) ocupa 2 bytes */
const BYTES_CABECALHO = 2;

type Cell = boolean | null;

type QrCodeProps = {
  value: string;
  label?: string;
  size?: number;
  className?: string;
};

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function reedSolomonDivisor(degree: number): number[] {
  const result = Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;

  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }

  return result;
}

function reedSolomonRemainder(data: number[], divisor: number[]): number[] {
  const result = Array<number>(divisor.length).fill(0);

  for (const value of data) {
    const factor = value ^ result.shift()!;
    result.push(0);
    for (let i = 0; i < result.length; i += 1) {
      result[i] ^= gfMultiply(divisor[i], factor);
    }
  }

  return result;
}

function appendBits(bits: number[], value: number, length: number) {
  for (let i = length - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function escolherVersao(bytes: number[]): Versao | null {
  return VERSOES.find((v) => bytes.length <= v.dados - BYTES_CABECALHO) ?? null;
}

function encodeData(bytes: number[], dataCodewords: number): number[] {
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, 8);
  for (const byte of bytes) appendBits(bits, byte, 8);

  const capacityBits = dataCodewords * 8;
  appendBits(bits, 0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(Number.parseInt(bits.slice(i, i + 8).join(""), 2));
  }
  for (let pad = 0xec; data.length < dataCodewords; pad ^= 0xec ^ 0x11) {
    data.push(pad);
  }

  return data;
}

function drawFinder(modules: Cell[][], reserved: boolean[][], x: number, y: number) {
  const size = modules.length;
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || xx >= size || yy < 0 || yy >= size) continue;

      const inFinder = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      const black =
        inFinder &&
        (dx === 0 ||
          dx === 6 ||
          dy === 0 ||
          dy === 6 ||
          (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
      modules[yy][xx] = black;
      reserved[yy][xx] = true;
    }
  }
}

function drawAlignment(modules: Cell[][], reserved: boolean[][], cx: number, cy: number) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const xx = cx + dx;
      const yy = cy + dy;
      modules[yy][xx] = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
      reserved[yy][xx] = true;
    }
  }
}

function bchFormatBits(errorCorrectionAndMask: number): number {
  let data = errorCorrectionAndMask << 10;
  const generator = 0x537;
  for (let i = 14; i >= 10; i -= 1) {
    if (((data >>> i) & 1) !== 0) data ^= generator << (i - 10);
  }
  return ((errorCorrectionAndMask << 10) | data) ^ 0x5412;
}

function getBit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

/**
 * As duas cópias do formato (correção e máscara). Atenção ao eixo: os bits 0 a 7
 * descem pela coluna 8 e os demais seguem pela linha 8. Trocados, o leitor não
 * acha a máscara e a etiqueta não é lida.
 */
function drawFormatBits(modules: Cell[][], reserved: boolean[][]) {
  const size = modules.length;
  const bits = bchFormatBits((0b01 << 3) | 0);

  for (let i = 0; i <= 5; i += 1) modules[i][8] = getBit(bits, i);
  modules[7][8] = getBit(bits, 6);
  modules[8][8] = getBit(bits, 7);
  modules[8][7] = getBit(bits, 8);
  for (let i = 9; i < 15; i += 1) modules[8][14 - i] = getBit(bits, i);

  for (let i = 0; i < 8; i += 1) modules[8][size - 1 - i] = getBit(bits, i);
  for (let i = 8; i < 15; i += 1) modules[size - 15 + i][8] = getBit(bits, i);
  // módulo sempre preto, ao lado da segunda cópia
  modules[size - 8][8] = true;

  for (let i = 0; i <= 8; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 1; i <= 8; i += 1) {
    reserved[8][size - i] = true;
    reserved[size - i][8] = true;
  }
}

/** `null` quando o texto não cabe no maior tamanho. */
function createQrMatrix(value: string): boolean[][] | null {
  const bytes = Array.from(new TextEncoder().encode(value));
  const versao = escolherVersao(bytes);
  if (!versao) return null;

  const size = versao.versao * 4 + 17;
  const modules = Array.from({ length: size }, () => Array<Cell>(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  drawFinder(modules, reserved, 0, 0);
  drawFinder(modules, reserved, size - 7, 0);
  drawFinder(modules, reserved, 0, size - 7);
  drawAlignment(modules, reserved, versao.alinhamento, versao.alinhamento);

  for (let i = 8; i < size - 8; i += 1) {
    const black = i % 2 === 0;
    modules[6][i] = black;
    modules[i][6] = black;
    reserved[6][i] = true;
    reserved[i][6] = true;
  }

  drawFormatBits(modules, reserved);

  const data = encodeData(bytes, versao.dados);
  const ecc = reedSolomonRemainder(data, reedSolomonDivisor(versao.correcao));
  const codewords = [...data, ...ecc];
  const bits = codewords.flatMap((byte) =>
    Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1),
  );

  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let vert = 0; vert < size; vert += 1) {
      const y = upward ? size - 1 - vert : vert;
      for (let dx = 0; dx < 2; dx += 1) {
        const x = right - dx;
        if (reserved[y][x]) continue;
        const raw = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
        modules[y][x] = raw !== ((x + y) % 2 === 0);
        bitIndex += 1;
      }
    }
    upward = !upward;
  }

  return modules.map((row) => row.map(Boolean));
}

export function QrCode({ value, label, size = 124, className }: QrCodeProps) {
  const matrix = createQrMatrix(value);
  // o QR é um detalhe da ficha: sem ele, o resto da tela continua de pé
  if (!matrix) {
    return (
      <span
        role="img"
        aria-label={`${label ?? "QR"}: endereço longo demais`}
        style={{ width: size, height: size }}
        className={cn("flex items-center justify-center p-2 text-center text-xs text-muted-foreground", className)}
      >
        QR indisponível
      </span>
    );
  }
  const quiet = 4;
  const viewBoxSize = matrix.length + quiet * 2;
  const cells: React.ReactNode[] = [];

  matrix.forEach((row, y) => {
    row.forEach((black, x) => {
      if (!black) return;
      cells.push(
        <rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1} height={1} />,
      );
    });
  });

  return (
    <svg
      role="img"
      aria-label={label ?? value}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="white" />
      <g fill="black">{cells}</g>
    </svg>
  );
}
