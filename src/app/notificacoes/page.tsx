import Link from "next/link";
import { PageHeader } from "@/components/app/PageHeader";
import { PageShell } from "@/components/app/PageShell";
import { noGlossario } from "@/lib/glossario";
import { FormAcao } from "@/components/common/FormAcao";
import { HelpTip } from "@/components/common/HelpTip";
import {
  arquivarNotificacao,
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas,
} from "@/lib/actions/notificacoes";
import { caminhoNotificacao, destinoNotificacao, rotuloTipoNotificacao } from "@/lib/notifications/links";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClient } from "@/lib/supabase/server";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { novaLeitura } from "@/lib/supabase/leitura";
import { FORMA_ETIQUETA } from "@/components/common/Etiqueta";

/** O resto continua contado nos números do topo. */
const AVISOS_NA_TELA = 80;

type Notificacao = {
  id: number;
  tipo: string;
  titulo: string;
  corpo: string | null;
  entidade_tipo: string | null;
  entidade_id: number | null;
  papel_destino: string | null;
  permissao_destino: string | null;
  usuario_destino: string | null;
  status: string;
  criado_em: string;
};

function formatarData(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function badgeClass(status: string) {
  if (status === "nao_lida") {
    return "bg-danger-soft text-danger-strong";
  }
  if (status === "arquivada") {
    return "bg-muted text-muted-foreground";
  }
  return "bg-success-soft text-success-strong";
}

export default async function NotificacoesPage() {
  const leitura = novaLeitura("/notificacoes");
  const supabase = await createClient();
  // Só os avisos destinados a este usuário (por pessoa, papel ou permissão),
  // com o estado de leitura dele (0128).
  const { data } = await leitura.de("avisos", lerTudo((de, ate) => supabase
    .from("v_minhas_notificacoes")
    .select(
      "id,tipo,titulo,corpo,entidade_tipo,entidade_id,papel_destino,permissao_destino,usuario_destino,status,criado_em",
    )
    .neq("status", "arquivada")
    .order("criado_em", { ascending: false })
    .order("id", { ascending: false })
    .range(de, ate)));

  // avisos gravados pelo banco ainda trazem palavras antigas: o glossário (10.5) vale aqui também
  const notificacoes = ((data ?? []) as Notificacao[]).map((n) => ({ ...n, titulo: noGlossario(n.titulo), corpo: noGlossario(n.corpo) }));
  const naoLidas = notificacoes.filter((item) => item.status === "nao_lida").length;
  const aguardandoAcao = notificacoes.filter(
    (item) => item.tipo === "aprovacao_pendente" && item.status === "nao_lida",
  ).length;
  const estoque = notificacoes.filter(
    (item) => ["reposicao", "falta_plano", "vencimento"].includes(item.tipo) && item.status === "nao_lida",
  ).length;

  return (
    <PageShell>
      <AvisoLeitura falhas={leitura.falhas} />
      <PageHeader
        title="Notificações"
        help={
          <HelpTip title="Notificações">
            <p>Avisos para você, de todos os módulos: etapas que esperam sua ação, faltas, reposições, vencimentos e incidentes.</p>
            <p>O sino no topo de qualquer tela mostra os avisos não lidos e o que está aguardando você.</p>
          </HelpTip>
        }
        actions={
          naoLidas > 0 ? (
            <FormAcao action={marcarTodasNotificacoesLidas}>
              <button
                type="submit"
                className="rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground shadow-sm hover:bg-muted/50"
              >
                Marcar todas como lidas
              </button>
            </FormAcao>
          ) : undefined
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-3 2xl:grid-cols-4">
        <div className="flex flex-col justify-between rounded-md border border-border bg-card p-3 sm:p-4">
          <p className="text-xs font-semibold text-muted-foreground">
            Não lidas
          </p>
          <p className="mt-2 text-2xl font-bold text-foreground">{naoLidas}</p>
        </div>
        <div className="flex flex-col justify-between rounded-md border border-border bg-card p-3 sm:p-4">
          <p className="text-xs font-semibold text-muted-foreground">
            Aguardando sua ação
          </p>
          <p className="mt-2 text-2xl font-bold text-foreground">{aguardandoAcao}</p>
        </div>
        <div className="flex flex-col justify-between rounded-md border border-border bg-card p-3 sm:p-4">
          <p className="text-xs font-semibold text-muted-foreground">
            Estoque e reposição
          </p>
          <p className="mt-2 text-2xl font-bold text-foreground">{estoque}</p>
        </div>
      </div>

      {notificacoes.length === 0 ? (
        <div className="rounded-md border border-dashed border-input bg-card p-5 text-sm text-muted-foreground">
          Nenhuma notificação para você.
        </div>
      ) : (
        <div className="space-y-2">
          {notificacoes.length > AVISOS_NA_TELA && (
            <p className="text-sm text-muted-foreground">
              Mostrando os {AVISOS_NA_TELA} avisos mais recentes de {notificacoes.length}. Os números acima contam todos.
            </p>
          )}
          {notificacoes.slice(0, AVISOS_NA_TELA).map((item) => {
            const href = caminhoNotificacao(item.entidade_tipo, item.entidade_id);
            return (
              <article
                key={item.id}
                className="rounded-md border border-border bg-card p-4"
              >
                {/* no celular os botões descem: ao lado, o texto ficava com uma palavra por linha */}
                <div className="flex flex-wrap items-start justify-between gap-3 max-sm:flex-col">
                  <div className="min-w-0 flex-1 max-sm:w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`${FORMA_ETIQUETA} ${badgeClass(
                          item.status,
                        )}`}
                      >
                        {item.status === "nao_lida" ? "não lida" : item.status}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        {rotuloTipoNotificacao(item.tipo)} • {formatarData(item.criado_em)}
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-foreground">
                      {item.titulo}
                    </h2>
                    {item.corpo && (
                      <p className="mt-1 text-sm text-muted-foreground">{item.corpo}</p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Para: {destinoNotificacao(item)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {href && (
                      <Link
                        href={href}
                        className="toque inline-flex items-center justify-center rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/50"
                      >
                        Abrir
                      </Link>
                    )}
                    {item.status === "nao_lida" && (
                      <form action={marcarNotificacaoLida}>
                        <input type="hidden" name="notificacao_id" value={item.id} />
                        <button
                          type="submit"
                          aria-label={`Marcar como lida: ${item.titulo}`}
                          className="toque inline-flex items-center justify-center rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted/50"
                        >
                          {/* é uma ação: o verde fazia parecer que já estava lida */}
                          Marcar como lida
                        </button>
                      </form>
                    )}
                    <form action={arquivarNotificacao}>
                      <input type="hidden" name="notificacao_id" value={item.id} />
                      <button
                        type="submit"
                        aria-label={`Arquivar: ${item.titulo}`}
                        className="toque inline-flex items-center justify-center rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted/50"
                      >
                        Arquivar
                      </button>
                    </form>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
