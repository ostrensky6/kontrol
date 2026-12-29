"use server";

import { revalidatePath } from "next/cache";

import { usuarioAtual } from "@/lib/auth/roles";
import { arquivoParaIa } from "@/lib/ia/arquivo";
import { consultarIaEmCampos } from "@/lib/ia/servidor";
import { lerItensDoPedido } from "@/lib/pedido/itens-comparados-dados";
import { lerLeituras } from "@/lib/pedido/leituras-dados";
import { MAXIMO_DE_LEITURAS, lerEGuardarDocumentos } from "@/lib/pedido/ler-documentos";
import { precisaLer } from "@/lib/pedido/linhas-do-documento";
import { ESQUEMA_NOTA, INSTRUCOES_NOTA, dadosDoXml, mensagemNota, notaDoMotor, notaGuardada } from "@/lib/pedido/nota-fiscal";
import { quantos } from "@/lib/plural";
import { createClientUntyped } from "@/lib/supabase/server";

/**
 * Lê as notas fiscais do pedido que ainda não foram lidas e guarda a leitura,
 * para a tela conferir com o pedido e o orçamento escolhido. Não muda o pedido,
 * a compra nem o pagamento. `deNovo` lê todas outra vez.
 */
export async function conferirNotaComIa(pedidoId: number, { deNovo = false }: { deNovo?: boolean } = {}): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClientUntyped();
  // a RLS decide: quem não vê o pedido não acha nota nenhuma
  const [itens, anexos, usuario] = await Promise.all([
    lerItensDoPedido(supabase, pedidoId),
    supabase.from("pedidos_internos_anexos").select("id, titulo, storage_path").eq("pedido_interno_id", pedidoId).eq("tipo", "nota_fiscal").order("id"),
    usuarioAtual(),
  ]);
  if (itens.error || anexos.error) return { ok: false, message: "Não foi possível ler os documentos do pedido. Tente de novo." };
  const notas = ((anexos.data ?? []) as { id: number; titulo: string | null; storage_path: string | null }[])
    .filter((anexo) => anexo.storage_path)
    .map((anexo) => ({ anexoId: Number(anexo.id), nome: anexo.titulo ?? "nota fiscal" }));
  if (!itens.data.length || !notas.length) return { ok: false, message: "Anexe primeiro o arquivo da nota fiscal." };
  const guardadas = await lerLeituras(supabase, "nota_fiscal", notas.map((nota) => nota.anexoId));
  if (!guardadas) return { ok: false, message: "Não foi possível ver o que já foi lido. Tente de novo." };
  const lidas = new Map(guardadas.map((leitura) => [leitura.anexoId, notaGuardada(leitura.dados)]));
  const falta = notas.filter((nota) => deNovo || precisaLer(lidas.get(nota.anexoId), itens.data)).slice(0, MAXIMO_DE_LEITURAS);

  const falhas = await lerEGuardarDocumentos({ supabase, pedidoId, tipo: "nota_fiscal", usuarioId: usuario?.id ?? null }, falta, async ({ conteudo, nome }) => {
    const arquivo = await arquivoParaIa(conteudo, nome);
    const xml = arquivo ? null : dadosDoXml(await conteudo.text());
    if (!arquivo && !xml) return { ok: false, message: "a leitura aceita PDF, foto (JPG, PNG ou WebP) ou o XML da NF-e." };
    const resposta = await consultarIaEmCampos("ler_nota_fiscal", {
      instrucoes: INSTRUCOES_NOTA,
      mensagem: mensagemNota(itens.data, xml),
      maxTokens: 8_000,
      ...(arquivo ? { arquivo } : {}),
      esquema: ESQUEMA_NOTA,
    });
    if (!resposta.ok) return resposta;
    const leitura = notaDoMotor(resposta.dados, itens.data, xml);
    if (leitura.ehNota && leitura.total === null && !leitura.linhas.length) return { ok: false, message: "não consegui ler esta nota. Confira se o arquivo está nítido." };
    return { ok: true, leitura };
  });

  revalidatePath(`/pedido/${pedidoId}`);
  if (falhas.length) return { ok: false, message: falhas.join(" ") };
  return { ok: true, message: falta.length ? `Li ${quantos(falta.length, "nota")}.` : "As notas já estavam lidas." };
}
