import { CircleAlert, CircleCheck } from "lucide-react";

import { HelpTip } from "@/components/common/HelpTip";
import { BotaoLerDocumentos } from "@/components/ia/BotaoLerDocumentos";
import { IconeIa } from "@/components/ia/IconeIa";
import { conferirNotaComIa } from "@/lib/actions/leitura-nota";
import { formatDate } from "@/lib/formatters";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";
import { leituraGuardada } from "@/lib/pedido/comparar-orcamentos";
import type { PedidoInternoAnexo, PedidoInternoItem } from "@/lib/pedido/detalhe";
import { itensParaComparar } from "@/lib/pedido/itens-comparados";
import { lerLeituras } from "@/lib/pedido/leituras-dados";
import { precisaLer } from "@/lib/pedido/linhas-do-documento";
import { conferirNotas, notaGuardada } from "@/lib/pedido/nota-fiscal";
import type { Orcamento } from "@/lib/pedido/orcamentos";
import { quantos } from "@/lib/plural";
import { createClientUntyped } from "@/lib/supabase/server";

/**
 * A nota anexada contra o pedido e o orçamento escolhido: fornecedor, valor,
 * itens e quantidades. Quem pode usar a IA lê uma vez; depois, todos veem.
 */
export async function ConferenciaNotaFiscal({
  pedidoId,
  anexos,
  linhas,
  orcamentos,
}: {
  pedidoId: number;
  anexos: PedidoInternoAnexo[];
  linhas: PedidoInternoItem[];
  /** null quando os orçamentos não puderam ser lidos */
  orcamentos: Orcamento[] | null;
}) {
  const itens = itensParaComparar(linhas);
  const notas = anexos.filter((anexo) => anexo.tipo === "nota_fiscal" && anexo.storage_path);
  if (!notas.length || !itens.length) return null;
  const escolhido = orcamentos?.find((orcamento) => orcamento.escolhida) ?? null;
  const supabase = await createClientUntyped();
  const [guardadas, doOrcamento, fornecedor, podeConferir] = await Promise.all([
    lerLeituras(supabase, "nota_fiscal", notas.map((nota) => nota.id)),
    lerLeituras(supabase, "orcamento", escolhido?.anexo_id ? [escolhido.anexo_id] : []),
    escolhido?.fornecedor_id ? supabase.from("fornecedores").select("cnpj").eq("id", escolhido.fornecedor_id).maybeSingle() : null,
    funcaoIaDisponivel("ler_nota_fiscal"),
  ]);
  if (!guardadas || !doOrcamento || !orcamentos || fornecedor?.error) {
    return <p className="mt-3 text-xs text-warning-strong">Não foi possível abrir a conferência da nota fiscal agora. Recarregue a página.</p>;
  }
  const lidas = notas.flatMap((nota) => {
    const guardada = guardadas.find((leitura) => leitura.anexoId === nota.id);
    const leitura = notaGuardada(guardada?.dados);
    return leitura ? [{ id: nota.id, titulo: nota.titulo, leitura, lidaEm: guardada?.lidaEm ?? "" }] : [];
  });
  if (!lidas.length && !podeConferir) return null;
  const faltaLer = notas.length - lidas.filter(({ leitura }) => !precisaLer(leitura, itens)).length;
  const pontos = conferirNotas(lidas, {
    itens,
    escolhido: escolhido && {
      fornecedor: escolhido.fornecedor_nome,
      cnpj: (fornecedor?.data as { cnpj?: string | null } | null)?.cnpj ?? null,
      valor_total: escolhido.valor_total,
      leitura: leituraGuardada(doOrcamento[0]?.dados),
    },
  });
  const aConferir = pontos.filter((ponto) => !ponto.confere).length;
  const lidaEm = lidas.map((lida) => lida.lidaEm).sort().at(-1);

  return (
    <section aria-label="Nota fiscal e pedido" data-testid="conferencia-nota" className="mt-3 grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-1">
          <IconeIa className="size-4 shrink-0" />
          <h4 className="text-sm font-semibold">Nota fiscal e pedido</h4>
          <HelpTip title="Nota fiscal e pedido">
            <p>
              A inteligência artificial copia o que está na nota. O Kontrol compara com o orçamento escolhido e com os itens do pedido: fornecedor, valor, quantidade e preço.
            </p>
            <p>PDF e XML da mesma nota contam uma vez. A conferência não trava nem conclui a compra: ela mostra onde olhar.</p>
          </HelpTip>
        </div>
        {lidaEm && (
          <p className="text-xs text-muted-foreground">
            {aConferir ? `${quantos(aConferir, "ponto")} para olhar. ` : "Tudo confere. "}Lido em {formatDate(lidaEm)}.
          </p>
        )}
        {podeConferir && (
          <BotaoLerDocumentos
            ler={conferirNotaComIa.bind(null, pedidoId)}
            situacao={!lidas.length ? "nada" : faltaLer ? "falta" : "tudo"}
            rotulo="Conferir com o pedido"
            rotuloDeNovo="Ler a nota de novo"
            lendo="Lendo a nota…"
            nota="A nota e a lista de itens vão para o provedor de inteligência artificial."
          />
        )}
      </div>
      {pontos.length > 0 && (
        <ul className="grid gap-1 text-xs">
          {[...pontos].sort((a, b) => Number(a.confere) - Number(b.confere)).map(({ texto, confere }) => (
            <li key={texto} className="flex items-start gap-1.5">
              {confere ? (
                <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-success-strong" aria-label="Confere:" />
              ) : (
                <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warning-strong" aria-label="Para olhar:" />
              )}
              <span className={confere ? "text-muted-foreground" : "font-medium text-warning-strong"}>{texto}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
