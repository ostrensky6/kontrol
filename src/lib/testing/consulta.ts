/** Consulta de teste: qualquer encadeamento devolve a mesma resposta. */
export function consultaCom(resposta: { data: unknown; error: { message: string; code?: string } | null }) {
  const consulta: object = new Proxy(() => {}, {
    get: (_alvo, nome) =>
      nome === "then" ? (resolver: (valor: unknown) => unknown) => Promise.resolve(resposta).then(resolver) : () => consulta,
  });
  // o cliente de verdade tem tipos por tabela; aqui basta encadear
  return consulta as never;
}

/** O banco não respondeu. */
export const consultaSemResposta = () => consultaCom({ data: null, error: { message: "canceling statement due to statement timeout" } });
