import { aprovarOrcamentoPublico } from "@/lib/actions/orcamento-projetos";
import { SubmitButton } from "@/components/common/SubmitButton";
import type { Metadata } from "next";
import { cache } from "react";
import { DocumentoProposta } from "@/components/orcamento/documento/DocumentoProposta";
import { formatCurrency as brl, formatDate, formatDateTime } from "@/lib/formatters";
import { ResponderProposta } from "@/components/orcamento/documento/ResponderProposta";
import { clienteDoLinkPublico } from "@/lib/orcamento/cliente-link-publico";
import { montarDocumentoProposta } from "@/lib/orcamento/documento-proposta";
import { empresaDoSnapshot, empresaPadrao } from "@/lib/orcamento/empresas-emissoras";
import { resolverIdentidadeComAviso } from "@/lib/orcamento/identidade-institucional";
import type { RespostaCliente } from "@/lib/orcamento/resposta-cliente";
import { textosDaVersao } from "@/lib/orcamento/textos-proposta";
import { entradaDoSnapshot, montarVisaoInterna } from "@/lib/orcamento/visao-interna";

export const dynamic = "force-dynamic";

type SnapshotParametro = {
  key?: string;
  label?: string;
  nominalRate?: number;
  amount?: number;
};

type SnapshotPublico = {
  demanda?: {
    titulo?: string | null;
    instituicao?: string | null;
    modalidade?: string | null;
    cliente_nome?: string | null;
    responsavel_interno?: string | null;
    escopo_preliminar?: string | null;
    descricao?: string | null;
    observacoes?: string | null;
  };
  orcamentos_analises?: Array<{
    orcamento_itens?: Array<{ id?: number }>;
  }>;
  orcamentos_projeto?: Array<{
    orcamento_projeto_analises?: Array<{ id?: number }>;
    orcamento_projeto_custos?: Array<{ id?: number }>;
  }>;
  consolidado?: {
    totalLaboratorioCusto?: number;
    totalProjetoCusto?: number;
    totalFinal?: number;
    parametrosProjeto?: SnapshotParametro[];
  };
};

type PayloadPublico = {
  snapshot: SnapshotPublico;
  versao: {
    id: number;
    numero: string;
    versao: number;
    status: string;
    valido_ate: string | null;
    total_final: number;
    textos_proposta?: unknown;
  };
  vencida?: boolean;
  aprovado_em: string | null;
  aprovado_por: string | null;
  /** última resposta do cliente por este link (0202) */
  resposta?: RespostaCliente | null;
};

const MENSAGEM_ERRO: Record<string, string> = {
  vencida: "Esta proposta venceu e não pode mais ser aprovada. Peça uma nova versão ao responsável.",
  outra_aprovada: "Outra versão desta proposta já foi aprovada. Fale com o responsável.",
  versao_nova: "Existe uma versão mais nova desta proposta. Peça o link atualizado ao responsável.",
  link_indisponivel: "Não foi possível concluir a aprovação. O link está indisponível.",
};

/** Falha nossa, passageira: o cliente não pode ler que o link dele é inválido. */
const LEITURA_FALHOU = "leitura-falhou";

/**
 * O snapshot traz custos e parâmetros internos: desde a 0132 só o servidor lê
 * (service_role) e a página entrega ao navegador apenas o que o cliente vê.
 */
const lerPropostaPublica = cache(async (token: string): Promise<PayloadPublico | null | typeof LEITURA_FALHOU> => {
  // `cache`: o título da aba e a página pedem a mesma proposta; uma leitura por abertura do link
  try {
    const supabase = await clienteDoLinkPublico();
    const { data, error } = await supabase.rpc("ler_orcamento_publico", { p_token: token });
    if (error) {
      console.error("Leitura do link público falhou:", error.message);
      return LEITURA_FALHOU;
    }
    return data as PayloadPublico | null;
  } catch (error) {
    console.error("Leitura do link público falhou:", error instanceof Error ? error.message : error);
    return LEITURA_FALHOU;
  }
});

/**
 * O que aparece fora da página (aba, prévia do link em mensagens): a empresa emissora,
 * nunca o Kontrol nem a descrição dele (ferramenta interna). Link com segredo no
 * endereço não entra em buscador.
 */
const FORA_DA_PAGINA = {
  description: "Proposta comercial para conferência e resposta.",
  robots: { index: false, follow: false },
} satisfies Metadata;

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const payload = await lerPropostaPublica(token);
  if (payload === LEITURA_FALHOU || !payload?.versao) return { title: "Proposta comercial", ...FORA_DA_PAGINA };
  const { identidade } = resolverIdentidadeComAviso(payload.snapshot?.demanda?.instituicao);
  return { title: `Proposta ${payload.versao.numero} · ${identidade.nomeLegal}`, ...FORA_DA_PAGINA };
}

export default async function AprovacaoPublicaPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const payload = await lerPropostaPublica(token);

  if (payload === LEITURA_FALHOU) {
    return (
      <AvisoSemProposta
        titulo="Não foi possível abrir a proposta agora"
        texto="O link continua valendo. Espere alguns minutos e abra de novo; se não abrir, fale com o responsável pela proposta."
      />
    );
  }
  if (!payload?.snapshot || !payload.versao) {
    return (
      <AvisoSemProposta
        titulo="Link indisponível"
        texto="Este link de aprovação é inválido, expirou ou foi revogado. Solicite um novo link ao responsável pela proposta."
      />
    );
  }

  const snapshot = payload.snapshot;
  const demanda = snapshot.demanda;
  const totalFinal = Number(payload.versao.total_final ?? snapshot.consolidado?.totalFinal ?? 0);
  const { identidade } = resolverIdentidadeComAviso(demanda?.instituicao);
  // Página do cliente: o mesmo documento da proposta impressa. Custos internos,
  // lucro, reserva e demais parâmetros não aparecem aqui.
  const visao = montarVisaoInterna(entradaDoSnapshot(snapshot, totalFinal));
  const documento = montarDocumentoProposta({
    versao: payload.versao,
    demanda: demanda ?? null,
    visao,
    textos: textosDaVersao({
      coluna: payload.versao.textos_proposta,
      snapshot,
      escopoLegado: demanda?.escopo_preliminar || demanda?.descricao || null,
      validadeTexto: `Valores válidos até ${formatDate(payload.versao.valido_ate)}.`,
    }),
    empresa: empresaDoSnapshot(snapshot, identidade) ?? empresaPadrao(identidade),
  });
  const aprovado = Boolean(payload.aprovado_em);
  const vencida = Boolean(payload.vencida) && !aprovado;
  const aprovadaPelaEquipe = !aprovado && payload.versao.status === "aprovado";
  const recusada = payload.versao.status === "recusado";
  const resposta = aprovado || aprovadaPelaEquipe ? null : payload.resposta;

  return (
    <main className="mx-auto max-w-[230mm] px-3 py-6 font-sans text-foreground sm:px-6 sm:py-8">
      <DocumentoProposta modelo={documento} />

      <section
        aria-label="Resposta à proposta"
        className="no-print mx-auto mt-4 w-full max-w-[210mm] rounded-lg border border-border bg-card p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Sua resposta</h2>
          <p className="text-sm tabular-nums">
            Valor total <b>{brl(totalFinal)}</b> · válida até {formatDate(payload.versao.valido_ate)}
          </p>
        </div>
        <div className="mt-3">
          {query.erro && (
            <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-strong">
              {MENSAGEM_ERRO[query.erro] ?? MENSAGEM_ERRO.link_indisponivel}
            </p>
          )}
          {resposta && (
            <div role="status" className="mb-3 rounded-lg bg-muted px-4 py-3 text-sm">
              <p className="font-medium">
                {resposta.tipo === "ajuste" ? "Pedido de ajuste enviado" : "Você informou que não vai seguir com a proposta"} em {formatDateTime(resposta.em)}
              </p>
              {resposta.mensagem && <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">{resposta.mensagem}</p>}
              <p className="mt-1 text-muted-foreground">
                {resposta.tipo === "ajuste"
                  ? "A equipe foi avisada e vai responder com uma nova versão ou um esclarecimento."
                  : recusada
                    ? "A equipe encerrou esta proposta. Se mudar de ideia, fale com o responsável."
                    : "A equipe foi avisada. Se mudar de ideia, você ainda pode aprovar abaixo."}
              </p>
            </div>
          )}
          {recusada ? null : vencida ? (
            <div className="rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning-strong">
              Esta proposta venceu em {formatDate(payload.versao.valido_ate)} e não pode mais ser aprovada. Peça uma nova versão abaixo ou ao responsável.
            </div>
          ) : aprovadaPelaEquipe ? (
            <div className="rounded-lg bg-leaf-50 px-4 py-3 text-sm text-leaf-800 dark:bg-leaf-950/40 dark:text-leaf-200">
              Esta proposta já está aprovada.
            </div>
          ) : aprovado ? (
            <div className="rounded-lg bg-leaf-50 px-4 py-3 text-sm text-leaf-800 dark:bg-leaf-950/40 dark:text-leaf-200">
              ✓ Proposta aprovada{payload.aprovado_por ? ` por ${payload.aprovado_por}` : ""}
              {payload.aprovado_em ? ` em ${formatDateTime(payload.aprovado_em)}` : ""}.
            </div>
          ) : (
            <form action={aprovarOrcamentoPublico} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="token" value={token} />
              <div className="min-w-56 flex-1">
                <label htmlFor="nome-aprovador" className="block text-xs font-medium text-muted-foreground">
                  Seu nome (para registro da aprovação)
                </label>
                <input
                  id="nome-aprovador"
                  name="nome"
                  required
                  placeholder="Nome de quem aprova"
                  className="mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
                />
              </div>
              <SubmitButton pendingLabel="Aprovando…" className="min-h-11 bg-brand-600 px-5 text-white hover:bg-brand-500">
                Aprovar proposta
              </SubmitButton>
            </form>
          )}
          {!recusada && !aprovado && !aprovadaPelaEquipe && (
            // vencida ainda aceita o pedido: é como o cliente solicita uma nova versão;
            // a key fecha e limpa o formulário depois de cada resposta gravada
            <ResponderProposta key={resposta?.em} token={token} tipos={vencida ? ["ajuste"] : resposta?.tipo === "recusa" ? ["ajuste"] : ["ajuste", "recusa"]} />
          )}
        </div>
      </section>
      <p className="no-print mt-4 text-center text-xs text-muted-foreground/80">
        {documento.empresa.nomeLegal} · valores em reais (BRL).
      </p>
    </main>
  );
}

function AvisoSemProposta({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="mx-auto max-w-lg px-6 py-24 text-center font-sans">
      <h1 className="text-xl font-semibold text-foreground">{titulo}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
    </main>
  );
}
