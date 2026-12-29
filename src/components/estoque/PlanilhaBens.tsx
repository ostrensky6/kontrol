"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";

import { DownloadButton } from "@/components/common/DownloadButton";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { importarBens, type EstadoImportacaoBens } from "@/lib/actions/bens";
import { quantos } from "@/lib/plural";

/** Limite de envio das ações do servidor (next.config: 4 MB). */
const LIMITE_BYTES = 4 * 1024 * 1024;
const LIMITE_MENSAGENS = 50;

export function ImportarBensBotao() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAberto(true)}>
        <Upload aria-hidden="true" />
        Importar planilha
      </Button>
      {aberto && <ImportarBensDialog aoFechar={() => setAberto(false)} />}
    </>
  );
}

function ListaMensagens({ titulo, itens, aberta = false, perigo = false }: { titulo: string; itens: string[]; aberta?: boolean; perigo?: boolean }) {
  if (itens.length === 0) return null;
  return (
    <details open={aberta} className="rounded-md border border-border px-3 py-2 text-xs">
      <summary className={`cursor-pointer text-sm font-medium ${perigo ? "text-destructive" : ""}`}>{titulo}</summary>
      <ul className="mt-1.5 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-muted-foreground">
        {itens.slice(0, LIMITE_MENSAGENS).map((texto) => <li key={texto}>{texto}</li>)}
        {itens.length > LIMITE_MENSAGENS && <li>… e mais {itens.length - LIMITE_MENSAGENS}.</li>}
      </ul>
    </details>
  );
}

/**
 * Importação em duas etapas: escolher o arquivo só confere (nada é gravado) e
 * mostra bens novos, repetidos e linhas com erro; o botão grava o que está certo.
 */
function ImportarBensDialog({ aoFechar }: { aoFechar: () => void }) {
  const [estado, enviar, pendente] = useActionState<EstadoImportacaoBens, FormData>(importarBens, { ok: false });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [atualizar, setAtualizar] = useState(false);
  const idArquivo = useId();

  const enviarArquivo = (file: File, etapa: "conferir" | "gravar") => {
    const dados = new FormData();
    dados.set("arquivo", file);
    dados.set("etapa", etapa);
    if (etapa === "gravar") {
      dados.set("arquivo_conferido", estado.arquivo ?? "");
      if (atualizar) dados.set("atualizar_existentes", "on");
    }
    startTransition(() => enviar(dados));
  };

  const resumo = !pendente && arquivo && !erroArquivo ? estado.resumo : undefined;
  const conferido = estado.etapa === "conferido" && resumo != null;
  const importado = estado.etapa === "importado" && resumo != null;
  const repetidos = estado.repetidos ?? [];
  const comMudanca = repetidos.filter((item) => item.mudancas.length > 0);
  const aGravar = conferido ? resumo.novos + (atualizar ? resumo.comMudanca : 0) : 0;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !pendente && aoFechar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar bens da planilha</DialogTitle>
          <DialogDescription>
            Ao escolher o arquivo, o Kontrol só confere. Nada é gravado antes de você clicar em importar.
          </DialogDescription>
        </DialogHeader>

        {!importado && (
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={idArquivo}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {arquivo ? "Trocar arquivo" : "Escolher planilha"}
              <input
                id={idArquivo}
                type="file"
                aria-label="Planilha de bens"
                accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                disabled={pendente}
                onChange={(evento) => {
                  const file = evento.currentTarget.files?.[0];
                  // o mesmo arquivo, corrigido no Excel, pode ser escolhido de novo
                  evento.currentTarget.value = "";
                  if (!file) return;
                  setArquivo(file);
                  setAtualizar(false);
                  if (file.size > LIMITE_BYTES) {
                    setErroArquivo("Arquivo maior que 4 MB. Apague imagens e abas que não são de bens e salve de novo.");
                    return;
                  }
                  setErroArquivo(null);
                  enviarArquivo(file, "conferir");
                }}
              />
            </label>
            {arquivo && <span className="min-w-0 truncate text-sm text-muted-foreground">{arquivo.name}</span>}
          </div>
        )}
        {erroArquivo && <p role="alert" className="text-sm text-destructive">{erroArquivo}</p>}
        {pendente && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {conferido ? "Importando…" : "Conferindo a planilha…"}
          </p>
        )}

        {!pendente && !erroArquivo && <MensagemAcao estado={{ ok: estado.ok, message: estado.message }} className="font-medium" />}

        {conferido && (
          <p role="status" className="text-sm">
            <b>{quantos(resumo.linhas, "linha")}</b> na planilha: <b>{quantos(resumo.novos, "bem novo", "bens novos")}</b>
            {`, ${resumo.comMudanca + resumo.iguais} já no Kontrol`}
            {resumo.comMudanca > 0 && ` (${resumo.comMudanca} com mudança)`}
            {", "}
            <b className={resumo.comErro > 0 ? "text-destructive" : undefined}>{resumo.comErro} com erro</b>.
            {resumo.ligados > 0 && ` ${quantos(resumo.ligados, "bem novo fica ligado", "bens novos ficam ligados")} ao catálogo de equipamentos pelo nome.`}
          </p>
        )}

        {(conferido || importado || (!pendente && !erroArquivo && (estado.avisos?.length ?? 0) > 0)) && (
          <div className="space-y-2">
            <ListaMensagens
              titulo={importado ? `Ficaram de fora (${estado.erros?.length ?? 0})` : `Linhas com erro, que ficam de fora (${resumo?.comErro ?? 0})`}
              itens={estado.erros ?? []}
              aberta
              perigo
            />
            {conferido && repetidos.length > 0 && (
              <div className="rounded-md border border-border px-3 py-2">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">Já cadastrados no Kontrol ({resumo.comMudanca + resumo.iguais})</summary>
                  <ul className="mt-1.5 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-muted-foreground">
                    {[...comMudanca, ...repetidos.filter((item) => item.mudancas.length === 0)].map((item) => (
                      <li key={item.linha}>
                        Linha {item.linha}, {item.nome}: {item.mudancas.length > 0 ? `muda ${item.mudancas.join(", ")}` : "igual"}
                      </li>
                    ))}
                  </ul>
                </details>
                {resumo.comMudanca > 0 && (
                  <label className="mt-2 flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={atualizar} onChange={(evento) => setAtualizar(evento.target.checked)} className="mt-0.5 accent-primary" />
                    Atualizar {resumo.comMudanca === 1 ? "o bem que mudou" : `os ${resumo.comMudanca} bens que mudaram`} com os dados da planilha (célula vazia mantém o que está no Kontrol)
                  </label>
                )}
              </div>
            )}
            <ListaMensagens titulo={`Avisos e possíveis repetidos (${estado.avisos?.length ?? 0})`} itens={estado.avisos ?? []} aberta={conferido} />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant={importado ? "default" : "ghost"} size="sm" onClick={aoFechar} disabled={pendente}>
            {importado ? "Fechar" : "Cancelar"}
          </Button>
          {!importado && (
            <Button type="button" size="sm" disabled={pendente || aGravar === 0} onClick={() => arquivo && enviarArquivo(arquivo, "gravar")}>
              {aGravar > 0 ? `Importar ${quantos(aGravar, "bem", "bens")}` : "Importar"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Modelo, importação e exportação, no topo da lista. */
export function BotoesPlanilhaBens({ podeEditar, hrefExportar }: { podeEditar: boolean; hrefExportar: string }) {
  return (
    <>
      <DownloadButton href="/estoque/equipamentos/modelo" fileName="modelo-bens-patrimoniais.xlsx">Baixar modelo</DownloadButton>
      {podeEditar && <ImportarBensBotao />}
      <DownloadButton href={hrefExportar} fileName="bens-patrimoniais.xlsx">Exportar Excel</DownloadButton>
    </>
  );
}
