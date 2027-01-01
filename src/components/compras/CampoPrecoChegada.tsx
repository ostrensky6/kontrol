"use client";

import { HelpTip } from "@/components/common/HelpTip";
import { avisoPrecoChegada, rotuloPrecoNota, type MedidaDaCompra, type PrecosDaChegada } from "@/lib/compras/preco-chegada";

/**
 * Preço da nota na chegada da compra (0205), com o preço do cadastro ao lado.
 * Já vem com o preço da compra; ao confirmar, vira o preço do cadastro.
 */
export function CampoPrecoChegada({
  id,
  medida,
  precos,
  conteudo,
  valor,
  aoMudar,
  className,
}: {
  id: string;
  medida: MedidaDaCompra;
  precos: PrecosDaChegada;
  /** conteúdo da embalagem que chegou; sem ele, vale o do cadastro */
  conteudo: number | null;
  valor: string;
  aoMudar: (valor: string) => void;
  className: string;
}) {
  const aviso = avisoPrecoChegada({
    preco: valor.trim() ? Number(valor) : null,
    emEmbalagens: medida.emEmbalagens,
    conteudo: conteudo || precos.conteudoCadastro,
    custoUnitarioCadastro: precos.custoUnitarioCadastro,
  });
  return (
    <>
      {/* o "?" fica fora do <label>: botão dentro de rótulo confunde leitor de tela */}
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {rotuloPrecoNota(medida)}
        </label>
        <HelpTip title="Preço na nota">
          <p>
            Vem preenchido com o preço da compra. Corrija se a nota veio diferente: ao confirmar, ele vira o{" "}
            <b>preço do cadastro</b>, usado nos próximos orçamentos.
          </p>
          <p>Proposta já emitida não muda. Se a chegada for desfeita, o cadastro volta ao preço de antes.</p>
        </HelpTip>
      </div>
      <input
        id={id}
        name="preco"
        type="number"
        step="any"
        min="0.000001"
        value={valor}
        onChange={(event) => aoMudar(event.target.value)}
        aria-describedby={`${id}-aviso`}
        className={className}
      />
      <p
        id={`${id}-aviso`}
        aria-live="polite"
        className={`mt-1 text-xs ${aviso.conferir ? "font-medium text-warning-strong" : "text-muted-foreground"}`}
      >
        {aviso.texto}
      </p>
    </>
  );
}
