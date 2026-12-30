import Link from "next/link";
import { formatDate, formatPercent } from "@/lib/formatters";

/**
 * Peças do painel de Projetos que não precisam de gráfico: número em destaque,
 * barra de andamento e linha do tempo (com a régua dos meses e a marca de hoje).
 */

export function NumeroDestaque({
  rotulo,
  valor,
  detalhe,
  ajuda,
  cor,
  testId,
}: {
  rotulo: string;
  valor: string;
  detalhe?: React.ReactNode;
  ajuda?: React.ReactNode;
  /** cor da série que o número representa nos gráficos */
  cor?: string;
  testId?: string;
}) {
  return (
    <div data-testid={testId} className="min-w-0 rounded-lg border border-border bg-card p-3 shadow-sm sm:p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {cor && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: cor }} />}
        {rotulo}
        {ajuda}
      </p>
      <p className="mt-1 truncate text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">{valor}</p>
      {detalhe && <div className="mt-0.5 text-xs text-muted-foreground">{detalhe}</div>}
    </div>
  );
}

/**
 * Barra de andamento de 0 a 100% (passa de 100% vira alerta). `null` mostra
 * "sem dados" em vez de inventar um zero.
 */
export function BarraAndamento({
  fracao,
  rotulo,
  semDados = "—",
  alertaAcimaDe = 1,
}: {
  fracao: number | null;
  rotulo: string;
  semDados?: string;
  alertaAcimaDe?: number;
}) {
  if (fracao == null) return <span className="text-xs text-muted-foreground">{semDados}</span>;
  const alerta = fracao > alertaAcimaDe;
  const largura = Math.min(100, Math.max(0, fracao * 100));
  return (
    <div className="flex min-w-28 items-center gap-2" title={`${rotulo}: ${formatPercent(fracao * 100, 0)}`}>
      <div
        role="meter"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fracao * 100)}
        className="h-2 w-20 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full rounded-full ${alerta ? "bg-danger-strong" : "bg-primary"}`}
          style={{ width: `${largura}%` }}
        />
      </div>
      <span className={`text-xs tabular-nums ${alerta ? "font-semibold text-danger-strong" : "text-muted-foreground"}`}>
        {formatPercent(fracao * 100, 0)}
      </span>
    </div>
  );
}

export type ProjetoNaLinhaDoTempo = {
  id: number;
  nome: string;
  inicio: string;
  fim: string;
  status: string | null;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const COR_STATUS: Record<string, string> = {
  ativo: "bg-primary",
  proposto: "bg-primary/45",
  concluido: "bg-muted-foreground/45",
};

/** Linha do tempo dos projetos com início e fim, régua de meses embaixo e a marca de hoje. */
export function LinhaDoTempo({ projetos, hoje }: { projetos: ProjetoNaLinhaDoTempo[]; hoje: string }) {
  if (projetos.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-md bg-muted/50 px-4 text-center text-xs text-muted-foreground">
        Nenhum projeto em aberto tem data de início e de término no cadastro.
      </div>
    );
  }
  const t = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  const minimo = Math.min(...projetos.map((p) => t(p.inicio)), t(hoje));
  const maximo = Math.max(...projetos.map((p) => t(p.fim)), t(hoje));
  // a régua começa no 1º dia do mês do início e termina no fim do mês do último término
  const ini = new Date(minimo);
  const comeco = Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth(), 1);
  const fimD = new Date(maximo);
  const termino = Date.UTC(fimD.getUTCFullYear(), fimD.getUTCMonth() + 1, 1);
  const total = termino - comeco;
  const pos = (ms: number) => ((ms - comeco) / total) * 100;

  const marcas: { pos: number; rotulo: string }[] = [];
  const nMeses =
    (new Date(termino).getUTCFullYear() - new Date(comeco).getUTCFullYear()) * 12 +
    new Date(termino).getUTCMonth() - new Date(comeco).getUTCMonth();
  const passo = nMeses <= 12 ? 1 : nMeses <= 24 ? 2 : nMeses <= 48 ? 3 : 6;
  for (let k = 0; k <= nMeses; k += passo) {
    const d = new Date(Date.UTC(new Date(comeco).getUTCFullYear(), new Date(comeco).getUTCMonth() + k, 1));
    marcas.push({ pos: pos(d.getTime()), rotulo: `${MESES[d.getUTCMonth()]}/${String(d.getUTCFullYear()).slice(2)}` });
  }
  const posHoje = pos(t(hoje));

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[40rem]">
        <ul className="space-y-2">
          {projetos.map((p) => {
            const esquerda = pos(t(p.inicio));
            const largura = Math.max(1, pos(t(p.fim) + 86_400_000) - esquerda);
            return (
              <li key={p.id} className="grid grid-cols-[10rem_minmax(0,1fr)] items-center gap-3">
                <Link
                  href={`/projetos/${p.id}`}
                  className="truncate text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
                  title={p.nome}
                >
                  {p.nome}
                </Link>
                <div className="relative h-5">
                  <div
                    className={`absolute top-0.5 h-4 rounded ${COR_STATUS[p.status ?? ""] ?? "bg-primary/45"}`}
                    style={{ left: `${esquerda}%`, width: `${largura}%` }}
                    title={`${p.nome}: ${formatDate(p.inicio)} → ${formatDate(p.fim)}`}
                  />
                  <div aria-hidden className="absolute inset-y-0 w-0.5 bg-danger-strong/80" style={{ left: `${posHoje}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        {/* régua: linha do eixo, marcas, meses e o título do eixo */}
        <div className="mt-2 grid grid-cols-[10rem_minmax(0,1fr)] gap-3">
          <span aria-hidden />
          <div>
            <div className="relative h-7 border-t-[1.25px] border-foreground">
              {marcas.map((m, i) => {
                // a primeira e a última marca não podem sair da caixa
                const alinhar = i === 0 ? "translate-x-0 text-left" : m.pos > 92 ? "-translate-x-full text-right" : "-translate-x-1/2 text-center";
                return (
                  <div key={m.pos} className={`absolute top-0 ${alinhar}`} style={{ left: `${m.pos}%` }}>
                    <div className={`h-1.5 w-px bg-muted-foreground ${i === 0 ? "" : m.pos > 92 ? "ml-auto" : "mx-auto"}`} />
                    {/* no celular, um mês sim e outro não: todos juntos se encostavam */}
                    <span className={`block whitespace-nowrap text-xs text-muted-foreground ${i % 2 === 1 ? "max-sm:invisible" : ""}`}>{m.rotulo}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-center text-xs text-muted-foreground">Mês</p>
          </div>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded bg-primary" />Ativo</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded bg-primary/45" />Proposto</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0.5 bg-danger-strong/80" />Hoje ({formatDate(hoje)})</span>
        </p>
      </div>
    </div>
  );
}
