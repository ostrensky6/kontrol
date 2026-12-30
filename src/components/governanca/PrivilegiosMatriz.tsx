"use client";

import { useActionState, useState } from "react";

import type { FormState } from "@/lib/actions/cadastros";
import { salvarMatrizPrivilegios } from "@/lib/actions/privilegios";
import { PAPEIS } from "@/lib/auth/permissions";
import { gruposDePermissoes, type PermissoesPorCategoria } from "@/lib/auth/permission-categories";
import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { IconeIa } from "@/components/ia/IconeIa";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { enviarSemReset } from "@/lib/formulario-sem-perda";
import { cn } from "@/lib/utils";
import { faixaDoModulo } from "./faixas";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";

const initial: FormState = { ok: false, message: "" };
const GRUPOS = gruposDePermissoes();


/**
 * Matriz de privilégios editável: uma caixinha por função e privilégio
 * (marcada = pode, vazia = não pode). O administrador sempre tem tudo.
 */
export function PrivilegiosMatriz({ permissoesPorCategoria }: { permissoesPorCategoria: PermissoesPorCategoria }) {
  const [state, action, salvando] = useActionState(salvarMatrizPrivilegios, initial);
  const [alterado, setAlterado] = useState(false);
  // no celular cabe uma função por vez; as outras continuam no formulário, só fora da tela
  const [papelNoCelular, setPapelNoCelular] = useState<string>(PAPEIS[0].value);
  const foraDoCelular = (papel: string) => (papel === papelNoCelular ? undefined : "max-md:hidden");
  const botaoSalvar = (
    <Button type="submit" disabled={salvando} aria-busy={salvando || undefined}>
      {salvando ? "Salvando…" : "Salvar alterações"}
    </Button>
  );

  return (
    <form
      onSubmit={enviarSemReset((dados) => {
        action(dados);
        setAlterado(false);
      })}
      onChange={() => setAlterado(true)}
      className="rounded-lg border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-1">
          <h2 className="text-sm font-semibold">Privilégios por função</h2>
          <HelpTip title="Privilégios por função">
            <p>
              Marque a caixinha para liberar e desmarque para tirar. Vale para todos da função; um usuário
              pode ter <b>ajustes próprios</b> em Usuários → Editar, que valem acima deste padrão.
            </p>
            <HelpExample>
              Marcar &quot;Ver salário dos técnicos&quot; na coluna Coordenador mostra o salário dos
              técnicos a todos os coordenadores.
            </HelpExample>
          </HelpTip>
        </div>
        <div className="flex items-center gap-3">
          {alterado && <span className="text-xs font-medium text-warning-strong">Alterações não salvas</span>}
          {botaoSalvar}
        </div>
      </div>

      <p id="privilegios-admin-nota" className="mt-2 text-xs text-muted-foreground">
        A coluna Administrador fica travada: o administrador sempre tem todos os privilégios.
      </p>

      {/* sem isto, desmarcar tudo de uma função voltaria aos padrões do código */}
      <input type="hidden" name="permissoes_presentes" value="1" />

      <div className="mt-3 flex items-center gap-2 md:hidden">
        <label htmlFor="privilegios-funcao-celular" className="shrink-0 text-xs font-medium text-muted-foreground">Função mostrada</label>
        <select
          id="privilegios-funcao-celular"
          value={papelNoCelular}
          onChange={(evento) => {
            // trocar a função mostrada não altera nenhum privilégio
            evento.stopPropagation();
            setPapelNoCelular(evento.target.value);
          }}
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
        >
          {PAPEIS.map((papel) => (
            <option key={papel.value} value={papel.value}>
              {papel.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 max-h-[70dvh] overflow-auto rounded-md border border-border">
        {/* cabe em 1280 px: colunas das funções estreitas, a do privilégio com largura mínima */}
        <Table className="md:min-w-[900px]">
          <TableHeader className="sticky top-0 z-10 bg-muted shadow-sm">
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="sticky left-0 z-20 bg-muted md:min-w-48">
                Privilégio
              </TableHead>
              {PAPEIS.map((papel) => (
                <TableHead
                  key={papel.value}
                  scope="col"
                  data-papel={papel.value}
                  className={cn("w-[5.75rem] px-1 text-center text-xs", foraDoCelular(papel.value))}
                >
                  {papel.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          {GRUPOS.map(([modulo, permissoes], indice) => (
            <TableBody
              key={modulo}
              data-modulo={modulo}
              className={cn("border-t-2 border-border", faixaDoModulo(indice))}
            >
              <TableRow>
                <TableRowHead
                  scope="rowgroup"
                  colSpan={PAPEIS.length + 1}
                  className="pb-1 pt-3 text-xs font-bold text-brand-700 dark:text-brand-300"
                >
                  {modulo}
                </TableRowHead>
              </TableRow>
              {permissoes.map((permissao) => (
                <TableRow key={permissao.key}>
                  <TableRowHead className="sticky left-0 z-[5] bg-card md:min-w-48">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      {permissao.key === "ia.usar" && <IconeIa className="size-4 shrink-0" />}
                      {permissao.label}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{permissao.descricao}</p>
                  </TableRowHead>
                  {PAPEIS.map((papel) => {
                    const admin = papel.value === "admin";
                    return (
                      <TableCell key={`${permissao.key}-${papel.value}`} className={cn("px-1 text-center", foraDoCelular(papel.value))}>
                        <Checkbox
                          name={`permissoes:${papel.value}`}
                          value={permissao.key}
                          defaultChecked={admin || permissoesPorCategoria[papel.value][permissao.key]}
                          disabled={admin}
                          aria-label={`${papel.label}: ${permissao.label}`}
                          title={admin ? "O administrador sempre tem tudo." : undefined}
                          aria-describedby={admin ? "privilegios-admin-nota" : undefined}
                          className="h-5 w-5 cursor-pointer accent-brand-600 pointer-coarse:h-6 pointer-coarse:w-6 disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <MensagemAcao estado={state} />
        <div className="ml-auto">{botaoSalvar}</div>
      </div>
    </form>
  );
}
