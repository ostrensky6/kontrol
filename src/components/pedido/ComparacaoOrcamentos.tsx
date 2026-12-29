import { HelpTip } from "@/components/common/HelpTip";
import { IconeIa } from "@/components/ia/IconeIa";
import { BotaoLerDocumentos } from "@/components/ia/BotaoLerDocumentos";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { compararOrcamentosComIa } from "@/lib/actions/leitura-orcamento";
import { formatDate } from "@/lib/formatters";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";
import {
  compararOrcamentos,
  leituraGuardada,
  type CelulaComparada,
  type Comparacao,
  type LeituraOrcamento,
} from "@/lib/pedido/comparar-orcamentos";
import { lerLeituras } from "@/lib/pedido/leituras-dados";
import { precisaLer, type ItemComparado } from "@/lib/pedido/linhas-do-documento";
import type { Orcamento } from "@/lib/pedido/orcamentos";
import { createClientUntyped } from "@/lib/supabase/server";

/**
 * Orçamentos do pedido lado a lado, item por item. Quem pode usar a IA lê os
 * documentos uma vez; depois, todos que veem o pedido veem a comparação.
 */
export async function ComparacaoOrcamentos({ pedidoId, itens, orcamentos }: { pedidoId: number; itens: ItemComparado[]; orcamentos: Orcamento[] }) {
  const anexos = orcamentos.flatMap((orcamento) => (orcamento.anexo_id === null ? [] : [orcamento.anexo_id]));
  if (anexos.length < 2 || !itens.length) return null;
  const [guardadas, podeComparar] = await Promise.all([
    createClientUntyped().then((supabase) => lerLeituras(supabase, "orcamento", anexos)),
    funcaoIaDisponivel("comparar_orcamentos"),
  ]);
  if (!guardadas) {
    return <p className="mt-3 text-xs text-warning-strong">Não foi possível abrir a comparação dos orçamentos agora. Recarregue a página.</p>;
  }
  const leituras = new Map<number, LeituraOrcamento>();
  for (const { anexoId, dados } of guardadas) {
    const leitura = leituraGuardada(dados);
    if (leitura) leituras.set(anexoId, leitura);
  }
  if (!leituras.size && !podeComparar) return null;
  const faltaLer = anexos.filter((anexo) => precisaLer(leituras.get(anexo), itens)).length;
  const lidaEm = guardadas.map((leitura) => leitura.lidaEm ?? "").sort().at(-1);

  return (
    <section aria-label="Comparação item por item" data-testid="comparacao-orcamentos" className="mt-3 grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-1">
          <IconeIa className="size-4 shrink-0" />
          <h4 className="text-sm font-semibold">Comparação item por item</h4>
          <HelpTip title="Comparação item por item">
            <p>
              A inteligência artificial copia os itens de cada documento. O preço por unidade, o menor preço e o que falta são contas do Kontrol.
            </p>
            <p>A leitura fica guardada no pedido e todos que veem o pedido veem a comparação. Ela não escolhe o orçamento: confira no documento antes.</p>
          </HelpTip>
        </div>
        {lidaEm && <p className="text-xs text-muted-foreground">Lido em {formatDate(lidaEm)}. Confira no documento antes de escolher.</p>}
        {podeComparar && (
          <BotaoLerDocumentos
            ler={compararOrcamentosComIa.bind(null, pedidoId)}
            situacao={!leituras.size ? "nada" : faltaLer ? "falta" : "tudo"}
            rotulo="Comparar"
            rotuloDeNovo="Ler os orçamentos de novo"
            lendo="Lendo os orçamentos…"
            nota="Os documentos e a lista de itens vão para o provedor de inteligência artificial."
          />
        )}
      </div>
      {leituras.size > 0 && <TabelaComparacao comparacao={compararOrcamentos(itens, orcamentos, leituras)} />}
    </section>
  );
}

function TabelaComparacao({ comparacao: { colunas, linhas, destaques } }: { comparacao: Comparacao }) {
  const rodape: { rotulo: string; valor: (coluna: Comparacao["colunas"][number]) => string }[] = [
    { rotulo: "Total registrado", valor: (coluna) => coluna.total },
    { rotulo: "Frete", valor: (coluna) => coluna.frete ?? "Não lido" },
    { rotulo: "Entrega", valor: (coluna) => coluna.prazo ?? "Não informada" },
    { rotulo: "Itens do pedido", valor: (coluna) => (coluna.atendidos === null ? "Não lido" : `${coluna.atendidos} de ${linhas.length}`) },
  ];
  const comExtras = colunas.some((coluna) => coluna.foraDoPedido.length > 0);
  return (
    <>
      {destaques.length > 0 && (
        <ul className="grid gap-0.5 rounded-md bg-warning-soft px-3 py-2 text-xs font-medium text-warning-strong">
          {destaques.map((destaque) => (
            <li key={destaque}>{destaque}</li>
          ))}
        </ul>
      )}
      <div className="max-w-full overflow-x-auto rounded-md border border-border">
        <Table densidade="compacta" className="text-xs">
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="min-w-28 sm:min-w-32">Item do pedido</TableHead>
              {colunas.map((coluna) => (
                <TableHead key={coluna.id} scope="col" className="min-w-28 break-words text-foreground">
                  {coluna.fornecedor}
                  {coluna.escolhido && <span className="font-normal text-muted-foreground"> (escolhido)</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((linha) => (
              <TableRow key={linha.id} className="align-top">
                <TableRowHead>
                  <span className="block break-words font-medium">{linha.nome}</span>
                  <span className="text-muted-foreground">{linha.rotulo}</span>
                </TableRowHead>
                {linha.celulas.map((celula, i) => (
                  <TableCell key={colunas[i].id}>
                    <Celula celula={celula} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            {rodape.map(({ rotulo, valor }) => (
              <TableRow key={rotulo}>
                <TableRowHead className="text-muted-foreground">{rotulo}</TableRowHead>
                {colunas.map((coluna) => (
                  <TableCell key={coluna.id} className="tabular-nums">{valor(coluna)}</TableCell>
                ))}
              </TableRow>
            ))}
            {comExtras && (
              <TableRow className="align-top">
                <TableRowHead className="text-muted-foreground">Fora do pedido</TableRowHead>
                {colunas.map((coluna) => (
                  <TableCell key={coluna.id} className="break-words font-normal">{coluna.foraDoPedido.join("; ") || "Nada"}</TableCell>
                ))}
              </TableRow>
            )}
          </TableFooter>
        </Table>
      </div>
    </>
  );
}

function Celula({ celula }: { celula: CelulaComparada }) {
  if (celula.situacao === "sem_leitura") return <span className="text-muted-foreground">Não lido</span>;
  if (celula.situacao === "faltando") return <span className="font-medium text-warning-strong">Não achei no documento</span>;
  return (
    <div className="grid gap-0.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
        <span className="font-semibold">{celula.valor ?? "Sem valor"}</span>
        {celula.menor && <span className="rounded bg-success-soft px-1.5 py-0.5 font-medium text-success-strong">Menor preço</span>}
      </p>
      {celula.porUnidade && <p className="tabular-nums text-muted-foreground">{celula.porUnidade}</p>}
      {celula.quantidadeDiferente && <p className="text-warning-strong">Quantidade: {celula.quantidadeDiferente}</p>}
      {celula.diferencas.map((diferenca) => (
        <p key={diferenca} className="break-words text-warning-strong">{diferenca}</p>
      ))}
    </div>
  );
}
