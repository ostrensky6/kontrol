"use client";

import { ListTree, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import { FormAcao } from "@/components/common/FormAcao";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { SubmitButton } from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ESTADO_INICIAL } from "@/lib/erros";
import type { AnaliseEditavel } from "@/lib/orcamento/documento-proposta";
import { numeroDigitado } from "@/lib/orcamento/numero-digitado";
import { LIMITE_NOME_SERVICO, type ServicoCliente } from "@/lib/orcamento/textos-proposta";
import { quantos } from "@/lib/plural";
import type { DestinoTextos } from "../texto/EditarSecaoTexto";

type LinhaRascunho = { chave: number; descricao: string; quantidade: string };
type Rascunho = { codigo: string; nome: string; linhas: LinhaRascunho[] };

const numero = (valor: string) => numeroDigitado(valor) ?? 0;
const somaDe = (linhas: LinhaRascunho[]) => linhas.reduce((total, l) => total + numero(l.quantidade), 0);
const formatar = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

let proximaChave = 0;
const novaLinha = (descricao = "", quantidade = ""): LinhaRascunho => ({ chave: proximaChave++, descricao, quantidade });

/** Só na edição, fora do papel: o nome de cada análise para o cliente e a divisão dela em linhas. */
export function ServicosDoCliente({ analises, destino }: { analises: AnaliseEditavel[]; destino: DestinoTextos }) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho[]>([]);

  const abrir = (abrindo: boolean) => {
    if (abrindo) {
      const salvos = new Map((destino.textos.servicos ?? []).map((s) => [s.codigo, s]));
      setRascunho(
        analises.map(({ codigo }) => ({
          codigo,
          nome: salvos.get(codigo)?.nome ?? "",
          linhas: (salvos.get(codigo)?.linhas ?? []).map((l) => novaLinha(l.descricao, formatar(l.quantidade))),
        })),
      );
    }
    setAberto(abrindo);
  };
  const mudar = (codigo: string, troca: (atual: Rascunho) => Rascunho) =>
    setRascunho((atual) => atual.map((r) => (r.codigo === codigo ? troca(r) : r)));
  const mudarLinha = (codigo: string, chave: number, campo: Partial<LinhaRascunho>) =>
    mudar(codigo, (r) => ({ ...r, linhas: r.linhas.map((l) => (l.chave === chave ? { ...l, ...campo } : l)) }));

  const quantidadeDe = (codigo: string) => analises.find((a) => a.codigo === codigo)?.quantidade ?? 0;
  const naoFecha = (r: Rascunho) => r.linhas.length > 0 && Math.abs(somaDe(r.linhas) - quantidadeDe(r.codigo)) >= 0.005;
  const incompleta = (r: Rascunho) => r.linhas.some((l) => !l.descricao.trim() || numero(l.quantidade) <= 0);
  const impedido = rascunho.some((r) => naoFecha(r) || incompleta(r));

  // Análise que saiu do orçamento não aparece na lista: o que estava salvo para ela fica como está.
  const codigos = new Set(analises.map((a) => a.codigo));
  const servicos: ServicoCliente[] = [
    ...(destino.textos.servicos ?? []).filter((s) => !codigos.has(s.codigo)),
    ...rascunho.map((r) => ({
      codigo: r.codigo,
      nome: r.nome,
      linhas: r.linhas.map((l) => ({ descricao: l.descricao, quantidade: numero(l.quantidade) })),
    })),
  ];

  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs">
          <ListTree className="size-3.5" aria-hidden /> Nomes e linhas
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto text-left">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1">
            Nomes e linhas para o cliente
            <HelpTip title="Nomes e linhas para o cliente">
              <p>O <b>nome</b> troca o do catálogo só no documento. Em branco, sai o do catálogo.</p>
              <p><b>Dividir</b> mostra a mesma análise em mais de uma linha, por exemplo por ponto de coleta.</p>
              <HelpExample>40 amostras de PCR: 25 do reservatório e 15 do rio.</HelpExample>
              <p>O custo não muda: as amostras continuam somadas na mesma corrida.</p>
            </HelpTip>
          </DialogTitle>
          <DialogDescription>Muda só o documento do cliente. O custo e o total continuam iguais.</DialogDescription>
        </DialogHeader>
        <FormAcao action={(formData) => destino.action(ESTADO_INICIAL, formData)} aoConcluir={() => setAberto(false)} className="grid gap-3">
          {Object.entries(destino.campos).map(([nome, campo]) => (
            <input key={nome} type="hidden" name={nome} value={campo} />
          ))}
          <input type="hidden" name="textos" value={JSON.stringify({ ...destino.textos, servicos })} />
          <ul className="divide-y divide-border">
            {analises.map(({ codigo, nomeCatalogo, quantidade }) => {
              const r = rascunho.find((item) => item.codigo === codigo);
              if (!r) return null;
              const campo = `${id}-${codigo}`;
              return (
                <li key={codigo} className="grid gap-2 py-3 first:pt-0">
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <label htmlFor={campo} className="block text-xs text-muted-foreground">
                        {nomeCatalogo} · {quantos(quantidade, "amostra")}
                      </label>
                      <Input
                        id={campo}
                        value={r.nome}
                        maxLength={LIMITE_NOME_SERVICO}
                        placeholder={nomeCatalogo}
                        onChange={(e) => mudar(codigo, (atual) => ({ ...atual, nome: e.target.value }))}
                        className="mt-1 h-8"
                      />
                    </div>
                    {r.linhas.length === 0 && quantidade > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 shrink-0 text-xs"
                        aria-label={`Dividir ${nomeCatalogo} em linhas`}
                        onClick={() =>
                          mudar(codigo, (atual) => ({ ...atual, linhas: [novaLinha(atual.nome || nomeCatalogo), novaLinha(atual.nome || nomeCatalogo)] }))
                        }
                      >
                        Dividir
                      </Button>
                    )}
                  </div>
                  {r.linhas.length > 0 && (
                    <div className="grid gap-1.5 border-l-2 border-border pl-3">
                      {r.linhas.map((linha, i) => (
                        <div key={linha.chave} className="flex items-center gap-2">
                          <Input
                            aria-label={`Descrição da linha ${i + 1} de ${nomeCatalogo}`}
                            value={linha.descricao}
                            maxLength={LIMITE_NOME_SERVICO}
                            onChange={(e) => mudarLinha(codigo, linha.chave, { descricao: e.target.value })}
                            className="h-8 min-w-0 flex-1"
                          />
                          <Input
                            aria-label={`Amostras da linha ${i + 1} de ${nomeCatalogo}`}
                            inputMode="decimal"
                            placeholder="Qtd."
                            value={linha.quantidade}
                            onChange={(e) => mudarLinha(codigo, linha.chave, { quantidade: e.target.value })}
                            className="h-8 w-20 text-right tabular-nums"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0"
                            aria-label={`Remover a linha ${i + 1} de ${nomeCatalogo}`}
                            title="Remover linha"
                            onClick={() =>
                              mudar(codigo, (atual) => {
                                const linhas = atual.linhas.filter((l) => l.chave !== linha.chave);
                                return { ...atual, linhas: linhas.length > 1 ? linhas : [] };
                              })
                            }
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </div>
                      ))}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() =>
                            mudar(codigo, (atual) => ({ ...atual, linhas: [...atual.linhas, novaLinha(atual.nome || nomeCatalogo)] }))
                          }
                        >
                          <Plus className="size-3.5" aria-hidden /> Linha
                        </Button>
                        <span role="status" className={`tabular-nums ${naoFecha(r) ? "text-warning-strong" : "text-muted-foreground"}`}>
                          {formatar(somaDe(r.linhas))} de {quantos(quantidade, "amostra")}
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            {impedido && (
              <span className="mr-auto self-center text-xs text-warning-strong">
                Cada divisão precisa de descrição e fechar com o total de amostras.
              </span>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <SubmitButton size="sm" disabled={impedido}>Salvar</SubmitButton>
          </DialogFooter>
        </FormAcao>
      </DialogContent>
    </Dialog>
  );
}
