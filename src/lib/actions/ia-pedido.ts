"use server";

import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { separarSinonimos } from "@/lib/pedido/natureza";
import {
  ESQUEMA_ITENS,
  INSTRUCOES_ITENS,
  interpretarItens,
  mensagemItens,
  type ItemLido,
} from "@/lib/pedido/texto-livre";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClientUntyped } from "@/lib/supabase/server";

type LinhaInsumo = { id: number; especificacao: string | null; nome_item: string | null; sinonimos: string | null };

/** Separa os itens de um pedido em texto livre. Vão a frase e os nomes do cadastro. Não grava nada. */
export async function lerPedidoComIa(textoDoPedido: string): Promise<{ ok: true; itens: ItemLido[] } | { ok: false; message: string }> {
  const pedido = String(textoDoPedido ?? "").trim().slice(0, 4_000);
  if (!pedido) return { ok: false, message: "Escreva o que precisa. Ex.: 2 caixas de ponteira de 200 µL e 1 kit de extração." };
  const supabase = await createClientUntyped();
  const { data, error } = await lerTudo<LinhaInsumo>((de, ate) =>
    supabase.from("insumos").select("id, especificacao, nome_item, sinonimos").eq("ativo", true).order("id").range(de, ate),
  );
  if (error) return { ok: false, message: "Não consegui ler os insumos do cadastro. Tente de novo ou adicione os itens à mão." };
  const insumos = data.flatMap((linha) => {
    const nome = linha.especificacao ?? linha.nome_item;
    return nome ? [{ id: linha.id, nome, sinonimos: separarSinonimos(linha.sinonimos) }] : [];
  });
  const resposta = await consultarIaEmCampos("pedido_texto_livre", {
    instrucoes: INSTRUCOES_ITENS,
    mensagem: mensagemItens(pedido, insumos),
    maxTokens: 6_000,
    esquema: ESQUEMA_ITENS,
  });
  return resposta.ok ? { ok: true, itens: interpretarItens(resposta.dados) } : resposta;
}
