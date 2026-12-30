import "server-only";

import type { Leitura } from "@/lib/supabase/leitura";
import type { createClient } from "@/lib/supabase/server";
import { empresaDeRegistro, type EmpresaEmissora } from "./empresas-emissoras";
import type { IdentidadeInstitucional } from "./identidade-institucional";
import { normalizarAssinante, type Assinante, type SecaoPadrao } from "./textos-proposta";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/**
 * Dados do documento que não estão nos itens: nomes das análises (catálogo),
 * cadastro da empresa emissora e seções padrão (0135). Falha de leitura não
 * derruba a tela: volta vazio, o rótulo fica em `leitura.falhas` e a tela
 * avisa. A emissão, que congela o documento, para quando há falha.
 */
export async function carregarComplementosDocumento(
  supabase: Cliente,
  leitura: Leitura,
  args: {
    identidade: IdentidadeInstitucional;
    codigosAnalises: Array<string | null | undefined>;
    comSecoes?: boolean;
    /** só para as telas em que se escolhe quem assina */
    comSignatarios?: boolean;
  },
): Promise<{
  nomesAnalises: Record<string, string>;
  empresa: EmpresaEmissora;
  secoesPadrao: SecaoPadrao[];
  signatarios: Assinante[] | null;
}> {
  const codigos = [...new Set(args.codigosAnalises.filter((c): c is string => Boolean(c)))];
  const [analises, empresa, secoes, signatarios] = await Promise.all([
    codigos.length
      ? leitura.de("nomes das análises", supabase.from("analises").select("codigo, nome").in("codigo", codigos))
      : Promise.resolve({ data: [] as Array<{ codigo: string; nome: string | null }> }),
    leitura.de("empresa emissora", supabase.from("empresas_emissoras").select("*").eq("codigo", args.identidade.id).maybeSingle()),
    args.comSecoes
      ? leitura.de(
          "textos padrão da proposta",
          supabase
            .from("proposta_secoes_padrao")
            .select("chave, titulo, texto, ordem, ativo")
            .eq("empresa_codigo", args.identidade.id)
            .order("ordem"),
        )
      : Promise.resolve({ data: [] as SecaoPadrao[] }),
    args.comSignatarios
      ? leitura.de(
          "quem assina a proposta",
          supabase.from("proposta_signatarios").select("nome, cargo, registro").eq("ativo", true).order("ordem").order("nome"),
        )
      : Promise.resolve({ data: null }),
  ]);

  const nomesAnalises: Record<string, string> = {};
  for (const a of analises.data ?? []) if (a.nome?.trim()) nomesAnalises[a.codigo] = a.nome.trim();

  return {
    nomesAnalises,
    empresa: empresaDeRegistro(empresa.data, args.identidade),
    secoesPadrao: (secoes.data ?? []) as SecaoPadrao[],
    signatarios: signatarios.data?.flatMap((s) => normalizarAssinante(s) ?? []) ?? null,
  };
}
