import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

import { contarPropostasComOCliente, funilDeOrcamentos } from "@/lib/inicio/orcamentos-inicio";
import { lerTudo } from "@/lib/supabase/ler-tudo";

type Versao = { id: number; demanda_id: number | null; status: string; valido_ate: string | null };
type Orcamento = { id: number; status: string | null };
type Laboratorio = { id: number; demanda_id: number | null; status: string; status_operacional: string | null };
type Projeto = { id: number; demanda_id: number | null; status: string };

export type OrcamentosDoInicio = {
  /** propostas que esperam a resposta do cliente; nulo quando a leitura falhou */
  comOCliente: number | null;
  /** um orçamento por fase; nulo quando não foi pedido ou quando alguma leitura falhou */
  funil: Array<{ status: string; total: number }> | null;
  erro: boolean;
};

/**
 * Leitura dos números de Orçamentos do Início. O número do cartão vem das propostas;
 * o funil, só para quem decide, vem das fases dos orçamentos. Leitura que falha
 * devolve nulo: a tela mostra "sem dado", nunca zero.
 */
export async function lerOrcamentosDoInicio(
  supabase: SupabaseClient,
  { comFunil, hoje }: { comFunil: boolean; hoje: string },
): Promise<OrcamentosDoInicio> {
  const ler = <T>(tabela: string, colunas: string) =>
    lerTudo<T>((de, ate) => supabase.from(tabela).select(colunas).order("id").range(de, ate));

  const [versoes, orcamentos, laboratorio, projetos] = await Promise.all([
    ler<Versao>("orcamento_final_versoes", "id, demanda_id, status, valido_ate"),
    comFunil ? ler<Orcamento>("demandas_propostas", "id, status") : null,
    comFunil ? ler<Laboratorio>("orcamentos", "id, demanda_id, status, status_operacional") : null,
    comFunil ? ler<Projeto>("orcamento_projetos", "id, demanda_id, status") : null,
  ]);
  if (versoes.error) return { comOCliente: null, funil: null, erro: true };

  const comOCliente = contarPropostasComOCliente(versoes.data, hoje);
  if (!orcamentos || !laboratorio || !projetos) return { comOCliente, funil: null, erro: false };
  if (orcamentos.error || laboratorio.error || projetos.error) return { comOCliente, funil: null, erro: true };

  return {
    comOCliente,
    funil: funilDeOrcamentos({
      orcamentos: orcamentos.data,
      versoes: versoes.data,
      laboratorio: laboratorio.data,
      projetos: projetos.data,
      hoje,
    }),
    erro: false,
  };
}
