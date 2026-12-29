import { PageHeader } from "@/components/app/PageHeader";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { HelpTip } from "@/components/common/HelpTip";
import { ApagarHistorico } from "@/components/compras/ApagarHistorico";
import { LimpezasFeitas, type Limpeza } from "@/components/compras/LimpezasFeitas";
import { minhasPermissoes } from "@/lib/auth/permissao-efetiva";
import { lerProcessos } from "@/lib/compras/historico";
import { novaLeitura } from "@/lib/supabase/leitura";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
// apagar centenas de compras vai ao banco em partes
export const maxDuration = 60;

const LIMPEZAS_NA_TELA = 50;

export default async function ApagarHistoricoPage() {
  if (!(await minhasPermissoes()).admin) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 text-center font-sans sm:px-6 sm:py-8">
        <p className="text-muted-foreground">Acesso restrito ao administrador.</p>
      </main>
    );
  }

  const leitura = novaLeitura("/compras/apagar-historico");
  const supabase = await createClientUntyped();
  const [previa, limpezas] = await Promise.all([
    leitura.de("compras para apagar", supabase.rpc("previa_historico_compras")),
    leitura.de(
      "limpezas feitas",
      supabase
        .from("compras_limpezas")
        .select("id, criado_em, usuario, motivo, periodo_de, periodo_ate, resumo")
        .order("id", { ascending: false })
        .limit(LIMPEZAS_NA_TELA),
    ),
  ]);

  return (
    <main className="app-page-container">
      <AvisoLeitura falhas={leitura.falhas} />
      <PageHeader
        breadcrumbs={[{ label: "Compras com fornecedor", href: "/compras" }, { label: "Apagar histórico" }]}
        title="Apagar histórico de compras"
        help={
          <HelpTip title="Apagar histórico de compras">
            <p>
              Apaga os pedidos e as compras ligadas a eles: tudo, ou só os abertos num período. Desmarque na lista o que quiser
              guardar.
            </p>
            <p>
              O material que já entrou no <b>estoque continua lá</b>, com o mesmo saldo e o mesmo custo; o lote só deixa de mostrar
              de que compra veio. O que era teste e virou lote é apagado em Estoque.
            </p>
            <p>
              O valor dessas compras sai das contas dos projetos, e elas deixam de contar em Prazos de compra. Só o administrador
              vê esta tela.
            </p>
          </HelpTip>
        }
      />
      <div className="mt-4">
        {!previa.error && <ApagarHistorico processos={lerProcessos(previa.data)} />}
        <LimpezasFeitas limpezas={(limpezas.data ?? []) as Limpeza[]} />
      </div>
    </main>
  );
}
