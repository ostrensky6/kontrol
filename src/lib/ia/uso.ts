import { APP_LOCALE, hojeIso, inicioDoDiaIso } from "@/lib/formatters";

/** Uma linha de `ia_uso` (0197), como o quadro de uso lê. */
export type LinhaUso = {
  usuario_id: string | null;
  funcao: string;
  provedor: string;
  ok: boolean;
  custo_brl: number | string | null;
};

export type GrupoUso = { chave: string; consultas: number; falhas: number; reais: number };

export type ResumoUso = {
  consultas: number;
  falhas: number;
  reais: number;
  porFuncao: GrupoUso[];
  porMotor: GrupoUso[];
  porPessoa: GrupoUso[];
};

function agrupar(linhas: LinhaUso[], chaveDe: (linha: LinhaUso) => string): GrupoUso[] {
  const grupos = new Map<string, GrupoUso>();
  for (const linha of linhas) {
    const chave = chaveDe(linha);
    const grupo = grupos.get(chave) ?? { chave, consultas: 0, falhas: 0, reais: 0 };
    grupo.consultas += 1;
    if (!linha.ok) grupo.falhas += 1;
    grupo.reais += Number(linha.custo_brl ?? 0);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.reais - a.reais || b.consultas - a.consultas || a.chave.localeCompare(b.chave));
}

export function resumirUso(linhas: LinhaUso[]): ResumoUso {
  const porMotor = agrupar(linhas, (linha) => linha.provedor);
  return {
    consultas: linhas.length,
    falhas: linhas.filter((linha) => !linha.ok).length,
    reais: porMotor.reduce((soma, grupo) => soma + grupo.reais, 0),
    porFuncao: agrupar(linhas, (linha) => linha.funcao),
    porMotor,
    porPessoa: agrupar(linhas, (linha) => linha.usuario_id ?? ""),
  };
}

export type MesUso = { valor: string; rotulo: string };

/** Os últimos 12 meses, do atual para trás ("2026-12" → "dezembro de 2026"). */
export function mesesDeUso(agora: Date = new Date()): MesUso[] {
  const [ano, mes] = hojeIso(agora).split("-").map(Number);
  const nome = new Intl.DateTimeFormat(APP_LOCALE, { timeZone: "UTC", month: "long", year: "numeric" });
  return Array.from({ length: 12 }, (_, i) => {
    const data = new Date(Date.UTC(ano, mes - 1 - i, 1));
    return { valor: data.toISOString().slice(0, 7), rotulo: nome.format(data) };
  });
}

/** Começo e fim (exclusivo) do mês no fuso do laboratório. Mês inválido vira o atual. */
export function periodoDoMes(valor: string | undefined, agora: Date = new Date()): { mes: MesUso; de: string; ate: string } {
  const meses = mesesDeUso(agora);
  const mes = meses.find((item) => item.valor === valor) ?? meses[0];
  const [ano, numero] = mes.valor.split("-").map(Number);
  const seguinte = new Date(Date.UTC(ano, numero, 1)).toISOString().slice(0, 10);
  return { mes, de: inicioDoDiaIso(`${mes.valor}-01`)!, ate: inicioDoDiaIso(seguinte)! };
}

/** Gasto pequeno não pode aparecer como R$ 0,00: abaixo de 1 real mostra 4 casas. */
export function formatarGasto(reais: number): string {
  if (reais > 0 && reais < 0.0001) return `menos de ${formatarGasto(0.0001)}`;
  const casas = reais > 0 && reais < 1 ? 4 : 2;
  return new Intl.NumberFormat(APP_LOCALE, {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(reais);
}

