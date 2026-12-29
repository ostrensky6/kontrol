import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { LigarInsumos, type ItemParaLigar } from "@/components/analises/LigarInsumos";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { agruparSemLigacao, sugerirInsumo, type InsumoLigavel, type LinhaReceita } from "@/lib/analises/ligacao-insumos";
import { pode } from "@/lib/auth/permissao-efetiva";
import { quantos } from "@/lib/plural";
import { novaLeitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type InsumoLido = Omit<InsumoLigavel, "sinonimos"> & { sinonimos: string | null; custo_unitario: number | null; fator_conversao: number | null };

export default async function LigarInsumosPage() {
  const leitura = novaLeitura("/analises/ligar-insumos");
  const supabase = await createClient();
  const [{ data: linhas }, { data: insumos }, podeLigar, podeCadastrar] = await Promise.all([
    leitura.de("receitas das análises", lerTudo<LinhaReceita>((de, ate) =>
      supabase
        .from("insumo_analise")
        .select("id, codigo_analise, especificacao_insumo, unidade, quantidade_por_amostra, insumo_id")
        .is("insumo_id", null)
        .order("id")
        .range(de, ate))),
    leitura.de("insumos", lerTudo<InsumoLido>((de, ate) =>
      supabase
        .from("insumos")
        .select("id, especificacao, unidade, unidade_consumo, fator_conversao, custo_unitario, sinonimos")
        .eq("ativo", true)
        .order("especificacao")
        .order("id")
        .range(de, ate))),
    pode("analises.editar"),
    pode("insumos.editar"),
  ]);

  const cadastro = insumos.map((i) => ({ ...i, sinonimos: (i.sinonimos ?? "").split(";").map((s) => s.trim()).filter(Boolean) }));
  const itens: ItemParaLigar[] = agruparSemLigacao(linhas).map((grupo) => ({ ...grupo, sugestao: sugerirInsumo(grupo.nome, cadastro) }));

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <PageHeader
          breadcrumbs={[{ label: "Análises", href: "/analises" }, { label: "Ligar receitas ao cadastro" }]}
          title="Ligar receitas ao cadastro"
          help={
            <HelpTip title="Ligar receitas ao cadastro">
              <p>
                O custo de cada reagente vem do cadastro de insumos. Enquanto o insumo da receita não está <b>ligado</b> a um item do
                cadastro, ele entra a R$ 0,00 na análise e no orçamento.
              </p>
              <p>Cada linha aqui é um insumo. A escolha vale para todas as análises que usam aquele nome.</p>
              <HelpExample>“Microtubo 1,5 mL” aparece em nove análises: você escolhe o item uma vez.</HelpExample>
              <p>O que já vem marcado tem o mesmo nome e a mesma unidade nos dois lados. Confira o resto antes de marcar.</p>
            </HelpTip>
          }
          meta={itens.length > 0 && <span className="text-sm text-muted-foreground">{quantos(itens.length, "insumo sem ligação", "insumos sem ligação")}</span>}
        />
        {itens.length > 0 ? (
          <LigarInsumos
            itens={itens}
            cadastro={cadastro.map((i) => ({
              id: i.id,
              nome: i.especificacao ?? `Insumo ${i.id}`,
              unidade: i.unidade,
              unidade_consumo: i.unidade_consumo,
              custo: Number(i.fator_conversao) > 0 && Number(i.custo_unitario) > 0 ? Number(i.custo_unitario) / Number(i.fator_conversao) : null,
            }))}
            podeLigar={podeLigar}
            podeCadastrar={podeCadastrar}
          />
        ) : (
          leitura.falhas.length === 0 && (
            <p className="mt-4 rounded-lg border border-border bg-card p-4 text-sm">
              Todas as receitas estão ligadas ao cadastro.{" "}
              <Link href="/custeio" className="font-medium text-primary hover:underline">Ver o custo das análises</Link>
            </p>
          )
        )}
      </main>
    </div>
  );
}
