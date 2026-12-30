import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { HelpTip } from "@/components/common/HelpTip";
import {
  TriagemResolucaoCard,
  type TriagemPendenteView,
} from "@/components/scanner/TriagemResolucaoCard";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClientUntyped } from "@/lib/supabase/server";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";

export const dynamic = "force-dynamic";

type SearchParams = {
  status?: string;
};

function statusMessage(status?: string) {
  switch (status) {
    case "resolvido":
      return "Triagem resolvida e código vinculado.";
    case "insumo_criado":
      return "Insumo criado e código vinculado.";
    case "arquivado":
      return "Triagem arquivada.";
    default:
      return null;
  }
}

export default async function ScannerTriagemPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const leitura = novaLeitura("/scanner/triagem");
  const { status } = await searchParams;
  const supabase = await createClientUntyped();
  const [
    { data: triagensRaw },
    { data: insumosRaw },
    { data: lotesRaw },
    { data: locaisRaw },
  ] = await Promise.all([
    leitura.de("códigos em triagem", supabase
      .from("cadastros_triagem")
      .select("id, codigo, formato, tipo_sugerido, criado_em")
      .in("status", ["pendente", "em_analise"])
      .order("criado_em", { ascending: true })),
    leitura.de("insumos", lerTudo<{ id: number; especificacao: string | null }>((de, ate) =>
      supabase.from("insumos").select("id, especificacao").eq("ativo", true).order("especificacao").order("id").range(de, ate),
    )),
    leitura.de("lotes", lerTudo((de, ate) =>
      supabase.from("lotes_estoque").select("id, codigo_lote, insumos(especificacao)").order("id", { ascending: false }).range(de, ate),
    )),
    leitura.de("locais", lerTudo<{ id: number; nome: string | null }>((de, ate) =>
      supabase.from("locais").select("id, nome").order("nome").order("id").range(de, ate),
    )),
  ]);

  const triagens = (triagensRaw ?? []) as TriagemPendenteView[];
  const insumos = (insumosRaw ?? []).map((insumo: { id: number; especificacao: string | null }) => ({
    id: insumo.id,
    label: insumo.especificacao ?? `Insumo #${insumo.id}`,
  }));
  const lotes = ((lotesRaw ?? []) as unknown as {
    id: number;
    codigo_lote: string | null;
    insumos: { especificacao: string | null } | null;
  }[]).map((lote) => ({
    id: lote.id,
    label: `${lote.codigo_lote ?? `Lote #${lote.id}`} · ${lote.insumos?.especificacao ?? "sem insumo"}`,
  }));
  const locais = (locaisRaw ?? []).map((local: { id: number; nome: string | null }) => ({
    id: local.id,
    label: local.nome ?? `Local #${local.id}`,
  }));
  const mensagem = statusMessage(status);

  return (
    <main className="app-page-container">
      <AvisoLeitura falhas={leitura.falhas} />
      <PageHeader
        breadcrumbs={[
          { label: "Estoque", href: "/estoque" },
          { label: "Entrada e saída por leitura", href: "/estoque/leitura" },
          { label: "Códigos não reconhecidos" },
        ]}
        title="Códigos não reconhecidos"
        help={
          <HelpTip title="Códigos não reconhecidos">
            <p>
              Códigos lidos que o Kontrol não reconheceu. Para cada um: <b>vincule</b> a um insumo,
              lote ou local já cadastrado, crie um insumo básico ou arquive.
            </p>
            <p>Nada aqui dá entrada no estoque nem recebe lote.</p>
          </HelpTip>
        }
        actions={
          <Link
            href="/scanner/desconhecido"
            className="rounded-md border border-border px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted/50"
          >
            Digitar código
          </Link>
        }
      />

      {mensagem && (
        <p className="mt-6 rounded-md border border-success-strong/30 bg-success-soft px-3 py-2 text-sm text-success-strong">
          {mensagem}
        </p>
      )}

      <div className="mt-6 grid gap-4">
        {triagens.map((triagem) => (
          <TriagemResolucaoCard
            key={triagem.id}
            triagem={triagem}
            insumos={insumos}
            lotes={lotes}
            locais={locais}
          />
        ))}
        {triagens.length === 0 && (
          <p className="rounded-lg border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum código esperando cadastro.
          </p>
        )}
      </div>
    </main>
  );
}
