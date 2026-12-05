"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactCurrency, formatCurrency, formatInteger } from "@/lib/formatters";
import { LINHA_EIXO, MARCA_EIXO, tituloEixoX, tituloEixoY } from "@/components/common/eixos-grafico";
import { TabelaDoGrafico } from "@/components/common/TabelaDoGrafico";

/**
 * Gráficos do painel de Projetos (05/12/2026). Paleta de três séries
 * conferida no validador de cor (claro e escuro, daltonismo): previsto,
 * comprometido e consumido sempre nas mesmas cores, em toda tela.
 */
export const COR_PREVISTO = "#2667c9";
export const COR_COMPROMETIDO = "#0e9aa7";
export const COR_CONSUMIDO = "#9b5de5";
/** contagens (pedidos por etapa): cinza, para não se confundir com as três séries de valor */
export const COR_CONTAGEM = "#64748b";

const CURSOR = { fill: "rgba(148, 163, 184, 0.14)" };
const TOOLTIP_ESTILO = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--popover-border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--popover-foreground)", fontWeight: 600 },
};

function useMontado() {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMontado(true);
  }, []);
  return montado;
}

function SemDados({ texto, altura }: { texto: string; altura: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-md bg-muted/50 px-4 text-center text-xs text-muted-foreground"
      style={{ height: altura }}
    >
      {texto}
    </div>
  );
}

export function Quadro({
  titulo,
  descricao,
  children,
  className = "",
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    // grupo (não região): o nome do quadro não pode se confundir com as seções Pedidos, Compras etc.
    <section role="group" aria-label={titulo} className={`min-w-0 rounded-lg border border-border bg-card p-4 shadow-sm ${className}`}>
      <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const corta = (texto: string, max = 22) => (texto.length > max ? `${texto.slice(0, max - 1)}…` : texto);

export type LinhaComparativo = { nome: string; previsto: number; comprometido: number; consumido: number };

/** Custo previsto x comprometido x consumido, um grupo de barras por linha. */
export function GraficoComparativo({
  linhas,
  rotuloCategoria,
  vazio,
}: {
  linhas: LinhaComparativo[];
  rotuloCategoria: string;
  vazio: string;
}) {
  const montado = useMontado();
  const temDados = linhas.some((l) => l.previsto + l.comprometido + l.consumido > 0);
  const altura = Math.max(220, 64 + linhas.length * 52);
  return (
    <>
      {montado && temDados ? (
        <ResponsiveContainer width="100%" height={altura}>
          <BarChart data={linhas} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 22 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              fontSize={12}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => formatCompactCurrency(Number(v))}
              label={tituloEixoX("Valor (R$)")}
            />
            <YAxis
              type="category"
              dataKey="nome"
              width={150}
              fontSize={12}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => corta(String(v))}
              label={tituloEixoY(rotuloCategoria)}
            />
            <Tooltip formatter={(v) => formatCurrency(Number(v))} cursor={CURSOR} {...TOOLTIP_ESTILO} />
            <Legend verticalAlign="top" height={28} iconType="circle" itemSorter={null} wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="previsto" name="Custo previsto" fill={COR_PREVISTO} radius={[0, 4, 4, 0]} />
            <Bar dataKey="comprometido" name="Comprometido" fill={COR_COMPROMETIDO} radius={[0, 4, 4, 0]} />
            <Bar dataKey="consumido" name="Consumido do estoque" fill={COR_CONSUMIDO} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <SemDados texto={vazio} altura={180} />
      )}
      <TabelaDoGrafico
        titulo="Custo previsto, comprometido e consumido"
        colunas={[
          { rotulo: rotuloCategoria, valor: (l) => l.nome },
          { rotulo: "Custo previsto", valor: (l) => formatCurrency(l.previsto) },
          { rotulo: "Comprometido", valor: (l) => formatCurrency(l.comprometido) },
          { rotulo: "Consumido do estoque", valor: (l) => formatCurrency(l.consumido) },
        ]}
        linhas={linhas}
        chave={(l) => l.nome}
      />
    </>
  );
}

/** Comprometido em cada mês (barras verticais, uma série). */
export function GraficoPorMes({ meses }: { meses: { mes: string; rotulo: string; valor: number }[] }) {
  const montado = useMontado();
  const temDados = meses.some((m) => m.valor > 0);
  return (
    <>
      {montado && temDados ? (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={meses} margin={{ top: 8, right: 12, left: 4, bottom: 22 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="rotulo"
              fontSize={11}
              interval="preserveStartEnd"
              minTickGap={6}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => String(v).slice(0, 3)}
              label={tituloEixoX(`Mês do pedido (${meses[0]?.rotulo ?? ""} a ${meses[meses.length - 1]?.rotulo ?? ""})`)}
            />
            <YAxis
              fontSize={12}
              width={84}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => formatCompactCurrency(Number(v))}
              label={tituloEixoY("Comprometido (R$)")}
            />
            <Tooltip formatter={(v) => [formatCurrency(Number(v)), "Comprometido"]} cursor={CURSOR} {...TOOLTIP_ESTILO} />
            <Bar dataKey="valor" name="Comprometido" fill={COR_COMPROMETIDO} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <SemDados texto="Nenhum pedido ou compra nos últimos 12 meses." altura={240} />
      )}
      <TabelaDoGrafico
        titulo="Comprometido por mês"
        colunas={[
          { rotulo: "Mês", valor: (l) => l.rotulo },
          { rotulo: "Comprometido", valor: (l) => formatCurrency(l.valor) },
        ]}
        linhas={meses}
        chave={(l) => l.mes}
      />
    </>
  );
}

/** Barras horizontais de uma série: pedidos por etapa, insumos mais caros. */
export function GraficoBarrasHorizontais({
  linhas,
  rotuloCategoria,
  rotuloValor,
  moeda = false,
  vazio,
  cor = COR_PREVISTO,
}: {
  /** `cor` por linha quando cada barra é uma coisa diferente (previsto, comprometido, consumido) */
  linhas: { nome: string; valor: number; cor?: string }[];
  rotuloCategoria: string;
  rotuloValor: string;
  moeda?: boolean;
  vazio: string;
  cor?: string;
}) {
  const montado = useMontado();
  const temDados = linhas.some((l) => l.valor > 0);
  const altura = Math.max(200, 48 + linhas.length * 32);
  const fmt = (v: number) => (moeda ? formatCurrency(v) : formatInteger(v));
  return (
    <>
      {montado && temDados ? (
        <ResponsiveContainer width="100%" height={altura}>
          <BarChart data={linhas} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 22 }} barCategoryGap="24%">
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              fontSize={12}
              allowDecimals={moeda}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => (moeda ? formatCompactCurrency(Number(v)) : formatInteger(Number(v)))}
              label={tituloEixoX(rotuloValor)}
            />
            <YAxis
              type="category"
              dataKey="nome"
              width={160}
              fontSize={12}
              interval={0}
              tickLine={MARCA_EIXO}
              axisLine={LINHA_EIXO}
              tickFormatter={(v) => corta(String(v), 24)}
              label={tituloEixoY(rotuloCategoria)}
            />
            <Tooltip formatter={(v) => [fmt(Number(v)), rotuloValor]} cursor={CURSOR} {...TOOLTIP_ESTILO} />
            <Bar dataKey="valor" name={rotuloValor} fill={cor} radius={[0, 4, 4, 0]}>
              {linhas.map((l) => (
                <Cell key={l.nome} fill={l.cor ?? cor} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <SemDados texto={vazio} altura={160} />
      )}
      <TabelaDoGrafico
        titulo={`${rotuloValor} por ${rotuloCategoria.toLowerCase()}`}
        colunas={[
          { rotulo: rotuloCategoria, valor: (l) => l.nome },
          { rotulo: rotuloValor, valor: (l) => fmt(l.valor) },
        ]}
        linhas={linhas}
        chave={(l) => l.nome}
      />
    </>
  );
}
