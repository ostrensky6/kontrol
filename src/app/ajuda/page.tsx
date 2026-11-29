import { AjudaCentro } from "@/components/ajuda/AjudaCentro";
import { HelpTip } from "@/components/common/HelpTip";
import { topicoDaUrl } from "@/lib/ajuda/secao";

export const metadata = {
  title: "Ajuda · Kontrol",
  description: "Central de ajuda com orientações de todos os módulos do app.",
};

export default async function AjudaPage({
  searchParams,
}: {
  searchParams: Promise<{ topico?: string | string[] }>;
}) {
  const query = await searchParams;
  // link direto: /ajuda?topico=pedido abre o tópico da tela de onde a pessoa veio
  const topico = topicoDaUrl(Array.isArray(query.topico) ? query.topico[0] : query.topico);
  return (
    <div className="min-h-dvh bg-transparent font-sans text-foreground">
      <main className="app-page-container">
        <div className="flex items-center gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Central de Ajuda</h1>
          <HelpTip title="Central de Ajuda">
            <p>Busque pelo assunto ou escolha o módulo na lista. Cada tópico explica uma área do app, com o passo a passo e as regras.</p>
            <p>O <b>?</b> ao lado dos títulos explica a parte da tela; o <b>?</b> no canto da barra do topo resume a tela aberta.</p>
          </HelpTip>
        </div>

        <div className="mt-6">
          <AjudaCentro key={topico?.id ?? "inicio"} topicoInicial={topico?.id} />
        </div>
      </main>
    </div>
  );
}
