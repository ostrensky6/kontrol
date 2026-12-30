"use client";

import { useActionState } from "react";

import { HelpTip } from "@/components/common/HelpTip";
import { ESTADO_INICIAL } from "@/lib/erros";
import type { DetalhamentoServicos, TextosProposta } from "@/lib/orcamento/textos-proposta";
import type { DestinoTextos } from "../texto/EditarSecaoTexto";

/** Só na edição, fora do papel: troca como a tabela de valores sai no documento. */
export function EscolherDetalhamento({
  detalhamento,
  impostoSeparado,
  destino,
}: {
  detalhamento: DetalhamentoServicos;
  /** null = proposta sem imposto: não há o que separar */
  impostoSeparado: boolean | null;
  destino: DestinoTextos;
}) {
  const [estado, enviar, salvando] = useActionState(destino.action, ESTADO_INICIAL);
  const comum = { destino, enviar, salvando };

  return (
    <>
      <Escolha
        {...comum}
        rotulo="Tabela do cliente"
        opcoes={[
          { rotulo: "Por serviço", ativa: detalhamento === "servico", troca: { detalhamento: "servico" } },
          { rotulo: "Item a item", ativa: detalhamento === "itens", troca: { detalhamento: "itens" } },
        ]}
      />
      {impostoSeparado != null && (
        <Escolha
          {...comum}
          rotulo="Impostos"
          opcoes={[
            { rotulo: "Nos valores", ativa: !impostoSeparado, troca: { impostoSeparado: false } },
            { rotulo: "Em linha separada", ativa: impostoSeparado, troca: { impostoSeparado: true } },
          ]}
        />
      )}
      <HelpTip title="Tabela do cliente">
        <p><b>Por serviço</b>: uma linha por análise e uma só para a execução do projeto, sem abrir pessoal, material e diárias.</p>
        <p><b>Item a item</b>: mostra cada pessoa, material e viagem com o valor. Use quando o cliente ou o edital pedir a composição.</p>
        <p><b>Impostos em linha separada</b>: cada serviço sai sem imposto e o imposto vem abaixo, antes do total.</p>
        <p>O total é o mesmo em todas.</p>
      </HelpTip>
      {estado.message && !estado.ok && <span role="alert" className="text-danger-strong">{estado.message}</span>}
    </>
  );
}

function Escolha({
  rotulo,
  opcoes,
  destino,
  enviar,
  salvando,
}: {
  rotulo: string;
  opcoes: Array<{ rotulo: string; ativa: boolean; troca: Partial<TextosProposta> }>;
  destino: DestinoTextos;
  enviar: (formData: FormData) => void;
  salvando: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">{rotulo}:</span>
      <div role="group" aria-label={rotulo} className="inline-flex overflow-hidden rounded-md border border-border">
        {opcoes.map((opcao) => (
          <form key={opcao.rotulo} action={enviar}>
            {Object.entries(destino.campos).map(([nome, campo]) => (
              <input key={nome} type="hidden" name={nome} value={campo} />
            ))}
            <input type="hidden" name="textos" value={JSON.stringify({ ...destino.textos, ...opcao.troca })} />
            <button
              type="submit"
              aria-pressed={opcao.ativa}
              disabled={salvando || opcao.ativa}
              className={`px-2.5 py-1 font-medium ${opcao.ativa ? "bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted"}`}
            >
              {opcao.rotulo}
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}
