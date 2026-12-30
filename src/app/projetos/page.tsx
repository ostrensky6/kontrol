import Link from "next/link";
import { createClient, createClientUntyped } from "@/lib/supabase/server";
import { HelpTip } from "@/components/common/HelpTip";
import { formatCompactCurrency, formatCurrency, formatDate, hojeIso } from "@/lib/formatters";
import { STATUS_PROJETO } from "./_lib/status";
import { coordenadorDoProjeto, type UsuarioCoordenador } from "./_lib/responsavel";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";
import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STATUS_PEDIDO_ENCERRADO } from "@/lib/pedido/etapas";
import { lerDadosDoPainel } from "@/lib/projetos/painel-leitura";
import { comprometidoPorMes, numerosPorProjeto, prazoDecorrido, usoDoPrevisto } from "@/lib/projetos/painel";
import { BarraAndamento, LinhaDoTempo, NumeroDestaque } from "@/components/projetos/PainelBlocos";
import {
  COR_COMPROMETIDO,
  COR_CONSUMIDO,
  COR_PREVISTO,
  GraficoComparativo,
  GraficoPorMes,
  Quadro,
} from "@/components/projetos/PainelGraficos";

// compra recebida ou cancelada já não está em andamento (mesma régua da lista de Compras)
const STATUS_COMPRA_ENCERRADA = ["recebido", "cancelado"];

export const dynamic = "force-dynamic";

/** Coluna que no celular fica só na página do projeto. */
const soNoComputador = "max-md:hidden";

export default async function ProjetosPage() {
  const leitura = novaLeitura("/projetos");
  const supabase = await createClient();
  const [{ data: projetos }, { data: clientes }, { data: usuarios }, { data: pedidosAbertos }, { data: comprasAbertas }] = await Promise.all([
    leitura.de("projetos", supabase
      .from("projetos")
      .select("id, nome, cliente_id, responsavel, coordenador, coordenador_nome, status, data_inicio, data_fim")
      .order("criado_em", { ascending: false })),
    leitura.de("clientes", supabase.from("clientes").select("id, nome")),
    // quem aprova os pedidos do projeto é o usuário indicado como coordenador (0136/0169)
    leitura.de("pessoas", supabase.from("perfis").select("id, nome, email, suspenso")),
    // o que está em andamento em cada projeto: só os ids, para contar
    leitura.de("pedidos", supabase
      .from("pedidos_internos")
      .select("id, projeto_id")
      .not("projeto_id", "is", null)
      .not("status", "in", `(${STATUS_PEDIDO_ENCERRADO.join(",")})`)),
    leitura.de("compras", supabase
      .from("pedidos_compra")
      .select("id, projeto_id")
      .not("projeto_id", "is", null)
      .not("status", "in", `(${STATUS_COMPRA_ENCERRADA.join(",")})`)),
  ]);
  const contar = (linhas: { projeto_id: number | null }[] | null) => {
    const m = new Map<number, number>();
    for (const l of linhas ?? []) if (l.projeto_id != null) m.set(l.projeto_id, (m.get(l.projeto_id) ?? 0) + 1);
    return m;
  };
  const pedidosPorProjeto = contar(pedidosAbertos);
  const comprasPorProjeto = contar(comprasAbertas);
  const perfis = (usuarios ?? []) as UsuarioCoordenador[];
  // coordenador_id ainda não está nos tipos gerados: lido à parte
  const { data: coordenadores } = await (await createClientUntyped()).from("projetos").select("id, coordenador_id");
  const coordenadorPorProjeto = new Map(
    ((coordenadores ?? []) as { id: number; coordenador_id: string | null }[]).map((c) => [c.id, c.coordenador_id]),
  );
  const coordenadorDe = (p: { id: number; responsavel?: string | null; coordenador_nome?: string | null; coordenador?: string | null }) =>
    coordenadorDoProjeto({ ...p, coordenador_id: coordenadorPorProjeto.get(p.id) ?? null }, perfis);
  const semCoordenador = (projetos ?? []).filter(
    (p) => !["concluido", "cancelado"].includes(p.status) && coordenadorDe(p).situacao !== "ok",
  ).length;

  const clienteNome = new Map((clientes ?? []).map((c) => [c.id, c.nome]));

  // painel (05/12/2026): só o que o app já registra, sem pedir dado novo
  const hoje = hojeIso();
  const dados = await lerDadosDoPainel(supabase, leitura);
  const numeros = numerosPorProjeto(dados.propostas, dados.lancamentos, dados.consumos);
  const zero = { orcado: 0, custoPrevisto: 0, propostas: 0, comprometido: 0, consumido: 0 };
  const numerosDe = (id: number) => numeros.get(id) ?? zero;
  const lista = projetos ?? [];
  const emAberto = lista.filter((p) => !["concluido", "cancelado"].includes(p.status));
  const ativos = lista.filter((p) => p.status === "ativo").length;
  const soma = (campo: keyof typeof zero) => [...numeros.values()].reduce((a, n) => a + n[campo], 0);
  const totalPedidosAbertos = [...pedidosPorProjeto.values()].reduce((a, n) => a + n, 0);
  const totalComprasAbertas = [...comprasPorProjeto.values()].reduce((a, n) => a + n, 0);
  const comparativo = lista
    .map((p) => ({ nome: p.nome, ...numerosDe(p.id) }))
    .map((n) => ({ nome: n.nome, previsto: n.custoPrevisto, comprometido: n.comprometido, consumido: n.consumido }))
    .filter((n) => n.previsto + n.comprometido + n.consumido > 0)
    .sort((a, b) => b.previsto + b.comprometido + b.consumido - (a.previsto + a.comprometido + a.consumido))
    .slice(0, 8);
  const porMes = comprometidoPorMes(dados.lancamentos, hoje);
  const naLinhaDoTempo = emAberto
    .filter((p) => p.data_inicio && p.data_fim)
    .map((p) => ({ id: p.id, nome: p.nome, inicio: p.data_inicio as string, fim: p.data_fim as string, status: p.status }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <h1 className="text-xl font-semibold tracking-tight">Projetos</h1>
            <HelpTip title="Projetos">
              <p>Painel dos projetos: orçamento, pedidos, compras e consumo do estoque, com o que já está registrado no app.</p>
              <p>
                <b>Custo previsto</b> é o custo técnico das propostas aprovadas em vigor (sem impostos nem
                margem). <b>Comprometido</b> é o que já se pediu: a cotação escolhida ou, sem ela, o
                orçamento prévio do pedido; compra com fornecedor fora de pedido entra pela estimativa.{" "}
                <b>Consumido</b> é o que os planejamentos do projeto já baixaram do estoque, pelo custo do lote.
              </p>
              <p>O app não guarda o valor pago na nota fiscal, então o comprometido é a leitura do gasto.</p>
              <p>
                <b>Em andamento</b> conta os pedidos e as compras do projeto que ainda não foram
                concluídos nem cancelados.
              </p>
              <p>
                O <b>coordenador</b> é o usuário que aprova os pedidos do projeto. Projeto sem
                coordenador não consegue enviar pedido para aprovação. O nome escrito no campo
                “Responsável técnico” é só informativo.
              </p>
            </HelpTip>
          </div>
          <Link
            href="/cadastros/projetos"
            className="inline-flex min-h-9 items-center rounded-md border border-input bg-card px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Cadastrar / editar projetos
          </Link>
        </div>

        {semCoordenador > 0 && (
          <div
            data-testid="projetos-sem-coordenador"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-strong/40 bg-warning-soft px-4 py-3 text-sm text-warning-strong"
          >
            <p>
              <b>
                {semCoordenador} {semCoordenador === 1 ? "projeto em aberto está" : "projetos em aberto estão"} sem coordenador.
              </b>{" "}
              Os pedidos {semCoordenador === 1 ? "dele" : "deles"} não seguem para aprovação.
            </p>
            <Link href="/cadastros/projetos" className="font-semibold underline">
              Indicar coordenador
            </Link>
          </div>
        )}

        <div data-testid="painel-projetos" className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <NumeroDestaque
            rotulo="Projetos ativos"
            valor={String(ativos)}
            detalhe={`${emAberto.length} em aberto de ${lista.length}`}
          />
          <NumeroDestaque
            rotulo="Orçado (aprovado)"
            valor={formatCompactCurrency(soma("orcado"))}
            detalhe={`custo previsto ${formatCompactCurrency(soma("custoPrevisto"))}`}
            cor={COR_PREVISTO}
          />
          <NumeroDestaque
            rotulo="Comprometido"
            valor={formatCompactCurrency(soma("comprometido"))}
            detalhe="pedidos e compras, sem cancelados"
            cor={COR_COMPROMETIDO}
          />
          <NumeroDestaque
            rotulo="Consumido do estoque"
            valor={formatCompactCurrency(soma("consumido"))}
            detalhe="baixas dos planejamentos"
            cor={COR_CONSUMIDO}
          />
          <NumeroDestaque
            rotulo="Em andamento"
            valor={`${totalPedidosAbertos + totalComprasAbertas}`}
            detalhe={`${totalPedidosAbertos} ${totalPedidosAbertos === 1 ? "pedido" : "pedidos"} · ${totalComprasAbertas} ${totalComprasAbertas === 1 ? "compra" : "compras"}`}
          />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Quadro titulo="Custo previsto x comprometido x consumido" descricao="Os 8 projetos com mais valor. Valores em reais.">
            <GraficoComparativo
              linhas={comparativo}
              rotuloCategoria="Projeto"
              vazio="Nenhum projeto tem proposta aprovada, pedido, compra ou consumo registrado ainda."
            />
          </Quadro>
          <Quadro titulo="Comprometido por mês" descricao="Pedidos e compras dos projetos nos últimos 12 meses, pela data do pedido.">
            <GraficoPorMes meses={porMes} />
          </Quadro>
        </div>

        <Quadro className="mt-4" titulo="Linha do tempo" descricao="Projetos em aberto com início e término no cadastro.">
          <LinhaDoTempo projetos={naLinhaDoTempo} hoje={hoje} />
        </Quadro>

        <div data-testid="tabela-projetos" className="mt-4 overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
          {(projetos ?? []).length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground/80">
              Nenhum projeto cadastrado.{" "}
              <Link href="/cadastros/projetos" className="text-brand-700 hover:underline dark:text-brand-300">
                Cadastrar o primeiro
              </Link>
              .
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Projeto</TableHead>
                  <TableHead className={soNoComputador}>Cliente</TableHead>
                  <TableHead>Coordenador</TableHead>
                  <TableHead>Em andamento</TableHead>
                  <TableHead className={cn("text-right", soNoComputador)}>Comprometido</TableHead>
                  <TableHead className={soNoComputador}>Uso do previsto</TableHead>
                  <TableHead className={soNoComputador}>Período</TableHead>
                  <TableHead className={soNoComputador}>Prazo decorrido</TableHead>
                  <TableHead className={soNoComputador}>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(projetos ?? []).map((p) => (
                  <TableRow
                    key={p.id}
                  >
                    <TableCell>
                      <Link href={`/projetos/${p.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                        {p.nome}
                      </Link>
                      <span className="block text-xs text-muted-foreground md:hidden">
                        {[
                          p.status ? STATUS_PROJETO[p.status]?.label ?? p.status : null,
                          p.cliente_id != null ? clienteNome.get(p.cliente_id) : null,
                        ].filter(Boolean).join(" · ")}
                      </span>
                    </TableCell>
                    <TableCell className={soNoComputador}>{p.cliente_id != null ? clienteNome.get(p.cliente_id) ?? "—" : "—"}</TableCell>
                    <TableCell>
                      {(() => {
                        const c = coordenadorDe(p);
                        if (c.situacao === "ok") return c.nome;
                        return (
                          <Link
                            href={`/cadastros/projetos?focus=${p.id}`}
                            className="inline-flex flex-col items-start"
                            title="Abrir o cadastro para indicar o coordenador"
                          >
                            <span className="inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-strong">
                              {c.situacao === "suspenso" ? "Coordenador suspenso" : "Sem coordenador"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {c.situacao === "suspenso" ? c.nome : c.escrito ? `escrito: ${c.escrito}` : "indicar"}
                            </span>
                          </Link>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const nPed = pedidosPorProjeto.get(p.id) ?? 0;
                        const nCom = comprasPorProjeto.get(p.id) ?? 0;
                        if (nPed + nCom === 0) return <span className="text-muted-foreground">Nada em andamento</span>;
                        return (
                          <Link href={`/projetos/${p.id}#projeto-pedidos`} className="tabular-nums text-brand-700 hover:underline dark:text-brand-300">
                            {[
                              nPed > 0 ? `${nPed} ${nPed === 1 ? "pedido" : "pedidos"}` : null,
                              nCom > 0 ? `${nCom} ${nCom === 1 ? "compra" : "compras"}` : null,
                            ].filter(Boolean).join(" · ")}
                          </Link>
                        );
                      })()}
                    </TableCell>
                    <TableCell className={cn("text-right tabular-nums", soNoComputador)} title={formatCurrency(numerosDe(p.id).comprometido)}>
                      {numerosDe(p.id).comprometido > 0 ? formatCompactCurrency(numerosDe(p.id).comprometido) : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className={soNoComputador}>
                      <BarraAndamento
                        fracao={usoDoPrevisto(numerosDe(p.id))}
                        rotulo={`Uso do custo previsto de ${p.nome}`}
                        semDados="sem proposta aprovada"
                      />
                    </TableCell>
                    <TableCell className={soNoComputador}>
                      {p.data_inicio || p.data_fim
                        ? `${formatDate(p.data_inicio)} → ${formatDate(p.data_fim)}`
                        : "—"}
                    </TableCell>
                    <TableCell className={soNoComputador}>
                      <BarraAndamento
                        fracao={["concluido", "cancelado"].includes(p.status) ? null : prazoDecorrido(p.data_inicio, p.data_fim, hoje)}
                        rotulo={`Prazo decorrido de ${p.nome}`}
                        semDados={["concluido", "cancelado"].includes(p.status) ? "encerrado" : "sem datas"}
                        alertaAcimaDe={0.999}
                      />
                    </TableCell>
                    <TableCell className={soNoComputador}>
                      {(() => {
                        if (!p.status) return <span className="text-muted-foreground">—</span>;
                        const s = STATUS_PROJETO[p.status] ?? { label: p.status, cls: "bg-muted text-muted-foreground" };
                        return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
                      })()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </main>
    </div>
  );
}
