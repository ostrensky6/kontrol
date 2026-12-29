import { NextRequest } from "next/server";

import { contemBusca, contemBuscaEm } from "@/lib/busca";
import { createClient } from "@/lib/supabase/server";
import { novaLeitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { formatDate, formatDateTime } from "@/lib/formatters";
import { rotuloModalidade } from "@/lib/orcamento/orcamento-economico";
import { hojeCalendario, rotuloStatusVersaoFinal, statusEfetivoVersaoFinal } from "@/lib/orcamento/rotulos-status";

export const dynamic = "force-dynamic";

type DemandaHistorico = {
  id: number;
  titulo: string | null;
  cliente_nome: string | null;
  responsavel_interno: string | null;
  modalidade: string | null;
};

type VersaoFinal = {
  id: number;
  demanda_id: number;
  versao: number;
  numero: string;
  status: string;
  valido_ate: string | null;
  total_final: number;
  total_laboratorio_custo: number;
  total_laboratorio_preco: number;
  total_projeto_custo: number;
  total_projeto_final: number;
  criado_por: string | null;
  criado_em: string;
  demandas_propostas?: DemandaHistorico | null;
};

export async function GET(request: NextRequest) {
  const filtros = Object.fromEntries(request.nextUrl.searchParams.entries());
  const supabase = await createClient();
  const leitura = novaLeitura("/orcamento/historico/export");
  const { data, error } = await leitura.de(
    "propostas emitidas",
    lerTudo<VersaoFinal>((de, ate) =>
      supabase
        .from("orcamento_final_versoes")
        .select(
          "id, demanda_id, versao, numero, status, valido_ate, total_final, total_laboratorio_custo, total_laboratorio_preco, total_projeto_custo, total_projeto_final, criado_por, criado_em, demandas_propostas(id, titulo, cliente_nome, responsavel_interno, modalidade)",
        )
        .order("criado_em", { ascending: false })
        .order("id", { ascending: false })
        .range(de, ate),
    ),
  );
  // planilha vazia ou pela metade passaria por histórico completo
  if (error) {
    return new Response("Não foi possível ler o histórico de propostas. A planilha não foi gerada: tente de novo.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const hoje = hojeCalendario();
  const versoes = data.map((item) => ({ ...item, status: statusEfetivoVersaoFinal(item, hoje) }));
  const linhas = filtrar(versoes, filtros).map((item) => {
    const demanda = item.demandas_propostas;
    const custoTotal = Number(item.total_laboratorio_custo ?? 0) + Number(item.total_projeto_custo ?? 0);
    return [
      item.numero,
      item.versao,
      rotuloStatusVersaoFinal(item.status),
      demanda?.titulo ?? `Orçamento ${item.demanda_id}`,
      demanda?.cliente_nome ?? "",
      demanda?.modalidade ? rotuloModalidade(demanda.modalidade) : "",
      demanda?.responsavel_interno ?? item.criado_por ?? "",
      formatDateTime(item.criado_em),
      item.valido_ate ? formatDate(item.valido_ate) : "",
      decimal(custoTotal),
      decimal(item.total_laboratorio_preco),
      decimal(item.total_projeto_final),
      decimal(item.total_final),
    ];
  });

  const csv = [
    [
      "Número",
      "Versão",
      "Status",
      "Orçamento",
      "Cliente",
      "Modalidade",
      "Responsável",
      "Emitida em",
      "Válida até",
      "Custo total (R$)",
      "Preço laboratório (R$)",
      "Preço projeto (R$)",
      "Preço final (R$)",
    ],
    ...linhas,
  ]
    .map((row) => row.map(csvCell).join(";"))
    .join("\r\n");

  // BOM para o Excel abrir acentos em UTF-8.
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="historico-orcamentos.csv"`,
    },
  });
}

function filtrar(versoes: VersaoFinal[], filtros: Record<string, string>) {
  const dataMin = (valor: string, min?: string) => !min || valor.slice(0, 10) >= min;
  const dataMax = (valor: string, max?: string) => !max || valor.slice(0, 10) <= max;
  const numeroMin = (valor: number, min?: string) => !min || valor >= Number(min);
  const numeroMax = (valor: number, max?: string) => !max || valor <= Number(max);

  return versoes.filter((item) => {
    const demanda = item.demandas_propostas;
    const buscaLivre = [
      item.numero,
      demanda?.titulo,
      demanda?.cliente_nome,
      demanda?.responsavel_interno,
      demanda?.modalidade,
      item.status,
      rotuloStatusVersaoFinal(item.status),
    ];
    return (
      contemBuscaEm(buscaLivre, filtros.texto) &&
      (!filtros.status || item.status === filtros.status) &&
      contemBusca(demanda?.cliente_nome, filtros.cliente) &&
      contemBusca(demanda?.responsavel_interno ?? item.criado_por, filtros.responsavel) &&
      contemBusca(demanda?.modalidade, filtros.modalidade) &&
      dataMin(item.criado_em, filtros.emitido_de) &&
      dataMax(item.criado_em, filtros.emitido_ate) &&
      (!item.valido_ate || dataMin(item.valido_ate, filtros.validade_de)) &&
      (!item.valido_ate || dataMax(item.valido_ate, filtros.validade_ate)) &&
      numeroMin(Number(item.total_final ?? 0), filtros.valor_min) &&
      numeroMax(Number(item.total_final ?? 0), filtros.valor_max)
    );
  });
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

// Separador ";" + vírgula decimal: formato que o Excel em pt-BR lê como número.
function decimal(value: unknown) {
  const n = Number(value ?? 0);
  return (Number.isFinite(n) ? n : 0).toFixed(2).replace(".", ",");
}
