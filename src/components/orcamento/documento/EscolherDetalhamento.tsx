"use client";

import { useActionState } from "react";

import { HelpTip } from "@/components/common/HelpTip";
import { ESTADO_INICIAL } from "@/lib/erros";
import type { DetalhamentoServicos } from "@/lib/orcamento/textos-proposta";
import type { DestinoTextos } from "../texto/EditarSecaoTexto";

const OPCOES: Array<{ valor: DetalhamentoServicos; rotulo: string }> = [
  { valor: "servico", rotulo: "Por serviço" },
  { valor: "itens", rotulo: "Item a item" },
];

/** Só na edição, fora do papel: troca como a tabela de valores sai no documento. */
export function EscolherDetalhamento({ atual, destino }: { atual: DetalhamentoServicos; destino: DestinoTextos }) {
  const [estado, enviar, salvando] = useActionState(destino.action, ESTADO_INICIAL);

  return (
    <div className="no-print mb-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">Tabela do cliente:</span>
      <div role="group" aria-label="Tabela do cliente" className="inline-flex overflow-hidden rounded-md border border-border">
        {OPCOES.map(({ valor, rotulo }) => (
          <form key={valor} action={enviar}>
            {Object.entries(destino.campos).map(([nome, campo]) => (
              <input key={nome} type="hidden" name={nome} value={campo} />
            ))}
            <input type="hidden" name="textos" value={JSON.stringify({ ...destino.textos, detalhamento: valor })} />
            <button
              type="submit"
              aria-pressed={valor === atual}
              disabled={salvando || valor === atual}
              className={`px-2.5 py-1 font-medium ${valor === atual ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted"}`}
            >
              {rotulo}
            </button>
          </form>
        ))}
      </div>
      <HelpTip title="Tabela do cliente">
        <p><b>Por serviço</b>: uma linha por análise e uma só para a execução do projeto, sem abrir pessoal, material e diárias.</p>
        <p><b>Item a item</b>: mostra cada pessoa, material e viagem com o valor. Use quando o cliente ou o edital pedir a composição.</p>
        <p>O total é o mesmo nas duas.</p>
      </HelpTip>
      {estado.message && !estado.ok && <span role="alert" className="text-danger-strong">{estado.message}</span>}
    </div>
  );
}
