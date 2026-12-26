"use server";

import { pode, semPermissao } from "@/lib/auth/permissao-efetiva";
import {
  ESQUEMA_INSUMO,
  INSTRUCOES_INSUMO,
  interpretarInsumo,
  mensagemInsumo,
  type CampoInsumo,
} from "@/lib/cadastros/leitura-insumo";
import {
  ESQUEMA_TERMO,
  INSTRUCOES_TERMO,
  interpretarTermo,
  mensagemTermo,
  type CampoTermo,
  type ProdutoParaTermo,
} from "@/lib/cadastros/textos-termo";
import { SO_PDF_OU_FOTO, arquivoParaIa, type ArquivoIa } from "@/lib/ia/arquivo";
import type { RespostaIa } from "@/lib/ia/preencher";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { motivoArquivosRecusados } from "@/lib/pedido/anexos";
import { insumosParecidos, type InsumoParecido } from "@/lib/pedido/item-novo";
import { separarSinonimos } from "@/lib/pedido/natureza";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClientUntyped } from "@/lib/supabase/server";

type LinhaInsumo = {
  id: number;
  especificacao: string | null;
  nome_item: string | null;
  fabricante: string | null;
  codigo_fabricante: string | null;
  sinonimos: string | null;
};

/** Insumos ativos parecidos com o que foi lido. A comparação é feita aqui: o cadastro não vai para o provedor. */
async function parecidosNoCadastro(campos: Record<CampoInsumo, string>): Promise<InsumoParecido[] | null> {
  const supabase = await createClientUntyped();
  const { data, error } = await lerTudo<LinhaInsumo>((de, ate) =>
    supabase
      .from("insumos")
      .select("id, especificacao, nome_item, fabricante, codigo_fabricante, sinonimos")
      .eq("ativo", true)
      .order("id")
      .range(de, ate),
  );
  if (error) return null;
  const catalogo = data.map((linha) => ({
    id: linha.id,
    especificacao: linha.especificacao ?? linha.nome_item ?? `Insumo #${linha.id}`,
    fabricante: linha.fabricante,
    codigoFabricante: linha.codigo_fabricante,
    sinonimos: separarSinonimos(linha.sinonimos),
  }));
  return insumosParecidos({ especificacao: campos.especificacao, codigoFabricante: campos.codigo_fabricante }, catalogo).map(
    ({ id, especificacao, fabricante, codigoFabricante }) => ({ id, especificacao, fabricante, codigoFabricante }),
  );
}

/**
 * Lê a foto do rótulo ou a descrição e devolve os campos do cadastro, com os
 * insumos parecidos que já existem. Não grava nada.
 */
export async function lerInsumoComIa(
  formData: FormData,
): Promise<RespostaIa<CampoInsumo> & { parecidos?: InsumoParecido[] }> {
  if (!(await pode("insumos.editar"))) return semPermissao("insumos.editar");
  const descricao = String(formData.get("descricao") ?? "").trim().slice(0, 4_000);
  const enviado = formData.get("arquivo");
  let arquivo: ArquivoIa | undefined;
  if (enviado instanceof File && enviado.size > 0) {
    const recusado = motivoArquivosRecusados([enviado]);
    if (recusado) return { ok: false, message: recusado };
    const lido = await arquivoParaIa(enviado, enviado.name);
    if (!lido) return { ok: false, message: SO_PDF_OU_FOTO };
    arquivo = lido;
  }
  if (!descricao && !arquivo) return { ok: false, message: "Escolha uma foto do rótulo ou descreva o insumo." };

  const resposta = await consultarIaEmCampos("cadastrar_insumo", {
    instrucoes: INSTRUCOES_INSUMO,
    mensagem: mensagemInsumo(descricao),
    maxTokens: 2_000,
    arquivo,
    esquema: ESQUEMA_INSUMO,
  });
  if (!resposta.ok) return resposta;
  const leitura = interpretarInsumo(resposta.dados);
  const parecidos = await parecidosNoCadastro(leitura.campos);
  if (!parecidos) leitura.avisos.push("Não consegui comparar com o cadastro. Procure o insumo na lista antes de salvar.");
  return { ok: true, ...leitura, parecidos: parecidos ?? [] };
}

const CAMPOS_PRODUTO = ["nome", "marca", "codigo", "categoria", "tipoEmbalagem", "quantidade", "unidade", "uso"] as const;

/** Rascunho dos textos do termo de referência, só com os dados do produto. Não grava nada. */
export async function redigirTermoComIa(produto: ProdutoParaTermo): Promise<RespostaIa<CampoTermo>> {
  if (!(await pode("insumos.editar"))) return semPermissao("insumos.editar");
  const limpo = Object.fromEntries(
    CAMPOS_PRODUTO.map((campo) => [campo, String(produto?.[campo] ?? "").trim().slice(0, campo === "uso" ? 1_000 : 300)]),
  ) as ProdutoParaTermo;
  if (!limpo.nome) return { ok: false, message: "Preencha primeiro o nome do insumo, em “Item”." };
  const resposta = await consultarIaEmCampos("textos_termo", {
    instrucoes: INSTRUCOES_TERMO,
    mensagem: mensagemTermo(limpo),
    maxTokens: 4_000,
    esquema: ESQUEMA_TERMO,
  });
  return resposta.ok ? { ok: true, ...interpretarTermo(resposta.dados) } : resposta;
}
