"use client";

import { useEffect, useState } from "react";

import { HelpExample, HelpTip } from "@/components/common/HelpTip";
import { Input } from "@/components/ui/input";
import {
  PATRIMONIO_MAX,
  linhasIniciaisPatrimonio,
  type LinhaPatrimonio,
  type UnidadePatrimonio,
} from "@/lib/equipamentos/patrimonios";

/**
 * Números do patrimônio no cadastro do equipamento (relatório de 14/12/2026):
 * um campo por unidade, seguindo a Quantidade do formulário. Cada número é uma
 * unidade de Estoque > Equipamentos.
 */
export function PatrimoniosCampo({
  unidades,
  quantidadeInicial,
  erro,
}: {
  /** unidades já cadastradas deste equipamento */
  unidades: UnidadePatrimonio[];
  quantidadeInicial: number;
  erro?: string;
}) {
  const [quantidade, setQuantidade] = useState(quantidadeInicial);
  const [linhas, setLinhas] = useState<LinhaPatrimonio[]>(() => linhasIniciaisPatrimonio(unidades, quantidadeInicial));

  // O campo Quantidade é do formulário declarativo (não controlado): acompanha o que a pessoa digita nele.
  useEffect(() => {
    const campo = document.getElementById("campo-quantidade") as HTMLInputElement | null;
    if (!campo) return;
    const ler = () => {
      const valor = Number(campo.value);
      setQuantidade(Number.isFinite(valor) ? Math.max(Math.floor(valor), 0) : 0);
    };
    ler();
    campo.addEventListener("input", ler);
    return () => campo.removeEventListener("input", ler);
  }, []);

  // Uma linha por unidade: cresce com a quantidade; ao diminuir, só saem linhas novas e vazias do fim.
  const visiveis = (() => {
    const lista = [...linhas];
    while (lista.length < quantidade) lista.push({ unidadeId: null, codigo: "" });
    while (lista.length > quantidade) {
      const ultima = lista[lista.length - 1];
      if (ultima.unidadeId != null || ultima.codigo.trim() !== "") break;
      lista.pop();
    }
    return lista;
  })();

  const seriePorId = new Map(unidades.map((unidade) => [unidade.id, unidade.numero_serie ?? null]));
  const sobrando = visiveis.length - quantidade;

  function alterar(indice: number, codigo: string) {
    setLinhas(visiveis.map((linha, i) => (i === indice ? { ...linha, codigo } : linha)));
  }

  return (
    <div className="sm:col-span-2" data-testid="patrimonios-campo">
      <input type="hidden" name="_patrimonios_enviado" value="1" />
      <input type="hidden" name="_patrimonios" value={JSON.stringify(visiveis)} />
      <div className="flex min-h-5 items-center gap-0.5">
        <span id="campo-patrimonios-rotulo" className="text-xs font-medium text-muted-foreground">
          Número do patrimônio
        </span>
        <HelpTip title="Número do patrimônio">
          <p>
            Um número para <b>cada unidade</b>: com quantidade 3, são três campos, no mesmo cadastro. Deixe em
            branco a unidade que ainda não tem plaqueta.
          </p>
          <p>
            Cada número vira uma unidade em <b>Estoque → Equipamentos</b>, onde ficam manutenção, calibração e
            reserva. Apagar o número não apaga a unidade.
          </p>
          <HelpExample>Dois termocicladores → quantidade 2, números 004512 e 004513.</HelpExample>
        </HelpTip>
      </div>
      {visiveis.length > 0 ? (
        <ul className="mt-1 grid gap-2 sm:grid-cols-2" aria-labelledby="campo-patrimonios-rotulo">
          {visiveis.map((linha, indice) => {
            const serie = linha.unidadeId != null ? seriePorId.get(linha.unidadeId) : null;
            return (
              <li key={linha.unidadeId ?? `nova-${indice}`}>
                <label htmlFor={`campo-patrimonio-${indice}`} className="block text-xs text-muted-foreground">
                  Unidade {indice + 1}
                  {serie ? ` · série ${serie}` : ""}
                </label>
                <Input
                  id={`campo-patrimonio-${indice}`}
                  value={linha.codigo}
                  onChange={(event) => alterar(indice, event.target.value)}
                  onKeyDown={(event) => {
                    // Enter no número não salva o formulário pela metade
                    if (event.key === "Enter") event.preventDefault();
                  }}
                  maxLength={PATRIMONIO_MAX}
                  autoComplete="off"
                  placeholder="Ex.: 004512"
                  aria-invalid={erro ? true : undefined}
                  aria-describedby={erro ? "campo-patrimonios-erro" : undefined}
                  className="mt-1"
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Informe a quantidade para abrir um campo por unidade.</p>
      )}
      {sobrando > 0 && (
        <p className="mt-1 text-xs text-warning-strong">
          Há {visiveis.length} unidades cadastradas e a quantidade é {quantidade}. As unidades já cadastradas continuam
          em Estoque → Equipamentos.
        </p>
      )}
      {erro && (
        <p id="campo-patrimonios-erro" className="mt-1 text-xs text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
