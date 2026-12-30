type ErroBanco = { code?: string | null; message?: string | null; details?: string | null };

type Registro = { id: number; ativo?: boolean | null } & Record<string, unknown>;
/** Só o que a consulta precisa: serve ao cliente tipado e ao sem tipos. */
export type ClienteLeitura = {
  from: (tabela: string) => {
    select: (colunas: string) => {
      ilike: (coluna: string, valor: string) => {
        limit: (n: number) => PromiseLike<{ data: unknown; error: unknown }>;
      };
    };
  };
};

/** Índices de nome único dos cadastros: qual tabela, qual coluna e como chamar o registro. */
const NOMES_UNICOS = {
  insumos_especificacao_key: { tabela: "insumos", coluna: "especificacao", extra: "fabricante", quem: "um insumo", inativo: true },
  equipamentos_nome_key: { tabela: "equipamentos", coluna: "nome", extra: null, quem: "um equipamento", inativo: false },
  tipo_insumos_nome_key: { tabela: "tipo_insumos", coluna: "nome", extra: null, quem: "um tipo de insumo", inativo: true },
  coordenacoes_area_nome_unico: { tabela: "coordenacoes_area", coluna: "nome", extra: null, quem: "um laboratório ou área", inativo: true },
  fontes_recurso_nome_unico: { tabela: "fontes_recurso", coluna: "nome", extra: null, quem: "uma fonte de pagamento", inativo: true },
} as const;

const textoLimpo = (valor: unknown) => (typeof valor === "string" ? valor.trim() : "");

/**
 * Nome que já existe no cadastro. Não é erro do app: a pessoa precisa saber qual
 * registro é, e a tentativa não vai para Erros do app (30/12/2026). Devolve null
 * quando a recusa é outra, para seguir pelo caminho normal.
 */
export async function mensagemNomeRepetido(
  cliente: unknown,
  erro: ErroBanco | null | undefined,
  nome: unknown,
): Promise<string | null> {
  if (erro?.code !== "23505") return null;
  const detalhe = `${erro.message ?? ""} ${erro.details ?? ""}`;
  const indice = (Object.keys(NOMES_UNICOS) as Array<keyof typeof NOMES_UNICOS>).find((chave) => detalhe.includes(chave));
  if (!indice) return null;
  const { tabela, coluna, extra, quem, inativo } = NOMES_UNICOS[indice];
  const digitado = textoLimpo(nome);

  let registro: Registro | undefined;
  if (digitado) {
    try {
      const colunas = ["id", coluna, extra, inativo ? "ativo" : null].filter(Boolean).join(", ");
      const { data, error } = await (cliente as ClienteLeitura)
        .from(tabela)
        .select(colunas)
        // % e _ do nome são texto, não curinga
        .ilike(coluna, digitado.replace(/[\\%_]/g, "\\$&"))
        .limit(1);
      // sem a leitura, a mensagem sai só com o nome digitado
      if (!error) registro = (data as Registro[] | null)?.[0];
    } catch {
      // idem: a consulta nem respondeu
    }
  }
  const nomeGravado = textoLimpo(registro?.[coluna]) || digitado;
  const dados = [
    registro ? `nº ${registro.id}` : null,
    extra ? textoLimpo(registro?.[extra]) || null : null,
    registro?.ativo === false ? "inativo" : null,
  ].filter(Boolean);
  const qual = `${nomeGravado ? `: “${nomeGravado}”` : ""}${dados.length > 0 ? ` (${dados.join(", ")})` : ""}`;
  const saida =
    registro?.ativo === false ? "Reative o que já existe ou use outro nome." : "Edite o que já existe ou use outro nome.";
  return `Já existe ${quem} com este nome${qual}. ${saida}`;
}
