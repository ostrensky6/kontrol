"use client";

import { useId, useRef, useState, useTransition } from "react";

import { BotaoIa } from "@/components/ia/BotaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lerPedidoComIa } from "@/lib/actions/ia-pedido";
import { formatNumber } from "@/lib/formatters";
import { montarItens, type ItemDoTexto } from "@/lib/pedido/texto-livre";
import type { PedidoItemCatalogo } from "./PedidoItemCamposAssistidos";

/** Pedido escrito em texto livre → itens na lista. Quem pede confere, corrige e envia. */
export function PedirPorTexto({
  catalogo,
  aoAdicionar,
}: {
  catalogo: PedidoItemCatalogo[];
  aoAdicionar: (itens: ItemDoTexto["campos"][]) => void;
}) {
  const id = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const [consultando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ erro: string } | { itens: ItemDoTexto[] } | null>(null);

  function montar() {
    setResultado(null);
    iniciar(async () => {
      const resposta = await lerPedidoComIa(campo.current?.value ?? "").catch(() => null);
      if (!resposta?.ok) {
        setResultado({ erro: resposta?.message ?? "A consulta não terminou. Tente de novo ou adicione os itens à mão." });
        return;
      }
      const itens = montarItens(resposta.itens, catalogo);
      if (itens.length === 0) {
        setResultado({ erro: "Não achei nenhum item no texto. Escreva de outro jeito ou adicione à mão." });
        return;
      }
      aoAdicionar(itens.map((item) => item.campos));
      if (campo.current) {
        campo.current.value = ""; // apertar de novo não repete os itens
        campo.current.setCustomValidity("");
      }
      setResultado({ itens });
    });
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-xs text-muted-foreground">Escreva o que precisa</Label>
      {/* sem `name`: o texto não vai com o formulário do pedido */}
      <Textarea
        id={id}
        ref={campo}
        rows={2}
        maxLength={4000}
        disabled={consultando}
        // texto que ainda não virou item não pode se perder no envio do pedido
        onInput={(evento) =>
          evento.currentTarget.setCustomValidity(
            evento.currentTarget.value.trim() ? "Clique em “Montar itens” ou apague este texto antes de enviar o pedido." : "",
          )
        }
        placeholder="Ex.: 2 caixas de ponteira de 200 µL e 1 kit de extração de DNA"
      />
      <BotaoIa consultando={consultando} aoClicar={montar} nota="O texto e os nomes dos insumos vão para o provedor de inteligência artificial.">
        Montar itens
      </BotaoIa>
      <div aria-live="polite" className="text-xs empty:hidden" data-testid="ia-pedido-texto">
        {resultado && "erro" in resultado && <p className="font-medium text-danger-strong">{resultado.erro}</p>}
        {resultado && "itens" in resultado && (
          <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2">
            <p className="flex items-start gap-1.5 font-medium">
              <IconeIa className="mt-px size-3.5 shrink-0" />
              <span>
                {resultado.itens.length === 1 ? "Adicionei 1 item à lista." : `Adicionei ${resultado.itens.length} itens à lista.`} Confira antes de enviar.
              </span>
            </p>
            <ul className="grid list-disc gap-0.5 pl-4">
              {resultado.itens.map(({ trecho, campos, avisos }, indice) => (
                <li key={indice}>
                  “{trecho}”: {formatNumber(Number(campos.quantidade))} {campos.unidade} de {campos.especificacao}
                  {avisos.length > 0 && <span className="block text-warning-strong">{avisos.join(" ")}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
