import type { ReactNode } from "react";

/** Peças comuns às três tabelas da ficha da análise (etapas, insumos e equipamentos). */

const botao = "toque inline-flex h-7 w-7 items-center justify-center rounded-md border shadow-sm focus:outline-none focus:ring-2";
export const iconButtonClass = `${botao} border-blue-300 bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500/30 dark:border-blue-700`;
export const editButtonClass = `${botao} border-blue-300 bg-background text-blue-700 hover:bg-blue-50 focus:ring-blue-500/30 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/30`;
export const dangerIconButtonClass = `${botao} border-danger-strong/30 bg-background text-danger-strong hover:bg-danger-soft focus:ring-danger-strong/20`;
export const labelClass = "text-xs font-medium text-blue-700 dark:text-blue-300";
export const editablePanelClass = "rounded-md border border-blue-200 bg-blue-50/35 p-2 dark:border-blue-900 dark:bg-blue-950/15";

const caixa =
  "h-7 rounded-md border border-blue-300 bg-blue-50/70 text-[11px] font-medium text-blue-950 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-100";
/** Campo de formulário, com a largura toda da coluna. */
export const inputClass = `${caixa} mt-0.5 w-full px-2 py-0.5 shadow-sm`;
/** Campo dentro da célula: quem usa diz a largura. */
export const cellFieldClass = `${caixa} px-1.5`;

/** Consumo por amostra chega à sexta casa: arredondar para duas mostraria zero. */
const seisCasas = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });

/**
 * Célula que vira campo só na edição. Fora dela é texto, do tamanho do conteúdo:
 * a caixa desligada de largura fixa fazia a tabela rolar para o lado no notebook.
 */
export function CellInput({
  formId,
  name,
  rotulo,
  defaultValue,
  editing,
  step,
  numeric = false,
  largura = numeric ? "w-20" : "w-36",
}: {
  formId: string;
  name: string;
  /** nome do campo para quem usa leitor de tela */
  rotulo: string;
  defaultValue?: string | number | null;
  editing: boolean;
  step?: string;
  numeric?: boolean;
  largura?: string;
}) {
  if (!editing) {
    if (defaultValue == null || defaultValue === "") return <span className="text-muted-foreground">—</span>;
    return numeric ? (
      <span className="block text-right tabular-nums">{seisCasas.format(Number(defaultValue))}</span>
    ) : (
      <span>{defaultValue}</span>
    );
  }
  return (
    <input
      form={formId}
      name={name}
      aria-label={rotulo}
      type={numeric ? "number" : "text"}
      step={step}
      defaultValue={defaultValue ?? ""}
      className={`${cellFieldClass} ${largura} ${numeric ? "text-right tabular-nums" : ""}`}
    />
  );
}

/** Caixa de marcar da edição; fora dela, "Sim" ou um traço. */
export function CellCheck({ formId, name, rotulo, marcado, editing }: { formId: string; name: string; rotulo: string; marcado: boolean; editing: boolean }) {
  if (!editing) return marcado ? <span>Sim</span> : <span className="text-muted-foreground">—</span>;
  return <input form={formId} type="checkbox" name={name} aria-label={rotulo} defaultChecked={marcado} />;
}

export function Campo({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

export function Field({ name, label, type = "text", step }: { name: string; label: string; type?: string; step?: string }) {
  return (
    <Campo label={label}>
      <input name={name} type={type} step={step} className={inputClass} />
    </Campo>
  );
}
