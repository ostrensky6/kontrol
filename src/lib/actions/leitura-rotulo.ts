"use server";

import { interpretarRotulo, ESQUEMA_ROTULO, INSTRUCOES_ROTULO, mensagemRotulo, type CampoRotulo, type MaterialEsperado } from "@/lib/estoque/leitura-rotulo";
import { hojeIso } from "@/lib/formatters";
import { SO_PDF_OU_FOTO, arquivoParaIa } from "@/lib/ia/arquivo";
import type { RespostaIa } from "@/lib/ia/preencher";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { motivoArquivosRecusados } from "@/lib/pedido/anexos";
import { createClientUntyped } from "@/lib/supabase/server";

type LinhaInsumo = {
  especificacao: string | null;
  codigo_fabricante: string | null;
  quantidade_embalagem: number | string | null;
  unidade: string | null;
};

/**
 * Lê a foto do rótulo do material que chegou e devolve lote e validade, com o
 * que não bate com o cadastro. Não grava nada: a chegada é registrada pela
 * pessoa, com a permissão que o registro já exige.
 */
export async function lerRotuloComIa(formData: FormData): Promise<RespostaIa<CampoRotulo>> {
  const foto = formData.get("arquivo");
  if (!(foto instanceof File) || foto.size === 0) return { ok: false, message: "Escolha primeiro a foto do rótulo." };
  const recusado = motivoArquivosRecusados([foto]);
  if (recusado) return { ok: false, message: recusado };
  const arquivo = await arquivoParaIa(foto, foto.name);
  if (!arquivo) return { ok: false, message: SO_PDF_OU_FOTO };

  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("insumos")
    .select("especificacao, codigo_fabricante, quantidade_embalagem, unidade")
    .eq("id", Number(formData.get("insumo_id")))
    .maybeSingle();
  const insumo = data as LinhaInsumo | null;
  if (error || !insumo) return { ok: false, message: "Não foi possível ler o cadastro do insumo para conferir. Tente de novo." };
  const esperado: MaterialEsperado = {
    nome: insumo.especificacao ?? "",
    codigoFabricante: insumo.codigo_fabricante,
    // a compra pode ter outro conteúdo por embalagem que o cadastro
    conteudo: Number(formData.get("conteudo")) || Number(insumo.quantidade_embalagem) || null,
    unidade: insumo.unidade,
  };

  const resposta = await consultarIaEmCampos("ler_rotulo", {
    instrucoes: INSTRUCOES_ROTULO,
    mensagem: mensagemRotulo(esperado),
    maxTokens: 2_000,
    arquivo,
    esquema: ESQUEMA_ROTULO,
  });
  return resposta.ok ? { ok: true, ...interpretarRotulo(resposta.dados, esperado, hojeIso()) } : resposta;
}
