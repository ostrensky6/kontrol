import { NextResponse, type NextRequest } from "next/server";
import type { createClientUntyped } from "@/lib/supabase/server";

/** O link assinado nasce no clique e vale só o tempo de abrir o arquivo. */
const VALIDADE_SEGUNDOS = 120;

export function textoSimples(mensagem: string, status: number) {
  return new Response(mensagem, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Leva ao arquivo do Storage privado; `?baixar=1` baixa com o nome original. */
export async function redirecionarParaArquivo(
  request: NextRequest,
  supabase: Pick<Awaited<ReturnType<typeof createClientUntyped>>, "storage">,
  arquivo: { bucket: string; path: string; nome: string | null },
  mensagemErro: string,
) {
  const baixar = request.nextUrl.searchParams.get("baixar") === "1";
  const { data, error } = await supabase.storage
    .from(arquivo.bucket)
    .createSignedUrl(arquivo.path, VALIDADE_SEGUNDOS, baixar ? { download: arquivo.nome ?? true } : undefined);
  if (error || !data?.signedUrl) return textoSimples(mensagemErro, 502);
  const resposta = NextResponse.redirect(new URL(data.signedUrl, request.nextUrl.origin), 303);
  resposta.headers.set("Cache-Control", "no-store");
  return resposta;
}
