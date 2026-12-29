import type { NextRequest } from "next/server";

import { minhasPermissoes } from "@/lib/auth/permissao-efetiva";
import { montarPlanilhaDaCopia, type CopiaDaLimpeza } from "@/lib/compras/copia-planilha";
import { quantosSaem, rotuloDoPeriodo } from "@/lib/compras/historico";
import { formatDateTime } from "@/lib/formatters";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Planilha com tudo o que uma limpeza do histórico de compras apagou. Só o administrador. */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await minhasPermissoes()).admin) return new Response("Só o administrador baixa esta cópia.", { status: 403 });
  const { id } = await ctx.params;
  if (!/^\d{1,15}$/.test(id)) return new Response("Limpeza não encontrada.", { status: 404 });

  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("compras_limpezas")
    .select("id, criado_em, usuario, motivo, periodo_de, periodo_ate, resumo, copia")
    .eq("id", Number(id))
    .maybeSingle();
  if (error) return new Response("Não foi possível ler a cópia agora. Tente de novo.", { status: 500 });
  if (!data) return new Response("Limpeza não encontrada.", { status: 404 });

  const limpeza = data as {
    id: number;
    criado_em: string;
    usuario: string | null;
    motivo: string | null;
    periodo_de: string | null;
    periodo_ate: string | null;
    resumo: { pedidos: number; compras: number; lotes?: { codigo: string | null; insumo: string | null }[] };
    copia: CopiaDaLimpeza;
  };
  const workbook = montarPlanilhaDaCopia(limpeza.copia, [
    ["Limpeza nº", String(limpeza.id)],
    ["Apagado em", formatDateTime(limpeza.criado_em)],
    ["Por", limpeza.usuario ?? "—"],
    ["O que saiu", quantosSaem(limpeza.resumo)],
    ["Período escolhido", rotuloDoPeriodo(limpeza.periodo_de, limpeza.periodo_ate)],
    ["Motivo", limpeza.motivo ?? "—"],
    ["Lotes que ficaram no estoque", (limpeza.resumo.lotes ?? []).map((l) => `${l.insumo ?? "Insumo"} (${l.codigo ?? "sem código"})`).join("; ") || "nenhum"],
  ]);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="historico-de-compras-${limpeza.id}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
