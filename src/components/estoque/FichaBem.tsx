import Link from "next/link";
import { QrCode as IconeQr } from "lucide-react";

import { QrCode } from "@/components/common/QrCode";
import { EditarBemBotao } from "@/components/estoque/BemForm";
import { SeloSituacao } from "@/components/estoque/SeloSituacao";
import { camposFaltantes, fichaDoBem, rotuloRegime, type BemPatrimonial } from "@/lib/equipamentos/bens";
import { formatCurrency, formatDate } from "@/lib/formatters";

const dinheiro = (valor: number | null) => (valor == null ? null : formatCurrency(valor));
const data = (valor: string | null) => (valor ? formatDate(valor) : null);

/** Ficha de um bem: tudo o que está no cadastro e o QR colado nele. */
export function FichaBem({ bem, equipamento, urlQr, podeEditar }: {
  bem: BemPatrimonial;
  /** nome no catálogo de análises, quando o bem está ligado a ele */
  equipamento: string | null;
  urlQr: string;
  podeEditar: boolean;
}) {
  const ficha = fichaDoBem(bem);
  const faltam = camposFaltantes(ficha);
  const campos: [string, React.ReactNode][] = [
    ["Código patrimonial", ficha.codigo_patrimonio],
    ["Proprietário", ficha.patrimonio_de],
    ["Regime de uso", rotuloRegime(ficha.regime_uso)],
    ["Tipo do bem", ficha.tipo_bem],
    ["Projeto", ficha.projeto_id == null ? null : <Link key="projeto" href={`/projetos/${ficha.projeto_id}`} className="underline-offset-4 hover:underline">{bem.projeto ?? `Projeto #${ficha.projeto_id}`}</Link>],
    ["Local de uso", ficha.local_uso],
    ["Responsável pela guarda", ficha.responsavel_guarda],
    ["Início do uso", data(ficha.inicio_uso)],
    ["Origem dos recursos", ficha.origem_recursos],
    ["Data de aquisição", data(ficha.data_aquisicao)],
    ["Nota fiscal de aquisição", ficha.nota_fiscal_aquisicao],
    ["Garantia até", data(ficha.garantia_ate)],
    ["Valor de referência", dinheiro(ficha.custo_aquisicao)],
    ["Vida útil", ficha.vida_util_meses == null ? null : `${ficha.vida_util_meses} meses`],
    ["Valor residual", dinheiro(ficha.valor_residual)],
    ["Evidência ou protocolo", ficha.evidencia],
    ["Número de série", ficha.numero_serie],
    ["Fabricante e modelo", [ficha.fabricante, ficha.modelo].filter(Boolean).join(" · ") || null],
    ["Equipamento do catálogo", equipamento],
    ["Observações", bem.observacoes],
  ];
  return (
    <section aria-labelledby="titulo-ficha-bem" className="mt-3 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="titulo-ficha-bem" className="text-lg font-semibold tracking-tight">{bem.bem ?? `Bem #${bem.id}`}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Unidade #{bem.id}</span>
            <SeloSituacao status={bem.status_operacional} ativo={bem.ativo} />
            {faltam.length > 0 && (
              <span className="rounded-full bg-warning-soft px-2 py-0.5 font-medium text-warning-strong">
                Falta {faltam.map((campo) => campo.rotulo).join(", ")}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {podeEditar && <EditarBemBotao bem={bem} comTexto />}
          <Link href={`/etiquetas?tipo=equipamentos&id=${bem.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">
            <IconeQr className="h-4 w-4" aria-hidden="true" />
            Etiqueta
          </Link>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row">
        <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2.5 text-sm lg:grid-cols-4">
          {campos.map(([rotulo, valor]) => (
            <div key={rotulo} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{rotulo}</dt>
              <dd className="break-words font-medium">{valor || <span className="font-normal text-muted-foreground">—</span>}</dd>
            </div>
          ))}
        </dl>
        <QrCode value={urlQr} label={`QR da unidade ${bem.id}`} size={96} className="shrink-0 self-start rounded border border-border bg-card" />
      </div>
    </section>
  );
}
