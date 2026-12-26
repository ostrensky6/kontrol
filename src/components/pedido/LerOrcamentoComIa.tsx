"use client";

import { PreencherComIa } from "@/components/ia/PreencherComIa";
import { lerOrcamentoComIa } from "@/lib/actions/leitura-orcamento";

/** Lê o documento escolhido em "Registrar orçamento" e preenche o formulário em volta. */
export function LerOrcamentoComIa() {
  return (
    <PreencherComIa
      nome="ler-orcamento"
      botao="Ler e preencher"
      nota="PDF ou foto. O arquivo vai para o provedor de inteligência artificial."
      rotulos={{
        fornecedor_id: "fornecedor",
        fornecedor_nome: "fornecedor",
        valor_total: "valor total",
        prazo_entrega_dias: "prazo de entrega",
        validade: "validade",
        condicoes: "condições",
      }}
      grupos={[["fornecedor_id", "fornecedor_nome"]]}
      consultar={(form) => {
        const campoArquivo = form.elements.namedItem("arquivo");
        if (campoArquivo instanceof HTMLInputElement && !campoArquivo.reportValidity()) return null;
        return lerOrcamentoComIa(new FormData(form));
      }}
    />
  );
}
