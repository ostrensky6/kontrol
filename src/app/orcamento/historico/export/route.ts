import { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { novaLeitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { formatDate, formatDateTime } from "@/lib/formatters";
import { dadosDaVersao, versaoAtendeFiltros, type DadosDaVersao } from "@/lib/orcamento/historico-filtro";
import { rotuloModalidade } from "@/lib/orcamento/orcamento-economico";
import { hojeCalendario, rotuloStatusVersaoFinal, statusEfetivoVersaoFinal } from "@/lib/orcamento/rotulos-status";

export const dynamic = "force-dynamic";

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
  /** dados do orçamento congelados na emissão, os mesmos que a tela mostra */
  emitida?: DadosDaVersao | null;
  demandas_propostas?: DadosDaVersao | null;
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
          "id, demanda_id, versao, numero, status, valido_ate, total_final, total_laboratorio_custo, total_laboratorio_preco, total_projeto_custo, total_projeto_final, criado_por, criado_em, emitida:snapshot->demanda, demandas_propostas(id, titulo, cliente_nome, responsavel_interno, modalidade)",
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
  const linhas = versoes.flatMap((item) => {
    const dados = dadosDaVersao(item.emitida, item.demandas_propostas);
    if (!versaoAtendeFiltros(item, dados, filtros)) return [];
    const custoTotal = Number(item.total_laboratorio_custo ?? 0) + Number(item.total_projeto_custo ?? 0);
    return [[
      item.numero,
      item.versao,
      rotuloStatusVersaoFinal(item.status),
      dados.titulo ?? `Orçamento ${item.demanda_id}`,
      dados.cliente_nome ?? "",
      dados.modalidade ? rotuloModalidade(dados.modalidade) : "",
      dados.responsavel_interno ?? item.criado_por ?? "",
      formatDateTime(item.criado_em),
      item.valido_ate ? formatDate(item.valido_ate) : "",
      decimal(custoTotal),
      decimal(item.total_laboratorio_preco),
      decimal(item.total_projeto_final),
      decimal(item.total_final),
    ]];
  });

  const csv = [
    [
      "Número",
      "Versão",
      "Situação",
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

function csvCell(value: unknown) {
  const bruto = String(value ?? "");
  // texto que começa como fórmula (=, +, @) seria executado pelo Excel ao abrir
  const text = /^[=+@\t\r]|^-(?!\d)/.test(bruto) ? `'${bruto}` : bruto;
  return `"${text.replaceAll('"', '""')}"`;
}

// Separador ";" + vírgula decimal: formato que o Excel em pt-BR lê como número.
function decimal(value: unknown) {
  const n = Number(value ?? 0);
  return (Number.isFinite(n) ? n : 0).toFixed(2).replace(".", ",");
}
