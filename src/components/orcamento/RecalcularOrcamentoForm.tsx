"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FALHA_SEM_MOTIVO } from "@/components/common/FormAcao";
import { HelpTip } from "@/components/common/HelpTip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { recalcularOrcamento } from "@/lib/actions/orcamentos";

type RecalcularOrcamentoFormProps = {
  orcamentoId: number;
  fonteAtual: string;
  operacaoId: string;
};

export function RecalcularOrcamentoForm({
  orcamentoId,
  fonteAtual,
  operacaoId,
}: RecalcularOrcamentoFormProps) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [fonte, setFonte] = useState(fonteAtual);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const submissaoEmCurso = useRef(false);
  const [pending, startTransition] = useTransition();

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!motivo.trim()) {
      setMensagem("Informe o motivo do recálculo.");
      return;
    }
    if (submissaoEmCurso.current) {
      return;
    }
    submissaoEmCurso.current = true;
    setMensagem(null);

    const formData = new FormData(event.currentTarget);
    formData.set("motivo", motivo.trim());
    formData.set("fonte_custo_insumos", fonte);

    startTransition(async () => {
      try {
        const resultado = await recalcularOrcamento(formData);
        if (!resultado.ok) {
          setMensagem(resultado.message);
          return;
        }
        setAberto(false);
        setMotivo("");
        setMensagem(null);
        router.refresh();
      } catch {
        // em produção o Next troca o texto do erro por um aviso em inglês
        setMensagem(FALHA_SEM_MOTIVO);
      } finally {
        submissaoEmCurso.current = false;
      }
    });
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(abrir) => {
        if (pending) return;
        setMensagem(null);
        setAberto(abrir);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline">Recalcular preços</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md text-left">
        <DialogHeader>
          <DialogTitle>Recalcular orçamento</DialogTitle>
          <DialogDescription>Confirme a fonte dos insumos e registre por que os valores serão atualizados.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} aria-busy={pending} className="space-y-4">
          <input type="hidden" name="orcamento_id" value={orcamentoId} />
          <input type="hidden" name="operacao_id" value={operacaoId} />

          <div>
            <div className="flex items-center gap-1">
              <label htmlFor="fonte-custo-insumos" className="block text-xs font-medium text-muted-foreground">
                Fonte de custo dos insumos
              </label>
              <HelpTip title="Fonte de custo dos insumos">
                <p><b>Custo padrão</b>: valor aprovado no cadastro de cada insumo. <b>Média dos lotes liberados</b>: média ponderada do que foi pago pelos lotes em estoque.</p>
              </HelpTip>
            </div>
            <select
              id="fonte-custo-insumos"
              name="fonte_custo_insumos"
              value={fonte}
              onChange={(event) => setFonte(event.target.value)}
              disabled={pending}
              className="mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
            >
              <option value="custo_padrao">Custo padrão</option>
              <option value="custo_medio_ponderado">Média dos lotes liberados</option>
            </select>
          </div>

          <div>
            <label htmlFor="motivo-recalculo" className="block text-xs font-medium text-muted-foreground">
              Motivo
            </label>
            <textarea
              id="motivo-recalculo"
              name="motivo"
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
              disabled={pending}
              autoFocus
              rows={3}
              className="mt-1 w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm"
              placeholder="Explique por que os custos precisam ser recalculados"
            />
          </div>

          {mensagem && (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-strong">
              {mensagem}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAberto(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" aria-busy={pending || undefined} disabled={pending}>
              {pending ? "Recalculando…" : "Recalcular"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
