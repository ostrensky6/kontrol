"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Campo } from "@/components/common/Campo";
import { BotaoIa } from "@/components/ia/BotaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { testarLeituraOrcamento } from "@/lib/actions/leitura-orcamento";
import { TIPOS_ARQUIVO_IA } from "@/lib/ia/arquivo";
import type { LeituraParaConferir } from "@/lib/pedido/leitura-orcamento";

type Resultado = { arquivo: string } & ({ erro: string } | { lido: LeituraParaConferir });

/** Lê um orçamento pela mesma função da cotação, sem pedido, e mostra tudo o que voltou. */
export function TesteOrcamentoIa({ aoFechar }: { aoFechar: () => void }) {
  const id = useId();
  const router = useRouter();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [lendo, iniciar] = useTransition();

  function ler() {
    if (!arquivo) {
      setResultado({ arquivo: "", erro: "Escolha primeiro o documento do orçamento." });
      return;
    }
    setResultado(null);
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    iniciar(async () => {
      const resposta = await testarLeituraOrcamento(dados).catch(() => null);
      setResultado({
        arquivo: arquivo.name,
        ...(resposta?.ok ? { lido: resposta } : { erro: resposta?.message ?? "A leitura não terminou. Tente de novo." }),
      });
      router.refresh(); // o uso e o gasto na tela de trás
    });
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Testar com um orçamento</DialogTitle>
          <DialogDescription>
            Lê como na cotação do pedido e mostra o resultado. Não grava orçamento, fornecedor nem insumo, só o uso.
          </DialogDescription>
        </DialogHeader>
        <Campo rotulo="Orçamento do fornecedor (PDF ou foto)" htmlFor={`${id}-arquivo`}>
          <Input
            id={`${id}-arquivo`}
            type="file"
            accept={TIPOS_ARQUIVO_IA.join(",")}
            disabled={lendo}
            onChange={(evento) => {
              setArquivo(evento.target.files?.[0] ?? null);
              setResultado(null);
            }}
          />
        </Campo>
        <BotaoIa consultando={lendo} aoClicar={ler} nota="O arquivo vai para o provedor de inteligência artificial.">
          Ler
        </BotaoIa>
        <div aria-live="polite" className="text-sm empty:hidden">
          {resultado && "erro" in resultado && <p className="font-medium text-danger-strong">{resultado.erro}</p>}
          {resultado && "lido" in resultado && <Leitura arquivo={resultado.arquivo} lido={resultado.lido} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Leitura({ arquivo, lido }: { arquivo: string; lido: LeituraParaConferir }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h3 id={id} className="flex items-center gap-1.5 text-sm font-semibold">
        <IconeIa className="size-4 shrink-0" />
        O que a IA leu
      </h3>
      <p className="text-xs text-muted-foreground">{arquivo}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {lido.campos.map(({ rotulo, valor }) => (
          <div key={rotulo} className="contents">
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="min-w-0 break-words">{valor ?? <span className="text-muted-foreground">Não achou</span>}</dd>
          </div>
        ))}
      </dl>
      {lido.avisos.length > 0 && (
        <ul className="grid list-disc gap-0.5 pl-4 text-warning-strong">
          {lido.avisos.map((aviso) => (
            <li key={aviso}>{aviso}</li>
          ))}
        </ul>
      )}
      {lido.itens.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border">
          <Table densidade="compacta">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Item</TableHead>
                <TableHead scope="col" className="text-right">
                  Quantidade
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Valor
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lido.itens.map((item, i) => (
                <TableRow key={i}>
                  <TableRowHead>{item.descricao ?? "Sem descrição"}</TableRowHead>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">{item.quantidade ?? "Não achou"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">{item.valor ?? "Não achou"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
