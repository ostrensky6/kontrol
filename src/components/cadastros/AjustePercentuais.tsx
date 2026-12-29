"use client";

import { useActionState, useState } from "react";
import { Percent } from "lucide-react";
import { salvarPercentuaisCusteio } from "@/lib/actions/percentuais-custeio";
import type { FormState } from "@/lib/actions/cadastros";
import { custoHoraCompensado, percentuaisSuspeitos, PERCENTUAIS_CUSTEIO, type CadastroComPercentual, type LinhaPercentual } from "@/lib/cadastros/percentuais-custeio";
import { formatCurrency } from "@/lib/formatters";
import { enviarSemReset } from "@/lib/formulario-sem-perda";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Linha = LinhaPercentual & { nome: string };

/** Todas as porcentagens de Técnicos ou de Overhead numa tela só, com o efeito no custo da hora. */
export function AjustePercentuais({
  slug,
  linhas,
  mostrarCusto,
}: {
  slug: CadastroComPercentual;
  linhas: Linha[];
  /** falso quando a pessoa não pode ver salário: o custo da hora não aparece */
  mostrarCusto: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [textos, setTextos] = useState<Record<number, string>>({});
  const [estado, acao, salvando] = useActionState<FormState, FormData>(salvarPercentuaisCusteio, { ok: false });
  const rotulo = PERCENTUAIS_CUSTEIO[slug].rotulo;
  const digitadas = Object.fromEntries(
    Object.entries(textos)
      .map(([id, texto]) => [id, Number(texto.replace(",", "."))] as const)
      .filter(([id, valor]) => textos[Number(id)].trim() !== "" && Number.isFinite(valor)),
  );
  const mudou = linhas.some((l) => digitadas[l.id] !== undefined && digitadas[l.id] !== l.percentual);
  const agora = custoHoraCompensado(linhas);
  const depois = custoHoraCompensado(linhas, digitadas);
  const suspeitos = percentuaisSuspeitos(linhas);

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" size="sm" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        <Percent className="h-4 w-4" aria-hidden /> Ajustar porcentagens
      </Button>
      {suspeitos > 0 && (
        <p role="status" className="mt-2 max-w-3xl rounded-md bg-warning-soft px-3 py-1.5 text-sm text-warning-strong">
          {suspeitos === 1 ? "1 porcentagem está" : `${suspeitos} porcentagens estão`} em 1% ou menos. Confira se 0,5 não devia ser 50: o custo das
          análises sai baixo demais.
        </p>
      )}
      {aberto && (
        <form onSubmit={enviarSemReset(acao)} aria-label="Ajustar porcentagens" className="mt-2 max-w-3xl rounded-lg border border-border bg-card p-3">
          <input type="hidden" name="slug" value={slug} />
          <div className="flex items-center gap-1">
            <h2 className="text-sm font-semibold">{rotulo}</h2>
            <HelpTip title="Ajustar porcentagens">
              <p>
                {slug === "overhead"
                  ? "Parte de cada custo fixo que é repassada às análises."
                  : "Parte do tempo de cada técnico dedicada ao laboratório."}{" "}
                Escreva em porcentagem: <b>50</b> é metade.
              </p>
              <HelpExample>0,5 significa meio por cento, e não a metade.</HelpExample>
              <p>Vale para os próximos cálculos. Orçamento em andamento muda só com “Recalcular preços”; proposta emitida não muda.</p>
            </HelpTip>
          </div>
          <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
            {linhas.map((linha) => {
              const erro = estado.errors?.[`pct_${linha.id}`];
              return (
                <li key={linha.id} className="flex items-center justify-between gap-2">
                  <label htmlFor={`pct-${linha.id}`} className="min-w-0 truncate text-sm" title={linha.nome}>
                    {linha.nome}
                  </label>
                  <span className="flex shrink-0 items-center gap-1 text-sm">
                    <input type="hidden" name={`antes_${linha.id}`} value={linha.percentual} />
                    <input type="hidden" name={`nome_${linha.id}`} value={linha.nome} />
                    <Input
                      id={`pct-${linha.id}`}
                      name={`pct_${linha.id}`}
                      inputMode="decimal"
                      autoComplete="off"
                      value={textos[linha.id] ?? String(linha.percentual).replace(".", ",")}
                      onChange={(e) => setTextos((atual) => ({ ...atual, [linha.id]: e.target.value }))}
                      aria-invalid={erro ? true : undefined}
                      aria-describedby={erro ? `pct-erro-${linha.id}` : undefined}
                      className="h-8 w-20 text-right tabular-nums"
                    />
                    %
                    {erro && <span id={`pct-erro-${linha.id}`} className="text-xs text-destructive">{erro}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <p className="text-sm tabular-nums">
              {mostrarCusto && (
                <>
                  Entra no custo por hora: {formatCurrency(agora)}
                  {mudou && <> → <b>{formatCurrency(depois)}</b></>}
                </>
              )}
            </p>
            <Button type="submit" size="sm" disabled={!mudou || salvando}>
              {salvando ? "Salvando..." : "Salvar porcentagens"}
            </Button>
          </div>
          <MensagemAcao estado={estado} className="mt-2" />
        </form>
      )}
    </div>
  );
}
