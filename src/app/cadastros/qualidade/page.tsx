import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { createClientUntyped } from "@/lib/supabase/server";
import { lerQualidadeDosCadastros } from "@/lib/cadastros/qualidade";
import { InsumosRepetidos } from "@/components/cadastros/InsumosRepetidos";
import { pode } from "@/lib/auth/permissao-efetiva";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROTULO_STATUS_LOTE } from "@/lib/estoque/ficha-insumo";
import { quantos } from "@/lib/plural";

export const dynamic = "force-dynamic";
/** A IA lê a lista inteira de insumos. */
export const maxDuration = 60;

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export default async function QualidadeCadastrosPage() {
  const supabase = await createClientUntyped();
  const [qualidade, podeEditar, iaDisponivel] = await Promise.all([
    lerQualidadeDosCadastros(supabase),
    pode("insumos.editar"),
    funcaoIaDisponivel("insumos_duplicados"),
  ]);
  const {
    receitasSemInsumo,
    insumosSemCusto,
    insumosSemUnidade,
    insumosSemFornecedor,
    lotesSemValidade,
    analisesIndisponiveisEmOrcamento,
    insumosRepetidos,
    paresConferidos,
    pendencias,
    incompleto,
  } = qualidade;

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <PageHeader
          breadcrumbs={[{ label: "Cadastros", href: "/cadastros" }, { label: "Qualidade dos cadastros" }]}
          title="Qualidade dos cadastros"
          help={
            <HelpTip title="Qualidade dos cadastros">
              <p>
                Lista o que falta nos cadastros e pode <b>distorcer</b> custo, planejamento, compra ou
                proposta. Corrija antes que o problema chegue à operação.
              </p>
              <HelpExample>
                Um insumo sem custo entra como R$ 0 no custeio e barateia a análise.
              </HelpExample>
            </HelpTip>
          }
          meta={
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${pendencias > 0 ? "bg-warning-soft text-warning-strong" : "bg-brand-100 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300"}`}>
              {quantos(pendencias, "pendência")}
            </span>
          }
        />

        {incompleto && (
          <p role="alert" className="mt-4 rounded-md border border-warning-strong/30 bg-warning-soft px-3 py-2 text-sm text-warning-strong">
            Parte dos dados não carregou. Os números abaixo podem estar incompletos; recarregue a página.
          </p>
        )}

        <section aria-label="Resumo das pendências" className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Resumo titulo="Receitas sem insumo" valor={receitasSemInsumo.length} detalhe="consumo técnico sem item de estoque" href="#receitas" />
          <Resumo titulo="Insumos sem custo" valor={insumosSemCusto.length} detalhe="não entram com valor confiável no custeio" href="#custos" />
          <Resumo titulo="Unidade ou fator ausente" valor={insumosSemUnidade.length} detalhe="pode distorcer reserva e conversão" href="#unidades" />
          <Resumo titulo="Fornecedor ausente" valor={insumosSemFornecedor.length} detalhe="enfraquece reposição e cotação" href="#fornecedores" />
          <Resumo titulo="Lotes sem validade" valor={lotesSemValidade.length} detalhe="não dá para saber qual vence primeiro" href="#lotes" />
          <Resumo titulo="Oferta em orçamento" valor={analisesIndisponiveisEmOrcamento.length} detalhe="análise fora de oferta ainda em orçamento" href="#oferta" />
          <Resumo titulo="Insumos repetidos" valor={insumosRepetidos.length} detalhe="mesmo código ou mesmo nome, dividem o saldo" href="#repetidos" />
        </section>

        <Painel
          id="repetidos"
          titulo="Insumos que parecem repetidos"
          ajuda={
            <HelpTip title="Insumos que parecem repetidos">
              <p>
                O mesmo produto cadastrado duas vezes divide o saldo e o histórico de preço. O Kontrol aponta os de mesmo
                código ou mesmo nome.
              </p>
              <p>
                Se for o mesmo, escolha um para ficar e, na ficha do outro, desmarque <b>Ativo</b>. Se não for, use o sinal de
                diferente: o par sai da lista.
              </p>
            </HelpTip>
          }
        >
          <InsumosRepetidos pares={insumosRepetidos} distintos={paresConferidos} podeEditar={podeEditar} podeProcurar={podeEditar && iaDisponivel} />
        </Painel>

        <Painel id="receitas" titulo="Receitas técnicas sem vínculo com estoque" vazio={receitasSemInsumo.length === 0 ? "Todas as receitas com consumo possuem insumo de estoque vinculado." : undefined}>
          <p className="mt-1 text-sm">
            <Link href="/analises/ligar-insumos" className="font-medium text-primary hover:underline">Ligar por insumo, numa tela só</Link>
          </p>
          <Tabela cabecalhos={["Análise", "Insumo técnico", "Qtd./amostra", "Ação"]} linhas={receitasSemInsumo.map((linha) => [
            linha.codigo_analise,
            linha.especificacao_insumo ?? "sem especificação",
            String(linha.quantidade_por_amostra ?? 0),
            <Link key={linha.id} href={`/analises/${encodeURIComponent(linha.codigo_analise)}?view=materiais-insumos`} className="font-medium text-primary hover:underline">Vincular insumo</Link>,
          ])} />
        </Painel>

        <Painel id="custos" titulo="Insumos sem custo unitário" vazio={insumosSemCusto.length === 0 ? "Todos os insumos possuem custo unitário positivo." : undefined}>
          <Tabela cabecalhos={["Insumo", "Unidade", "Ação"]} linhas={insumosSemCusto.map((insumo) => [
            insumo.especificacao,
            insumo.unidade ?? "—",
            <Link key={insumo.id} href={`/cadastros/insumos?focus=${insumo.id}`} className="font-medium text-primary hover:underline">Corrigir cadastro</Link>,
          ])} />
        </Painel>

        <Painel id="unidades" titulo="Conversão de consumo incompleta" vazio={insumosSemUnidade.length === 0 ? "Unidades de estoque, consumo e fatores estão preenchidos." : undefined}>
          <Tabela cabecalhos={["Insumo", "Estoque", "Consumo", "Fator", "Ação"]} linhas={insumosSemUnidade.map((insumo) => [
            insumo.especificacao,
            insumo.unidade ?? "—",
            insumo.unidade_consumo ?? "—",
            String(insumo.fator_conversao ?? "—"),
            <Link key={insumo.id} href={`/cadastros/insumos?focus=${insumo.id}`} className="font-medium text-primary hover:underline">Corrigir cadastro</Link>,
          ])} />
        </Painel>

        <Painel id="fornecedores" titulo="Insumos sem fornecedor preferencial" vazio={insumosSemFornecedor.length === 0 ? "Todos os insumos possuem fornecedor preferencial." : undefined}>
          <Tabela cabecalhos={["Insumo", "Ação"]} linhas={insumosSemFornecedor.map((insumo) => [
            insumo.especificacao,
            <Link key={insumo.id} href={`/cadastros/insumos?focus=${insumo.id}`} className="font-medium text-primary hover:underline">Definir fornecedor</Link>,
          ])} />
        </Painel>

        <Painel id="lotes" titulo="Lotes sem validade" vazio={lotesSemValidade.length === 0 ? "Todos os lotes ativos têm validade informada." : undefined}>
          <Tabela cabecalhos={["Lote", "Insumo", "Situação", "Ação"]} linhas={lotesSemValidade.map((lote) => [
            lote.codigo_lote ?? `Lote #${lote.id}`,
            one(lote.insumos)?.especificacao ?? "—",
            ROTULO_STATUS_LOTE[lote.status] ?? lote.status,
            <Link key={lote.id} href={`/estoque/lotes/${lote.id}`} className="font-medium text-primary hover:underline">Informar validade</Link>,
          ])} />
        </Painel>

        <Painel id="oferta" titulo="Análises indisponíveis ainda presentes em orçamento" vazio={analisesIndisponiveisEmOrcamento.length === 0 ? "Nenhum orçamento referencia análise inativa ou fora de oferta." : undefined}>
          <Tabela cabecalhos={["Análise", "Ativa", "Ofertável", "Ação"]} linhas={analisesIndisponiveisEmOrcamento.map((analise) => [
            analise.codigo,
            analise.ativo ? "sim" : "não",
            analise.ofertavel ? "sim" : "não",
            <Link key={analise.codigo} href={`/analises/${encodeURIComponent(analise.codigo)}`} className="font-medium text-primary hover:underline">Revisar análise</Link>,
          ])} />
        </Painel>
      </main>
    </div>
  );
}

function Resumo({ titulo, valor, detalhe, href }: { titulo: string; valor: number; detalhe: string; href: string }) {
  return (
    <a href={href} title={detalhe} className={`rounded-xl border px-3 py-2 shadow-sm transition hover:bg-muted/40 ${valor > 0 ? "border-warning-strong/30 bg-warning-soft/40" : "border-border bg-card"}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{titulo}</span>
        <span className={`text-lg font-semibold tabular-nums ${valor > 0 ? "text-warning-strong" : "text-muted-foreground"}`}>{valor}</span>
      </span>
      <span className="block text-xs text-muted-foreground">{detalhe}</span>
    </a>
  );
}

/** `vazio`: texto de quando não há pendência; a seção vira uma linha, sem tabela. */
function Painel({ id, titulo, vazio, ajuda, children }: { id: string; titulo: string; vazio?: string; ajuda?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className={`mt-3 scroll-mt-24 rounded-xl border border-border bg-card px-4 shadow-sm ${vazio ? "py-2.5" : "py-4"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="flex items-center gap-1.5">
          {vazio && <Check className="size-4 shrink-0 text-success-strong" aria-hidden />}
          <h2 className="text-sm font-semibold">{titulo}</h2>
          {ajuda}
        </span>
        {vazio && <p className="text-xs text-muted-foreground">{vazio}</p>}
      </div>
      {!vazio && children}
    </section>
  );
}

function Tabela({ cabecalhos, linhas }: { cabecalhos: string[]; linhas: ReactNode[][] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-border">
      <Table cartaoNoCelular><TableHeader className="bg-muted/60"><TableRow className="hover:bg-transparent">{cabecalhos.map((cabecalho) => <TableHead key={cabecalho}>{cabecalho}</TableHead>)}</TableRow></TableHeader><TableBody>{linhas.map((linha, index) => <TableRow key={index}>{linha.map((celula, coluna) => <TableCell key={coluna} data-label={cabecalhos[coluna]}>{celula}</TableCell>)}</TableRow>)}</TableBody></Table>
    </div>
  );
}
