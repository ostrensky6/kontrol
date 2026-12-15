/**
 * Números do patrimônio no cadastro do equipamento (relatório de 14/12/2026).
 *
 * Um equipamento com quantidade maior que 1 tem um número por unidade, todos
 * no mesmo cadastro. Cada número é uma unidade em `equipamento_unidades`
 * (coluna `codigo_patrimonio`), a mesma tabela de Estoque > Equipamentos: a
 * unidade criada aqui aparece lá, com manutenção, calibração e reserva.
 *
 * Regras: o formulário nunca apaga unidade (ela pode ter histórico); número
 * apagado deixa a unidade sem patrimônio. Número novo cria unidade, até o
 * limite da quantidade do cadastro.
 */
export const PATRIMONIO_MAX = 80;

/** Uma linha do formulário: unidade que já existe (com id) ou número novo (sem id). */
export type LinhaPatrimonio = { unidadeId: number | null; codigo: string };

/** Unidade já cadastrada do equipamento. */
export type UnidadePatrimonio = { id: number; codigo_patrimonio: string | null; numero_serie?: string | null };

export type PlanoPatrimonios = {
  /** unidades que mudam de número (null = ficou sem patrimônio) */
  atualizar: { id: number; codigo: string | null }[];
  /** números novos: cada um vira uma unidade */
  inserir: string[];
};

function limpo(valor: unknown): string {
  return String(valor ?? "").replace(/\s+/g, " ").trim();
}

function chave(valor: unknown): string {
  return limpo(valor).toLowerCase();
}

/**
 * Linhas enviadas pelo formulário (campo oculto `_patrimonios`, em JSON).
 * null = o campo não veio no envio: nada a sincronizar.
 */
export function linhasPatrimonioDoFormulario(formData: FormData): LinhaPatrimonio[] | null {
  if (formData.get("_patrimonios_enviado") !== "1") return null;
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(formData.get("_patrimonios") ?? "[]"));
  } catch {
    return [];
  }
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((item): LinhaPatrimonio[] => {
    if (item == null || typeof item !== "object") return [];
    const { unidadeId, codigo } = item as { unidadeId?: unknown; codigo?: unknown };
    const id = Number(unidadeId);
    return [{ unidadeId: Number.isSafeInteger(id) && id > 0 ? id : null, codigo: limpo(codigo) }];
  });
}

/** Linhas que o formulário mostra: as unidades que já existem e, até a quantidade, linhas vazias. */
export function linhasIniciaisPatrimonio(unidades: readonly UnidadePatrimonio[], quantidade: number): LinhaPatrimonio[] {
  const linhas: LinhaPatrimonio[] = unidades.map((unidade) => ({ unidadeId: unidade.id, codigo: limpo(unidade.codigo_patrimonio) }));
  const total = Number.isFinite(quantidade) ? Math.max(Math.floor(quantidade), 0) : 0;
  while (linhas.length < total) linhas.push({ unidadeId: null, codigo: "" });
  return linhas;
}

/** O que gravar: troca de número em unidade existente e unidade nova para cada número novo. */
export function planoPatrimonios(existentes: readonly UnidadePatrimonio[], linhas: readonly LinhaPatrimonio[]): PlanoPatrimonios {
  const porId = new Map(existentes.map((unidade) => [unidade.id, unidade]));
  const plano: PlanoPatrimonios = { atualizar: [], inserir: [] };
  for (const linha of linhas) {
    const codigo = limpo(linha.codigo);
    if (linha.unidadeId != null) {
      const atual = porId.get(linha.unidadeId);
      // unidade que não é deste equipamento (ou sumiu) não é tocada
      if (!atual) continue;
      if (limpo(atual.codigo_patrimonio) !== codigo) plano.atualizar.push({ id: atual.id, codigo: codigo || null });
    } else if (codigo) {
      plano.inserir.push(codigo);
    }
  }
  return plano;
}

/**
 * Confere as linhas antes de gravar. Devolve a mensagem do primeiro problema,
 * ou null. `quantidade` é a do cadastro que está sendo salvo.
 */
export function validarPatrimonios(
  existentes: readonly UnidadePatrimonio[],
  linhas: readonly LinhaPatrimonio[],
  quantidade: number,
): string | null {
  const vistos = new Set<string>();
  for (const linha of linhas) {
    const codigo = limpo(linha.codigo);
    if (!codigo) continue;
    if (codigo.length > PATRIMONIO_MAX) return `Número do patrimônio com mais de ${PATRIMONIO_MAX} caracteres: ${codigo.slice(0, 30)}…`;
    if (vistos.has(chave(codigo))) return `O número ${codigo} aparece em mais de uma unidade.`;
    vistos.add(chave(codigo));
  }
  const { inserir } = planoPatrimonios(existentes, linhas);
  const depois = existentes.length + inserir.length;
  if (inserir.length > 0 && depois > Math.floor(quantidade)) {
    return `São ${depois} unidades com número para uma quantidade de ${Math.floor(quantidade)}. Aumente a quantidade ou tire um número.`;
  }
  return null;
}

/** Texto da coluna da lista: "PAT-001, PAT-002"; sem número, vazio. */
export function textoPatrimonios(unidades: readonly UnidadePatrimonio[]): string {
  return unidades.map((unidade) => limpo(unidade.codigo_patrimonio)).filter(Boolean).join(", ");
}
