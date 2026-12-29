import { rotuloSituacao } from "@/lib/equipamentos/bens";

const CORES: Record<string, string> = {
  Operacional: "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300",
  "Em manutenção": "bg-warning-soft text-warning-strong",
  "Calibração pendente": "bg-info-soft text-info-strong",
  "Calibração vencida": "bg-danger-soft text-danger-strong",
  Reservado: "bg-muted text-foreground",
};

/** Situação de uso do bem (bem desativado aparece como Inativo). */
export function SeloSituacao({ status, ativo }: { status: string; ativo: boolean }) {
  const rotulo = rotuloSituacao(status, ativo);
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${CORES[rotulo] ?? "bg-muted text-muted-foreground"}`}>{rotulo}</span>;
}
