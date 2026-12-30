import Link from "next/link";
import { FileText, QrCode as IconeQr, Search } from "lucide-react";

import { HelpLegend, HelpTip } from "@/components/common/HelpTip";
import { CLASSE_BOTAO_ICONE, IconeAcao } from "@/components/common/IconeAcao";
import { EditarBemBotao } from "@/components/estoque/BemForm";
import { SeloSituacao } from "@/components/estoque/SeloSituacao";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  FILTRO_OUTRAS,
  FILTRO_VAZIO,
  PROPRIETARIOS_PADRAO,
  camposFaltantes,
  fichaDoBem,
  nomeDoBem,
  resumirBens,
  rotuloRegime,
  valoresEmUso,
  type BemPatrimonial,
  type FiltrosBens,
} from "@/lib/equipamentos/bens";
import { formatCurrency } from "@/lib/formatters";
import { quantos } from "@/lib/plural";

export const BENS_POR_PAGINA = 50;

const campoCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm text-foreground";

/** Endereço da lista (ou da exportação) com os filtros de agora. */
export function hrefBens(filtros: FiltrosBens, extras: Record<string, string | undefined> = {}, base = "/estoque/equipamentos"): string {
  const query = new URLSearchParams();
  for (const [chave, valor] of Object.entries({ ...filtros, ...extras })) if (valor) query.set(chave, valor);
  const texto = query.toString();
  return texto ? `${base}?${texto}` : base;
}

function Seletor({ nome, rotulo, todos, valor, opcoes, largura = "sm:w-44" }: {
  nome: string;
  rotulo: string;
  todos: string;
  valor?: string;
  opcoes: { valor: string; rotulo: string }[];
  largura?: string;
}) {
  return (
    <>
      <label htmlFor={`bens-${nome}`} className="sr-only">{rotulo}</label>
      {/* o filtro que veio no endereço continua escolhido, mesmo que nenhum bem o tenha mais */}
      <select id={`bens-${nome}`} name={nome} defaultValue={valor ?? ""} className={`${campoCls} w-[calc(50%-0.25rem)] ${largura}`}>
        <option value="">{todos}</option>
        {opcoes.map((opcao) => <option key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</option>)}
        {valor && !opcoes.some((opcao) => opcao.valor === valor) && <option value={valor}>{valor}</option>}
      </select>
    </>
  );
}

const comoOpcoes = (valores: string[], vazio: string) => [
  ...valores.map((valor) => ({ valor, rotulo: valor })),
  { valor: FILTRO_VAZIO, rotulo: vazio },
];

export function FiltrosDosBens({ bens, filtros }: { bens: readonly BemPatrimonial[]; filtros: FiltrosBens }) {
  const outrosDonos = valoresEmUso(bens.map((bem) => bem.proprietario)).filter((nome) => !(PROPRIETARIOS_PADRAO as readonly string[]).includes(nome));
  const projetos = [...new Map(bens.filter((bem) => bem.projeto_id != null).map((bem) => [String(bem.projeto_id), bem.projeto ?? `Projeto #${bem.projeto_id}`]))]
    .map(([valor, rotulo]) => ({ valor, rotulo }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  const temFiltro = Object.values(filtros).some(Boolean);
  return (
    <form role="search" aria-label="Filtrar os bens" className="mt-4 flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-64">
        <label htmlFor="bens-q" className="sr-only">Buscar por código, bem, série ou nota fiscal</label>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input id="bens-q" type="search" name="q" defaultValue={filtros.q ?? ""} placeholder="Código, bem, série ou nota" className={`${campoCls} w-full pl-8`} />
      </div>
      <Seletor
        nome="proprietario"
        rotulo="Proprietário"
        todos="Todos os proprietários"
        largura="sm:w-52"
        valor={filtros.proprietario}
        opcoes={[
          ...PROPRIETARIOS_PADRAO.map((nome) => ({ valor: nome as string, rotulo: nome as string })),
          { valor: FILTRO_OUTRAS, rotulo: "Outras instituições" },
          ...outrosDonos.map((nome) => ({ valor: nome, rotulo: nome })),
          { valor: FILTRO_VAZIO, rotulo: "Sem proprietário" },
        ]}
      />
      <Seletor nome="projeto" rotulo="Projeto" todos="Todos os projetos" valor={filtros.projeto} opcoes={[...projetos, { valor: FILTRO_VAZIO, rotulo: "Projeto a definir" }]} />
      <Seletor nome="local" rotulo="Local de uso" todos="Todos os locais" valor={filtros.local} opcoes={comoOpcoes(valoresEmUso(bens.map((bem) => bem.local_uso)), "Sem local")} />
      <Seletor nome="guarda" rotulo="Responsável pela guarda" todos="Todos os responsáveis" valor={filtros.guarda} largura="sm:w-52" opcoes={comoOpcoes(valoresEmUso(bens.map((bem) => bem.responsavel_guarda)), "Sem responsável")} />
      <Seletor
        nome="cadastro"
        rotulo="Cadastro"
        todos="Todos os cadastros"
        valor={filtros.cadastro}
        opcoes={[{ valor: "completo", rotulo: "Cadastro completo" }, { valor: "incompleto", rotulo: "Cadastro incompleto" }]}
      />
      <button className="inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-500">Filtrar</button>
      {temFiltro && (
        <Link href="/estoque/equipamentos" className="inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
          Limpar
        </Link>
      )}
    </form>
  );
}

export function ResumoDosBens({ bens }: { bens: readonly BemPatrimonial[] }) {
  const resumo = resumirBens(bens);
  if (resumo.total === 0) return null;
  const partes = [
    quantos(resumo.total, "bem", "bens"),
    resumo.atgc > 0 && `ATGC ${resumo.atgc}`,
    resumo.ufpr > 0 && `UFPR ${resumo.ufpr}`,
    resumo.outras > 0 && `outras instituições ${resumo.outras}`,
    resumo.semDono > 0 && `sem proprietário ${resumo.semDono}`,
    resumo.incompletos > 0 && `${quantos(resumo.incompletos, "cadastro incompleto", "cadastros incompletos")}`,
    resumo.valor > 0 && `${formatCurrency(resumo.valor)} em valor de referência`,
  ].filter(Boolean);
  return <p aria-label="Resumo dos bens" className="mt-3 text-sm text-muted-foreground">{partes.join(" · ")}</p>;
}

/** Tabela compacta: um bem por linha, com o detalhe na ficha. */
export function TabelaDeBens({ bens, podeEditar, filtrada }: { bens: readonly BemPatrimonial[]; podeEditar: boolean; filtrada: boolean }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
      <Table cartaoNoCelular densidade="compacta" className="[--tabela-borda:0.75rem] [--tabela-px:0.5rem]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Patrimônio</TableHead>
            <TableHead className="min-w-44">Bem</TableHead>
            <TableHead>Proprietário</TableHead>
            <TableHead className="min-w-28">Projeto</TableHead>
            <TableHead className="min-w-28">Local de uso</TableHead>
            <TableHead className="min-w-24">Guarda</TableHead>
            <TableHead>
              <span className="inline-flex items-center gap-1">
                Situação
                <HelpTip title="Situação do bem">
                  <HelpLegend
                    items={[
                      { tom: "info", rotulo: "Operacional", texto: "pronto para uso" },
                      { tom: "atencao", rotulo: "Em manutenção", texto: "fora de uso até concluir o serviço" },
                      { tom: "info", rotulo: "Calibração pendente", texto: "calibração programada, ainda no prazo" },
                      { tom: "critico", rotulo: "Calibração vencida", texto: "não usar até recalibrar" },
                      { tom: "neutro", rotulo: "Reservado", texto: "separado para um uso específico" },
                      { tom: "neutro", rotulo: "Inativo", texto: "fora de operação" },
                      { tom: "neutro", rotulo: "Descartado", texto: "saiu do patrimônio" },
                      { tom: "atencao", rotulo: "Incompleto", texto: "falta algum campo obrigatório da planilha padrão" },
                    ]}
                  />
                </HelpTip>
              </span>
            </TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bens.map((bem) => {
            const detalhe = [bem.tipo_bem, bem.fabricante, bem.modelo, bem.numero_serie && `série ${bem.numero_serie}`].filter(Boolean).join(" · ");
            const faltam = bem.cadastro_completo ? [] : camposFaltantes(fichaDoBem(bem)).map((campo) => campo.rotulo);
            return (
              <TableRow key={bem.id}>
                <TableCell data-label="Patrimônio">
                  <span className="block max-w-36 break-words font-mono text-xs">{bem.codigo_patrimonio ?? "—"}</span>
                  <span className="block text-[11px] text-muted-foreground">#{bem.id}</span>
                </TableCell>
                <TableCell data-titulo="">
                  <Link href={`/estoque/equipamentos?focus=${bem.id}`} className="font-medium underline-offset-4 hover:underline">{bem.bem ?? `Bem #${bem.id}`}</Link>
                  {detalhe && <span className="block text-xs text-muted-foreground">{detalhe}</span>}
                </TableCell>
                <TableCell data-label="Proprietário">
                  {bem.proprietario ?? "—"}
                  {bem.regime_uso && <span className="block text-xs text-muted-foreground">{rotuloRegime(bem.regime_uso)}</span>}
                </TableCell>
                <TableCell data-label="Projeto" className="text-muted-foreground">{bem.projeto ?? "A definir"}</TableCell>
                <TableCell data-label="Local de uso" className="text-muted-foreground">{bem.local_uso ?? "—"}</TableCell>
                <TableCell data-label="Guarda" className="text-muted-foreground">{bem.responsavel_guarda ?? "—"}</TableCell>
                <TableCell data-label="Situação">
                  <SeloSituacao status={bem.status_operacional} ativo={bem.ativo} />
                  {!bem.cadastro_completo && (
                    <span title={faltam.length > 0 ? `Falta: ${faltam.join(", ")}` : undefined} className="mt-1 block w-fit rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-strong">
                      Incompleto
                    </span>
                  )}
                </TableCell>
                <TableCell data-label="Ações">
                  <div className="flex justify-end gap-0.5">
                    {podeEditar && <EditarBemBotao bem={bem} />}
                    <Link href={`/estoque/equipamentos?focus=${bem.id}`} className={CLASSE_BOTAO_ICONE}>
                      <IconeAcao icone={FileText} rotulo={`Ficha de ${nomeDoBem(bem)}`} />
                    </Link>
                    <Link href={`/etiquetas?tipo=equipamentos&id=${bem.id}`} className={CLASSE_BOTAO_ICONE}>
                      <IconeAcao icone={IconeQr} rotulo={`Etiqueta QR de ${nomeDoBem(bem)}`} />
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
          {bens.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="py-6 text-center text-muted-foreground">
                {filtrada ? "Nenhum bem com estes filtros." : "Nenhum bem cadastrado. Cadastre um ou importe a planilha."}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function PaginasDosBens({ pagina, paginas, filtros }: { pagina: number; paginas: number; filtros: FiltrosBens }) {
  if (paginas <= 1) return null;
  const link = "inline-flex h-8 items-center rounded-md border border-input bg-card px-3 font-medium hover:bg-accent";
  return (
    <nav aria-label="Páginas dos bens" className="mt-3 flex items-center gap-3 text-sm">
      {pagina > 1 && <Link className={link} href={hrefBens(filtros, { pagina: pagina > 2 ? String(pagina - 1) : undefined })}>Anterior</Link>}
      <span className="text-muted-foreground">Página {pagina} de {paginas}</span>
      {pagina < paginas && <Link className={link} href={hrefBens(filtros, { pagina: String(pagina + 1) })}>Próxima</Link>}
    </nav>
  );
}
