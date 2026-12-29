import type { NextRequest } from "next/server";

import { filtrarBens, lerFiltrosBens } from "@/lib/equipamentos/bens";
import { lerContextoBens } from "@/lib/equipamentos/bens-banco";
import { criarBaseBens } from "@/lib/equipamentos/bens-planilha";
import { respostaXlsx } from "@/lib/equipamentos/resposta-xlsx";
import { hojeIso } from "@/lib/formatters";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Base patrimonial em Excel: a lista da tela, com os mesmos filtros do endereço. */
export async function GET(request: NextRequest) {
  const { contexto, erro } = await lerContextoBens(await createClientUntyped());
  if (erro) return new Response(erro, { status: 500 });
  const filtros = lerFiltrosBens(Object.fromEntries(request.nextUrl.searchParams));
  return respostaXlsx(criarBaseBens(filtrarBens(contexto.bens, filtros), contexto.listas), `bens-patrimoniais-${hojeIso()}.xlsx`);
}
