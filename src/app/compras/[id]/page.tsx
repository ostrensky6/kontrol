import Link from "next/link";
import { createClientUntyped } from "@/lib/supabase/server";
import { pode } from "@/lib/auth/permissao-efetiva";
import { frasePrecoDoCadastro, precosDaChegada, type PrecoGravado } from "@/lib/compras/preco-chegada";
import { rotuloCodigoFabricante } from "@/lib/pedido/codigo-fabricante";
import {
  adicionarItemPedido,
  definirFornecedorCompra,
  removerItemPedido,
} from "@/lib/actions/compras";
import { PedidoAcoes } from "@/components/compras/PedidoAcoes";
import { FormComMensagem } from "@/components/pedido/FormComMensagem";
import { SubmitButton } from "@/components/common/SubmitButton";
import { ScannerRecebimentoCompra } from "@/components/compras/ScannerRecebimentoCompra";
import { LeituraDeRotulo } from "@/components/estoque/LerRotuloComIa";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";
import { Breadcrumbs } from "@/components/common/Breadcrumbs";
import { HelpTip } from "@/components/common/HelpTip";
import { listarEventos } from "@/lib/actions/eventos";
import { Timeline } from "@/components/common/Timeline";
import { formatDate, formatDateTime, formatNumber as fmt, formatCurrency as brl, hojeIso } from "@/lib/formatters";
import { emFrascos, rotuloQuantidadeItem } from "@/lib/estoque/quantidade-compra";
import { compraAceitaChegada } from "@/lib/pedido/chegada-pela-compra";
import {
  compraSemFornecedor,
  hrefDoPedidoQueConduz,
  pedidoMostraPainelDaCompra,
  pedidoQueConduzCompra,
} from "@/lib/pedido/compra-do-pedido";
import { pedidoInternoNumero, pedidoQueSeguraCompra } from "@/lib/pedido/status";
import { prazoRecebimentoObservado } from "@/lib/pedido/prazo-recebimento";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura, semRegistro } from "@/lib/supabase/leitura";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";
// ler o rótulo pela IA pode levar quase um minuto
export const maxDuration = 60;

const STATUS: Record<string, string> = {
  solicitado: "Solicitado",
  aprovado: "Aprovado",
  enviado: "Enviado",
  em_transito: "Em trânsito",
  recebido: "Recebido",
  cancelado: "Cancelado",
};

const DESTINO_PENDENCIA: Record<string, string> = {
  nova_compra: "nova compra",
  desistencia: "desistência",
  atendido_outra_forma: "atendido de outra forma",
};

type InsumoDoItem = {
  especificacao: string | null;
  unidade: string | null;
  codigo_fabricante?: string | null;
  tipo_embalagem?: string | null;
  custo_unitario?: number | null;
  quantidade_embalagem?: number | null;
};

type PedidoCompraItemRow = {
  id: number;
  quantidade: number;
  quantidade_recebida: number | null;
  divergencia_recebimento: string | null;
  custo_unitario_estimado: number | null;
  lote_id: number | null;
  pedido_interno_item_id: number | null;
  insumo_id: number | null;
  quantidade_em: string | null;
  conteudo_embalagem: number | null;
  quantidade_nao_atendida: number | null;
  destino_pendencia: string | null;
  compra_pendencia_id: number | null;
  insumos: InsumoDoItem | null;
  pedidos_internos_itens?: { pedido_interno_id: number | null; fornecedor_sugerido: string | null } | null;
  pedidos_compra_item_recebimentos?: CompraItemRecebimento[] | null;
};

type CompraItemRecebimento = {
  id: number;
  lote_id: number;
  quantidade: number;
  codigo_lote: string | null;
  validade: string | null;
  responsavel: string | null;
  recebido_em: string;
  /** recebimento desfeito (0127): não conta no recebido, fica só como histórico */
  estornado_em: string | null;
  /** preço do cadastro antes e depois desta chegada (0205) */
  preco_cadastro_anterior: PrecoGravado | null;
  preco_cadastro_novo: PrecoGravado | null;
};

type PedidoCompraItensQuery = {
  select: (columns: string, options: { count: "exact" }) => {
    eq: (column: string, value: number) => {
      order: (column: string) => PromiseLike<{ data: PedidoCompraItemRow[] | null; count: number | null; error: unknown }>;
    };
  };
};

function formatarDuracao(ms: number) {
  if (ms > 0 && ms < 60_000) return "Menos de 1 min";
  const minutos = Math.floor(ms / 60_000);
  const dias = Math.floor(minutos / 1440);
  const horas = Math.floor(minutos / 60) % 24;
  return [dias ? `${fmt(dias)} d` : "", horas ? `${horas} h` : "", `${minutos % 60} min`].filter(Boolean).join(" ");
}

export default async function PedidoDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const leitura = novaLeitura("/compras/[id]");
  const { id } = await params;
  const pedidoId = Number(id);
  const supabase = await createClientUntyped();

  const { data: pedido } = await leitura.de("compras", supabase
    .from("pedidos_compra")
    .select("*, fornecedores(nome)")
    .eq("id", pedidoId)
    .single());
  if (!pedido) semRegistro(leitura);

  const semFornecedor = pedido.status === "solicitado" && pedido.fornecedor_id == null;
  const [consultaItens, { data: insumos }, podeAprovar, podeReceber, podeCancelar, podeSolicitar, { data: locais }, { data: fornecedores }] = await Promise.all([
    leitura.de("itens das compras", (supabase.from("pedidos_compra_itens") as unknown as PedidoCompraItensQuery)
      .select("id, quantidade, quantidade_recebida, divergencia_recebimento, custo_unitario_estimado, lote_id, pedido_interno_item_id, insumo_id, quantidade_em, conteudo_embalagem, quantidade_nao_atendida, destino_pendencia, compra_pendencia_id, insumos(especificacao, unidade, codigo_fabricante, tipo_embalagem, custo_unitario, quantidade_embalagem), pedidos_internos_itens(pedido_interno_id, fornecedor_sugerido), pedidos_compra_item_recebimentos(id, lote_id, quantidade, codigo_lote, validade, responsavel, recebido_em, estornado_em, preco_cadastro_anterior, preco_cadastro_novo)", { count: "exact" })
      .eq("pedido_id", pedidoId)
      .order("id")),
    leitura.de("insumos", supabase.from("insumos").select("id, especificacao, codigo_fabricante").eq("ativo", true).order("especificacao")),
    pode("compras.aprovar"),
    pode("compras.receber"),
    pode("compras.cancelar"),
    pode("compras.solicitar"),
    leitura.de("locais", supabase.from("locais").select("id, nome").order("nome")),
    semFornecedor
      ? leitura.de("fornecedores", supabase.from("fornecedores").select("id, nome, ativo").order("nome"))
      : Promise.resolve({ data: [] as { id: number; nome: string; ativo: boolean }[] }),
  ]);
  const { data: itens } = consultaItens;
  // SELECT autenticado sem recorte de linhas para itens (0014) e livro (0092).
  const prazo = prazoRecebimentoObservado(pedido, { ...consultaItens, escopoComprovado: true });
  const prazoSemDuracao = {
    cancelada: "Compra cancelada. Fora da amostra.",
    nao_recebida: "O recebimento integral ainda não foi registrado.",
    consulta_ou_escopo_incompleto: "Prazo indisponível. A consulta dos itens e recebimentos não está completa.",
    livro_incompleto_ou_inconsistente: "O livro formal não comprova o recebimento integral desta compra.",
    data_invalida_ou_invertida: "As datas registradas não permitem calcular o prazo.",
    pendencia: "Há itens com pendência. O recebimento integral não foi comprovado.",
  };

  // D1 (0130): compra que nasceu de pedido interno só é aprovada/enviada depois
  // que o pedido chega a "Aprovado para compra". O banco garante; aqui só
  // explicamos em vez de mostrar um botão que seria recusado.
  const idsInternosDosItens = [
    ...new Set(
      (itens ?? [])
        .map((it) => it.pedidos_internos_itens?.pedido_interno_id)
        .filter((v): v is number => v != null),
    ),
  ];
  const { data: internosDaCompra } = await leitura.de("pedidos", supabase
    .from("pedidos_internos")
    .select("id, status")
    .or(
      idsInternosDosItens.length > 0
        ? `pedido_compra_id.eq.${pedidoId},id.in.(${idsInternosDosItens.join(",")})`
        : `pedido_compra_id.eq.${pedidoId}`,
    ));
  const pedidosDeOrigem = (internosDaCompra ?? []) as { id: number; status: string | null }[];
  const pedidoInternoPendente = pedidoQueSeguraCompra(pedidosDeOrigem);
  // Compra única na tela (17/11/2026): a compra que nasceu de pedido é conduzida
  // no pedido; aqui ela fica para consulta, impressão e chegada. A compra sem
  // pedido (pendência de outra compra) continua com os botões dela.
  const pedidoCondutor = pedidoQueConduzCompra(pedidosDeOrigem);
  const semFornecedorNoPedido = pedidoCondutor != null && compraSemFornecedor(pedido);
  // antes de "Fechamento de compra" o pedido ainda não mostra o quadro "Compra"
  const quadroNoPedido = pedidoCondutor != null && pedidoMostraPainelDaCompra(pedidoCondutor.status);

  const eventos = await listarEventos("pedido_compra", pedidoId, leitura);
  const editavel = pedido.status === "solicitado" && podeSolicitar;
  const hoje = hojeIso();
  const atrasada =
    ["aprovado", "enviado", "em_transito"].includes(pedido.status) &&
    pedido.data_prevista_entrega != null &&
    pedido.data_prevista_entrega < hoje;
  const recebivel = compraAceitaChegada(pedido.status) && podeReceber;
  const podeLerRotulo = recebivel && (await funcaoIaDisponivel("ler_rotulo"));
  const forn = (pedido.fornecedores as { nome: string | null } | null)?.nome;
  const total = (itens ?? []).reduce(
    (a, it) => a + Number(it.quantidade) * Number(it.custo_unitario_estimado ?? 0),
    0,
  );
  // Compra nascida de pedido interno: se todos os itens sugerem o mesmo
  // fornecedor e ele está cadastrado (mesmo nome, sem diferenciar maiúsculas),
  // ele vem pré-selecionado. A gravação continua sendo escolha de quem edita.
  const listaFornecedores = ((fornecedores ?? []) as { id: number; nome: string; ativo: boolean | null }[]);
  const sugestoesFornecedor = new Set(
    (itens ?? []).map((it) => it.pedidos_internos_itens?.fornecedor_sugerido?.trim().toLocaleLowerCase("pt-BR") ?? ""),
  );
  const nomeSugerido = sugestoesFornecedor.size === 1 ? [...sugestoesFornecedor][0] : "";
  const fornecedorSugerido = nomeSugerido
    ? listaFornecedores.find((f) => f.nome.trim().toLocaleLowerCase("pt-BR") === nomeSugerido) ?? null
    : null;
  const inp = "rounded-md border border-input bg-card px-2 py-1.5 text-sm font-medium text-brand-700 dark:text-brand-300"; // §8.2: entrada em azul

  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <AvisoLeitura falhas={leitura.falhas} />
        <Breadcrumbs items={[{ label: "Compras", href: "/compras" }, { label: `Compra #${pedido.id}` }]} />
        {/* rodada 13: o topo da compra segue o do pedido: um cartão com os dados em caixinhas */}
        <div className="mt-2 rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">Compra #{pedido.id}</h1>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                {STATUS[pedido.status] ?? pedido.status}
              </span>
              {atrasada && (
                <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger-strong">
                  Atrasada
                </span>
              )}
            </div>
            <Link href={`/compras/${pedidoId}/imprimir`} className="rounded-md border border-input px-3 py-1.5 text-sm font-medium hover:bg-muted">
              Imprimir / PDF
            </Link>
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Dados da compra" data-testid="compra-fatos">
            {forn && <FatoCompra rotulo="Fornecedor">{forn}</FatoCompra>}
            {pedido.projeto && <FatoCompra rotulo="Projeto">{pedido.projeto}</FatoCompra>}
            <FatoCompra rotulo="Solicitante">{pedido.solicitante ?? "—"}</FatoCompra>
            {pedido.aprovador && <FatoCompra rotulo="Aprovado por">{pedido.aprovador}</FatoCompra>}
            {pedido.data_prevista_entrega && <FatoCompra rotulo="Previsão">{formatDate(pedido.data_prevista_entrega)}</FatoCompra>}
          </ul>
          {pedido.compra_origem_id != null && (
            <p className="mt-2 text-sm text-muted-foreground">
              Repõe o que faltou na{" "}
              <Link href={`/compras/${pedido.compra_origem_id}`} className="text-primary hover:underline">
                compra #{pedido.compra_origem_id}
              </Link>
              .
            </p>
          )}
        </div>

        <section aria-labelledby="prazo-recebimento" className="mt-4 rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <div className="flex items-center gap-0.5">
            <h2 id="prazo-recebimento" className="font-semibold">Da compra à chegada completa</h2>
            <HelpTip title="O que este prazo mede">
              Da criação da compra ao registro da chegada completa no livro. A chegada física, a tramitação do pedido ou
              da Funpar e o prazo total do processo ficam fora deste intervalo.
            </HelpTip>
          </div>
          {prazo.estado === "observado" ? (
            <>
              <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Início · criação</dt>
                  <dd><time dateTime={prazo.inicioEm}>{formatDateTime(prazo.inicioEm)}</time></dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Fim · registro integral</dt>
                  <dd><time dateTime={prazo.fimEm}>{formatDateTime(prazo.fimEm)}</time></dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Duração observada</dt>
                  <dd className="font-medium tabular-nums">{formatarDuracao(prazo.duracaoMs)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">
                Origem: livro formal de recebimentos · Amostra: {prazo.n} compra · Fonte financiadora não identificada.
                Este tempo observado não é uma estimativa de fornecedor.
              </p>
            </>
          ) : (
            <p className="mt-1 text-muted-foreground">{prazoSemDuracao[prazo.motivo]}</p>
          )}
        </section>

        {pedidoCondutor && (
          <p
            role="note"
            data-testid="compra-conduzida-no-pedido"
            className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm"
          >
            <span>
              {quadroNoPedido
                ? `Esta compra nasceu do pedido ${pedidoInternoNumero(pedidoCondutor.id)} e é conduzida lá: fornecedor, envio ao fornecedor e pendência ficam no quadro “Compra” do pedido. Esta tela serve para consulta e impressão.`
                : `Esta compra nasceu do pedido ${pedidoInternoNumero(pedidoCondutor.id)} e segue com ele: é aprovada junto com o pedido e o fornecedor vem do orçamento escolhido. O quadro “Compra” aparece no pedido na etapa “Fechamento de compra”. Esta tela serve para consulta e impressão.`}
            </span>
            <Link
              href={hrefDoPedidoQueConduz(pedidoCondutor)}
              className="rounded-md border border-input bg-card px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              Abrir o pedido {pedidoInternoNumero(pedidoCondutor.id)}
            </Link>
          </p>
        )}

        {semFornecedorNoPedido && pedidoCondutor && (
          <p role="note" className="mt-3 rounded-lg border border-warning-strong/30 bg-warning-soft px-4 py-3 text-sm">
            <b className="font-semibold text-warning-strong">Compra sem fornecedor.</b>{" "}
            {quadroNoPedido
              ? "O fornecedor é definido no quadro “Compra” do"
              : "O fornecedor vem do orçamento escolhido no pedido. Se ele trouxer só o nome digitado, o quadro “Compra” pede o fornecedor depois da aprovação final do"}{" "}
            <Link href={hrefDoPedidoQueConduz(pedidoCondutor)} className="font-medium text-primary hover:underline">
              pedido {pedidoInternoNumero(pedidoCondutor.id)}
            </Link>
            .
          </p>
        )}

        {semFornecedor && !pedidoCondutor && (
          <section
            aria-labelledby="compra-sem-fornecedor"
            className="mt-4 rounded-lg border border-warning-strong/30 bg-warning-soft px-4 py-3 text-sm"
          >
            <h2 id="compra-sem-fornecedor" className="font-semibold text-warning-strong">
              Compra sem fornecedor
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {fornecedorSugerido
                ? `Todos os itens sugerem ${fornecedorSugerido.nome}. Confirme para que ele saia no pedido impresso.`
                : "Defina o fornecedor antes de aprovar: sem ele o pedido impresso sai incompleto."}
            </p>
            {editavel || podeAprovar ? (
              listaFornecedores.length > 0 ? (
                <FormComMensagem action={definirFornecedorCompra} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="pedido_id" value={pedidoId} />
                  <div>
                    <label htmlFor="compra-fornecedor" className="block text-xs text-muted-foreground/80">
                      Fornecedor
                    </label>
                    <select
                      id="compra-fornecedor"
                      name="fornecedor_id"
                      required
                      defaultValue={fornecedorSugerido ? String(fornecedorSugerido.id) : ""}
                      className={inp}
                    >
                      <option value="" disabled>Selecione…</option>
                      {listaFornecedores
                        .filter((f) => f.ativo !== false || f.id === fornecedorSugerido?.id)
                        .map((f) => (
                          <option key={f.id} value={f.id}>{f.nome}</option>
                        ))}
                    </select>
                  </div>
                  <SubmitButton size="sm" pendingLabel="Salvando…">Definir fornecedor</SubmitButton>
                </FormComMensagem>
              ) : (
                <p className="mt-2 text-xs">
                  Nenhum fornecedor cadastrado.{" "}
                  <Link href="/cadastros/fornecedores" className="text-primary hover:underline">Cadastrar fornecedor</Link>
                </p>
              )
            ) : null}
          </section>
        )}

        {/* itens */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">Itens</h2>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
            <Table cartaoNoCelular>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Insumo</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Qtd</TableHead>
                  <TableHead className="text-right">Custo est.</TableHead>
                  <TableHead className="text-center">
                    <span className="inline-flex items-center gap-1">
                      Recebido
                      <HelpTip title="Recebimento do item">
                        <p>
                          O item pode chegar <b>em partes</b>. Cada entrega vira um lote já disponível no estoque,
                          listado aqui com número, validade e responsável.
                        </p>
                        <p>A compra só fica como Recebida quando todos os itens chegam.</p>
                        <p>Para desfazer uma entrega registrada por engano, abra o lote e use <b>Estornar recebimento</b>.</p>
                      </HelpTip>
                    </span>
                  </TableHead>
                  {(editavel || recebivel) && <TableHead className="text-right">Ação</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(itens ?? []).map((it) => {
                  const ins = it.insumos as InsumoDoItem | null;
                  const recebimentos = (it.pedidos_compra_item_recebimentos ?? [])
                    .slice()
                    .sort((a, b) => Date.parse(b.recebido_em) - Date.parse(a.recebido_em));
                  return (
                    <TableRow key={it.id}>
                      <TableCell className="min-w-36 max-w-xs" title={ins?.especificacao ?? ""}>
                        <span className="block truncate">{ins?.especificacao}</span>
                        {ins?.codigo_fabricante ? (
                          <span className="block text-xs text-muted-foreground">
                            Código do fabricante: <span className="font-mono">{ins.codigo_fabricante}</span>
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell data-label="Origem" className="text-muted-foreground">
                        {it.pedidos_internos_itens?.pedido_interno_id ? (
                          <Link href={`/pedido/${it.pedidos_internos_itens.pedido_interno_id}`} className="text-primary hover:underline">
                            Pedido #{it.pedidos_internos_itens.pedido_interno_id}
                          </Link>
                        ) : "—"}
                      </TableCell>
                      <TableCell data-label="Qtd" className="whitespace-nowrap text-right tabular-nums">{rotuloQuantidadeItem(it, ins)}</TableCell>
                      <TableCell data-label="Custo est." className="whitespace-nowrap text-right tabular-nums">{brl(it.custo_unitario_estimado)}</TableCell>
                      <TableCell data-label="Recebido" className="text-center">
                        {Number(it.quantidade_recebida ?? 0) > 0 || recebimentos.length > 0 ? (
                          <span className="inline-flex flex-col items-center gap-0.5">
                            {Number(it.quantidade_recebida ?? 0) > 0 ? (
                              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-800 dark:bg-brand-950/50 dark:text-brand-300">
                                {Number(it.quantidade_recebida) >= Number(it.quantidade)
                                  ? `✓ recebido (${rotuloQuantidadeItem(it, ins, it.quantidade_recebida)})`
                                  : `parcial: ${fmt(it.quantidade_recebida)} de ${rotuloQuantidadeItem(it, ins)}`}
                              </span>
                            ) : (
                              // todos os recebimentos foram estornados: o item voltou a aguardar
                              <span className="text-xs text-muted-foreground/80">nada recebido</span>
                            )}
                            {it.divergencia_recebimento && (
                              <span className="text-[10px] text-warning-strong">
                                {it.divergencia_recebimento}
                              </span>
                            )}
                            {it.destino_pendencia && (
                              <span className="text-[10px] text-muted-foreground">
                                Faltou {rotuloQuantidadeItem(it, ins, it.quantidade_nao_atendida)}:{" "}
                                {it.destino_pendencia === "nova_compra" && it.compra_pendencia_id ? (
                                  <Link href={`/compras/${it.compra_pendencia_id}`} className="text-primary hover:underline">
                                    nova compra #{it.compra_pendencia_id}
                                  </Link>
                                ) : (
                                  DESTINO_PENDENCIA[it.destino_pendencia] ?? it.destino_pendencia
                                )}
                              </span>
                            )}
                            {recebimentos.length > 0 && (
                              <span className="mt-1 w-full space-y-0.5 text-left text-[10px] text-muted-foreground">
                                {recebimentos.map((recebimento) => {
                                  const mudouPreco = frasePrecoDoCadastro(recebimento.preco_cadastro_anterior, recebimento.preco_cadastro_novo);
                                  return (
                                  <span
                                    key={recebimento.id}
                                    className="block"
                                    title={
                                      recebimento.estornado_em
                                        ? `Recebimento estornado em ${formatDateTime(recebimento.estornado_em)}: não conta no recebido.`
                                        : undefined
                                    }
                                  >
                                    <span className={recebimento.estornado_em ? "line-through opacity-70" : undefined}>
                                      <Link href={`/estoque/lotes/${recebimento.lote_id}`} className="text-primary hover:underline">
                                        Lote {recebimento.codigo_lote ?? `#${recebimento.lote_id}`}
                                      </Link>{" "}
                                      · {rotuloQuantidadeItem(it, ins, recebimento.quantidade)}
                                      {recebimento.validade ? ` · val. ${formatDate(recebimento.validade)}` : ""}
                                      {recebimento.responsavel ? ` · ${recebimento.responsavel}` : ""}
                                      {` · ${formatDateTime(recebimento.recebido_em)}`}
                                      {mudouPreco ? ` · ${mudouPreco}` : ""}
                                    </span>
                                    {recebimento.estornado_em && (
                                      <span className="ml-1 rounded bg-danger-soft px-1 py-px font-semibold text-danger-strong">
                                        estornado
                                      </span>
                                    )}
                                  </span>
                                  );
                                })}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/80">—</span>
                        )}
                      </TableCell>
                      {(editavel || recebivel) && (
                        <TableCell data-label="Ação" className="text-right">
                          {editavel && (
                            <FormComMensagem action={removerItemPedido} className="inline">
                              <input type="hidden" name="item_id" value={it.id} />
                              <input type="hidden" name="pedido_id" value={pedidoId} />
                              <button className="text-xs text-danger-strong hover:underline">Remover</button>
                            </FormComMensagem>
                          )}
                          {recebivel && Number(it.quantidade_recebida ?? 0) < Number(it.quantidade) && (
                            <LeituraDeRotulo ligada={podeLerRotulo}>
                              <ScannerRecebimentoCompra
                                item={{
                                  id: it.id,
                                  pedidoId,
                                  quantidade: Number(it.quantidade),
                                  quantidadeRecebida: Number(it.quantidade_recebida ?? 0),
                                  insumoId: it.insumo_id,
                                  insumoDescricao: ins?.especificacao ?? null,
                                  unidade: ins?.unidade ?? null,
                                  emFrascos: emFrascos(it),
                                  conteudoEmbalagem: it.conteudo_embalagem == null ? null : Number(it.conteudo_embalagem),
                                  tipoEmbalagem: ins?.tipo_embalagem ?? null,
                                  ...precosDaChegada(it, ins),
                                }}
                                locais={((locais ?? []) as { id: number; nome: string | null }[]).map((local) => ({
                                  id: Number(local.id),
                                  nome: local.nome ?? `Local #${local.id}`,
                                }))}
                              />
                            </LeituraDeRotulo>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
                {(itens ?? []).length === 0 && (
                  <TableRow><TableCell colSpan={6} className="py-6 text-center text-muted-foreground/80">Nenhum item.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-right text-sm text-muted-foreground">Total estimado: <b>{brl(total)}</b></p>

          {editavel && (
            <FormComMensagem action={adicionarItemPedido} className="mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="pedido_id" value={pedidoId} />
              <div>
                <label htmlFor="adicionarItemPedido-insumo_id" className="block text-xs text-muted-foreground/80">Insumo</label>
                <select id="adicionarItemPedido-insumo_id" name="insumo_id" className={inp} defaultValue="">
                  <option value="" disabled>Selecione…</option>
                  {(insumos ?? []).map((i) => (
                    <option key={i.id} value={i.id}>{[i.especificacao, rotuloCodigoFabricante(i.codigo_fabricante)].filter(Boolean).join(" · ")}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adicionarItemPedido-quantidade" className="block text-xs text-muted-foreground/80">Embalagens</label>
                <input id="adicionarItemPedido-quantidade" name="quantidade" type="number" min="1" step="1" className={`${inp} w-24`} />
              </div>
              <div>
                <label htmlFor="adicionarItemPedido-custo_unitario_estimado" className="block text-xs text-muted-foreground/80">Custo est. por embalagem</label>
                <input id="adicionarItemPedido-custo_unitario_estimado" name="custo_unitario_estimado" type="number" min="0" step="0.01" className={`${inp} w-28`} />
              </div>
              <button className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Adicionar</button>
            </FormComMensagem>
          )}
        </section>

        {/* ações de status */}
        <section className="mt-8">
          <PedidoAcoes
            pedidoId={pedidoId}
            status={pedido.status}
            podeAprovar={podeAprovar}
            podeCancelar={podeCancelar}
            temRecebimento={(itens ?? []).some(
              (item) => Number(item.quantidade_recebida ?? 0) > 0 || item.lote_id != null,
            )}
            pedidoInternoPendente={pedidoInternoPendente}
            conduzidaNoPedido={pedidoCondutor != null}
          />
        </section>

        <section className="mt-8 rounded-xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-sm font-semibold">Linha do tempo</h2>
          <div className="mt-3">
            <Timeline eventos={eventos} />
          </div>
        </section>
      </main>
    </div>
  );
}

/** Um dado da compra numa caixinha, como no topo do pedido. */
function FatoCompra({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-1 text-xs text-foreground">
      <span className="mr-1 text-muted-foreground">{rotulo}:</span>
      <span className="font-medium">{children}</span>
    </li>
  );
}
