"use client";

import { NumeroPasso } from "@/components/common/NumeroPasso";
import { useMemo, useState } from "react";

import { calcularAnaliseOrcamento, type Parametros } from "@/lib/costing/engine";
import type { SimuladorAnalise } from "@/lib/costing/loader";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { formatCurrency } from "@/lib/formatters";
import { quantos } from "@/lib/plural";
import { TOM_ENTRADA } from "@/lib/orcamento/tom-valor";

export function CusteioSimulator({
  analises,
  params,
  valorHoraPessoal,
  custoHoraOverhead,
}: {
  analises: SimuladorAnalise[];
  params: Parametros;
  valorHoraPessoal: number;
  custoHoraOverhead: number;
}) {
  const [codigo, setCodigo] = useState(analises[0]?.codigo ?? "");
  const analise = analises.find((a) => a.codigo === codigo) ?? analises[0];
  const [amostras, setAmostras] = useState(analise?.lotePadrao ?? 1);
  const [fator, setFator] = useState(0);
  const [escolhasGrupo, setEscolhasGrupo] = useState<Record<string, string>>({});

  const resultado = useMemo(() => {
    if (!analise) return null;
    return calcularAnaliseOrcamento({
      codigo: analise.codigo,
      etapas: analise.etapas,
      equip: analise.equip,
      insumos: analise.insumos,
      valorHoraPessoal,
      custoHoraOverhead,
      params: {
        ...params,
        margem_lucro: params.margem_lucro + fator,
      },
      numeroAmostras: amostras,
      cenario: { escolhasGrupo },
    });
  }, [amostras, analise, escolhasGrupo, custoHoraOverhead, fator, params, valorHoraPessoal]);

  if (!analise || !resultado) return null;

  return (
    <section className="mt-8 rounded-lg border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1">
            <h2 className="text-lg font-semibold text-foreground dark:text-white">Simulador de cenário</h2>
            <HelpTip title="Simulador de cenário">
              <p>
                Teste outra quantidade de amostras, a escolha de reagente e uma <b>margem adicional</b> e veja
                o preço por amostra mudar. Nada é gravado: os parâmetros do laboratório não mudam.
              </p>
              <p>
                A conta é a mesma do orçamento: a <b>corrida é cobrada inteira</b>, então uma corrida pela metade deixa a
                amostra mais cara.
              </p>
              <p>A margem adicional soma pontos percentuais (p.p.) à margem de lucro atual.</p>
              <HelpExample>Margem de 20% com +10 p.p. → preço simulado com 30% de margem.</HelpExample>
            </HelpTip>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4 rounded-md border border-border/70 bg-muted/30 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <NumeroPasso n={1} />
          Ajuste o cenário
        </p>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block md:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">Análise</span>
          <select
            value={analise.codigo}
            suppressHydrationWarning
            onChange={(event) => {
              const next = analises.find((a) => a.codigo === event.target.value);
              setCodigo(event.target.value);
              setAmostras(next?.lotePadrao ?? 1);
              setEscolhasGrupo({});
            }}
            className={`mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-medium ${TOM_ENTRADA}`}
          >
            {analises.map((a) => (
              <option key={a.codigo} value={a.codigo}>
                {a.nome ? `${a.nome} (${a.codigo})` : a.codigo}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="flex justify-between text-xs font-medium text-muted-foreground">
            <span>Amostras do pedido</span>
            <span>{quantos(amostras, "amostra")}</span>
          </span>
          <input
            type="range"
            suppressHydrationWarning
            min={1}
            max={Math.max(192, analise.lotePadrao * 4)}
            step={1}
            value={amostras}
            onChange={(event) => setAmostras(Number(event.target.value))}
            className="mt-3 w-full accent-brand-600 pointer-coarse:h-8"
          />
        </label>

        <label className="block">
          <span className="flex justify-between text-xs font-medium text-muted-foreground">
            <span>Margem adicional</span>
            <span>{fator.toFixed(0)} p.p.</span>
          </span>
          <input
            type="range"
            suppressHydrationWarning
            min={-30}
            max={60}
            step={1}
            value={fator}
            onChange={(event) => setFator(Number(event.target.value))}
            className="mt-3 w-full accent-primary pointer-coarse:h-8"
          />
        </label>
      </div>

      {analise.grupos.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {analise.grupos.map((grupo) => (
            <label key={grupo.nome} className="block">
              <span className="text-xs font-medium text-muted-foreground">{grupo.nome}</span>
              <select
                value={escolhasGrupo[grupo.nome] ?? ""}
                suppressHydrationWarning
                onChange={(event) =>
                  setEscolhasGrupo((atual) => ({ ...atual, [grupo.nome]: event.target.value }))
                }
                className={`mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-medium ${TOM_ENTRADA}`}
              >
                <option value="">opção mais cara (padrão de segurança)</option>
                {grupo.opcoes.map((opcao) => (
                  <option key={opcao} value={opcao}>
                    {opcao}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}

      </div>

      <div className="flex flex-col rounded-md border border-success-strong/25 bg-success-soft/40 p-4" data-testid="simulador-resultado">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <NumeroPasso n={2} tom="resultado" />
          Resultado
        </p>
        <div className="mt-3 text-xs text-muted-foreground">Preço simulado por amostra</div>
        <div className="text-3xl font-semibold tabular-nums text-brand-700 dark:text-brand-300">{formatCurrency(resultado.preco)}</div>
        <p className="text-xs tabular-nums text-muted-foreground">
          {quantos(resultado.numeroExecucoes, "corrida")} de até {resultado.lote} · {formatCurrency(resultado.preco * amostras)} no total
        </p>
        <dl className="mt-4 divide-y divide-border/60 text-sm">
          {[
            ["Reagentes", resultado.reagentes],
            ["Equipamento", resultado.equipamento],
            ["Pessoal", resultado.pessoal],
            ["Overhead", resultado.overhead],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between py-1.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(Number(value))}</dd>
            </div>
          ))}
        </dl>
      </div>
      </div>
    </section>
  );
}
