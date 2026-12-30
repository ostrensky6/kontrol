"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { EqualNot, Undo2 } from "lucide-react";

import { CLASSE_BOTAO_ICONE, IconeAcao } from "@/components/common/IconeAcao";
import { BotaoIa } from "@/components/ia/BotaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { marcarInsumosDiferentes, procurarRepetidosComIa } from "@/lib/actions/insumos-duplicados";
import { chaveDoPar, type InsumoComparavel, type ParDeInsumos } from "@/lib/cadastros/insumos-duplicados";
import { quantos } from "@/lib/plural";

type Props = {
  /** mesmo código ou mesmo nome, achados sem IA */
  pares: ParDeInsumos[];
  distintos: { a: InsumoComparavel; b: InsumoComparavel }[];
  podeEditar: boolean;
  podeProcurar: boolean;
};

function Insumo({ insumo }: { insumo: InsumoComparavel }) {
  const embalagem = Number(insumo.quantidade_embalagem) > 0 ? `${Number(insumo.quantidade_embalagem).toLocaleString("pt-BR")} ${insumo.unidade ?? ""}`.trim() : null;
  return (
    <>
      <Link href={`/cadastros/insumos?focus=${insumo.id}`} className="block break-words font-medium text-primary hover:underline">
        {insumo.especificacao}
      </Link>
      <span className="text-xs text-muted-foreground">{[insumo.fabricante, insumo.codigo_fabricante, embalagem].filter(Boolean).join(" · ") || "Sem marca nem código"}</span>
    </>
  );
}

/** Pares de insumos que parecem repetidos, com a decisão de quem confere. */
export function InsumosRepetidos({ pares, distintos, podeEditar, podeProcurar }: Props) {
  const [daIa, setDaIa] = useState<ParDeInsumos[] | null>(null);
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);
  const [procurando, procurar] = useTransition();
  const [marcando, marcar] = useTransition();
  const conferidos = new Set(distintos.map(({ a, b }) => chaveDoPar(a.id, b.id)));
  const linhas = [
    ...pares.map((par) => ({ ...par, ia: false })),
    ...(daIa ?? []).filter(({ a, b }) => !conferidos.has(chaveDoPar(a.id, b.id))).map((par) => ({ ...par, ia: true })),
  ];

  function buscar() {
    setMensagem(null);
    procurar(async () => {
      const resposta = await procurarRepetidosComIa().catch(() => null);
      if (!resposta?.ok) return setMensagem({ texto: resposta?.message ?? "A busca não terminou. Tente de novo.", erro: true });
      setDaIa(resposta.pares);
      setMensagem({ texto: resposta.pares.length ? `Achei mais ${quantos(resposta.pares.length, "par", "pares")} para conferir.` : "Não achei outros pares parecidos.", erro: false });
    });
  }

  function decidir(a: number, b: number, desfazer: boolean) {
    marcar(async () => {
      const resposta = await marcarInsumosDiferentes(a, b, desfazer).catch(() => null);
      setMensagem({ texto: resposta?.message ?? "Não foi possível gravar. Tente de novo.", erro: !resposta?.ok });
    });
  }

  return (
    <div className="mt-3 grid gap-3" data-testid="insumos-repetidos">
      {podeProcurar && (
        <BotaoIa consultando={procurando} aoClicar={buscar} lendo="Procurando…" nota="O nome, a marca, o código e a embalagem dos insumos vão para o provedor de inteligência artificial. Preço e saldo, não.">
          Procurar parecidos
        </BotaoIa>
      )}
      <p aria-live="polite" className={`text-xs font-medium empty:hidden ${mensagem?.erro ? "text-danger-strong" : "text-muted-foreground"}`}>
        {mensagem?.texto}
      </p>
      {linhas.length === 0 ? (
        <p className="rounded-lg border border-border py-6 text-center text-sm text-muted-foreground">Nenhum par com o mesmo código ou o mesmo nome.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table cartaoNoCelular>
            <TableHeader className="bg-muted/60">
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-40">Insumo</TableHead>
                <TableHead className="min-w-40">Parecido com</TableHead>
                <TableHead className="min-w-32">Por quê</TableHead>
                {podeEditar && <TableHead className="text-right">Ação</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map(({ a, b, motivo, ia }) => (
                <TableRow key={chaveDoPar(a.id, b.id)} className="align-top">
                  <TableCell data-titulo=""><Insumo insumo={a} /></TableCell>
                  <TableCell data-label="Parecido com"><Insumo insumo={b} /></TableCell>
                  <TableCell data-label="Por quê" className="text-sm">
                    <span className="flex items-start gap-1.5 max-md:justify-end">
                      {ia && <IconeIa className="mt-0.5 size-3.5 shrink-0" />}
                      {motivo}
                    </span>
                  </TableCell>
                  {podeEditar && (
                    <TableCell data-acoes="" className="text-right">
                      <button type="button" className={CLASSE_BOTAO_ICONE} disabled={marcando} onClick={() => decidir(a.id, b.id, false)}>
                        <IconeAcao icone={EqualNot} rotulo={`São diferentes: tirar da lista ${a.especificacao} e ${b.especificacao}`} />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {distintos.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-medium text-primary hover:underline">{quantos(distintos.length, "par conferido como diferente", "pares conferidos como diferentes")}</summary>
          <ul className="mt-2 grid gap-1 text-xs">
            {distintos.map(({ a, b }) => (
              <li key={chaveDoPar(a.id, b.id)} className="flex items-center gap-2">
                <span className="break-words">{a.especificacao} e {b.especificacao}</span>
                {podeEditar && (
                  <button type="button" className={CLASSE_BOTAO_ICONE} disabled={marcando} onClick={() => decidir(a.id, b.id, true)}>
                    <IconeAcao icone={Undo2} rotulo={`Conferir de novo ${a.especificacao} e ${b.especificacao}`} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
