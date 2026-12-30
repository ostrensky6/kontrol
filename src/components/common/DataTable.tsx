"use client";

import * as React from "react";
import {
  type ColumnDef,
  type ColumnFiltersState,
  type FilterFn,
  type Row,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronUp, ChevronsUpDown, Rows3, Rows4, Search, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip } from "@/components/ui/tooltip";
import { buscaPorLinha, contemBusca } from "@/lib/busca";
import { cn } from "@/lib/utils";
import { chaveFiltros, restaurarFiltros, serializarFiltros } from "@/lib/tabela-filtros";
import { useRolagemLateral } from "@/components/common/useRolagemLateral";
import {
  CHAVE_LINHAS_POR_PAGINA,
  LINHAS_POR_PAGINA_PADRAO,
  TODAS_AS_LINHAS,
  linhasGuardadas,
  mostraRodapeDePaginas,
  opcoesDeLinhas,
} from "@/lib/tabela-linhas";
import { quantos, rotuloSemFiltro } from "@/lib/plural";

export type DataTableFilter = {
  columnId: string;
  label: string;
  options: { value: string; label: string }[];
};

type DataTableMeta = {
  align?: "left" | "center" | "right";
  className?: string;
};

type DataTableProps<TData> = {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  searchPlaceholder?: string;
  emptyText?: string;
  emptyTitle?: string;
  emptyAction?: React.ReactNode;
  filters?: DataTableFilter[];
  /**
   * Quantos filtros ficam à vista na barra; os demais vão para "Mais filtros"
   * (painel com contador, como no Histórico de orçamentos). Sem valor: todos à vista.
   */
  filtrosVisiveis?: number;
  getMobileTitle?: (row: TData) => React.ReactNode;
  getMobileDescription?: (row: TData) => React.ReactNode;
  getMobileMeta?: (row: TData) => React.ReactNode;
  /** ações exibidas no cartão do celular (a coluna de ações some abaixo de 768px) */
  getMobileActions?: (row: TData) => React.ReactNode;
  /** torna o título do cartão do celular um link */
  getMobileHref?: (row: TData) => string | null | undefined;
  pageSize?: number;
  /** colunas que existem para busca e filtros, mas não aparecem na tabela */
  colunasOcultas?: string[];
};

const DENSITY_STORAGE_KEY = "kontrol:datatable:density";

const fuzzyTextFilter: FilterFn<unknown> = (row, columnId, filterValue) =>
  contemBusca(row.getValue(columnId), filterValue);

const categoricalFilter: FilterFn<unknown> = (row, columnId, filterValue) => {
  if (filterValue == null || filterValue === "") return true;
  return String(row.getValue(columnId) ?? "") === String(filterValue);
};

export const numericSort = (a: { getValue: (id: string) => unknown }, b: { getValue: (id: string) => unknown }, id: string) => {
  const x = Number(a.getValue(id) ?? 0);
  const y = Number(b.getValue(id) ?? 0);
  return x === y ? 0 : x > y ? 1 : -1;
};


function uniqueFilterOptions(options: DataTableFilter["options"]) {
  const seen = new Set<string>();
  return options.filter((option) => {
    const value = String(option.value ?? "");
    if (value === "" || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

/** Lista vazia: uma linha. O título, quando a tela informa um, vem na frente do texto. */
function EstadoVazio({ titulo, texto, acao }: { titulo?: string; texto: string; acao?: React.ReactNode }) {
  return (
    <>
      <p>
        {titulo && <span className="font-medium text-foreground">{titulo}. </span>}
        {texto}
      </p>
      {acao && <div className="mt-2 flex justify-center">{acao}</div>}
    </>
  );
}

/** Colunas de ação da linha ficam fixas à direita em tabela larga. */
export function ehColunaDeAcoes(id: string) {
  return id === "acoes" || id === "_acoes";
}

export function DataTable<TData>({
  columns,
  data,
  searchPlaceholder = "Buscar...",
  emptyText = "Nenhum registro encontrado.",
  emptyTitle,
  emptyAction,
  filters = [],
  filtrosVisiveis,
  getMobileTitle,
  getMobileDescription,
  getMobileMeta,
  getMobileActions,
  getMobileHref,
  pageSize,
  colunasOcultas,
}: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [density, setDensity] = React.useState<"comfortable" | "compact">("comfortable");
  // a primeira coluna (o nome) fica fixa ao rolar para o lado; a sombra só aparece rolando (10.3).
  // A coluna de ações fica fixa à direita enquanto houver colunas escondidas.
  const rolagem = useRolagemLateral<HTMLDivElement>().props;

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === "compact" || saved === "comfortable") {
        setDensity(saved);
      }
    } catch {
      // Preferimos o estado inicial deterministico se a preferencia local falhar.
    }
  }, []);

  function atualizarDensity(next: "comfortable" | "compact") {
    setDensity(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // Preferencia visual opcional.
    }
  }

  const compact = density === "compact";
  const linhasIniciais = pageSize ?? LINHAS_POR_PAGINA_PADRAO;

  // cada palavra pode estar em uma coluna diferente: "ponteira kasvi" acha nome + marca
  const globalFilterFn = React.useMemo<FilterFn<TData>>(() => {
    const casa = buscaPorLinha<Row<TData>>((row) => row.getAllCells().map((cell) => cell.getValue()));
    return (row, _columnId, filterValue) => casa(row, filterValue);
  }, []);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    defaultColumn: {
      filterFn: fuzzyTextFilter as FilterFn<TData>,
    },
    state: { globalFilter, sorting, columnFilters },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    globalFilterFn,
    filterFns: { categorical: categoricalFilter },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: linhasIniciais },
      columnVisibility: Object.fromEntries((colunasOcultas ?? []).map((id) => [id, false])),
    },
  });

  // Linhas por página: a escolha da pessoa vale em todas as tabelas deste navegador.
  const setPageSize = table.setPageSize;
  React.useEffect(() => {
    if (pageSize != null) return;
    try {
      const guardadas = linhasGuardadas(window.localStorage.getItem(CHAVE_LINHAS_POR_PAGINA));
      if (guardadas) setPageSize(guardadas);
    } catch {
      // Preferência opcional.
    }
  }, [pageSize, setPageSize]);

  function mudarLinhasPorPagina(linhas: number) {
    table.setPageSize(linhas);
    try {
      // "Todos" vale só para esta visita: não vira o padrão das outras tabelas
      if (linhasGuardadas(String(linhas))) window.localStorage.setItem(CHAVE_LINHAS_POR_PAGINA, String(linhas));
    } catch {
      // Preferência opcional.
    }
  }

  // Busca e filtros sobrevivem ao recarregar a página (guardados na aba).
  const pathname = usePathname();
  const idsColunas = table.getAllLeafColumns().map((coluna) => coluna.id).join(",");
  const chave = chaveFiltros(pathname ?? "", idsColunas.split(","));
  const filtrosRestaurados = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (filtrosRestaurados.current === chave) return;
    try {
      const salvos = restaurarFiltros(window.sessionStorage.getItem(chave), idsColunas.split(","));
      if (salvos) {
        setGlobalFilter(salvos.busca);
        setColumnFilters(salvos.colunas);
      }
    } catch {
      // Sem sessionStorage (modo privado restrito): segue sem restaurar.
    }
    filtrosRestaurados.current = chave;
  }, [chave, idsColunas]);

  React.useEffect(() => {
    if (filtrosRestaurados.current !== chave) return;
    try {
      const texto = serializarFiltros({ busca: globalFilter, colunas: columnFilters });
      if (texto) window.sessionStorage.setItem(chave, texto);
      else window.sessionStorage.removeItem(chave);
    } catch {
      // Preferência opcional.
    }
  }, [chave, globalFilter, columnFilters]);

  const totalFiltrado = table.getFilteredRowModel().rows.length;
  const semLinhas = table.getRowModel().rows.length === 0;
  const temFiltro = globalFilter !== "" || columnFilters.length > 0;
  const { pageIndex } = table.getState().pagination;
  const pageCount = table.getPageCount();

  return (
    <div>
      {/* "Mais filtros" abre embaixo da barra, a partir da esquerda dela: assim o painel cabe na tela em qualquer largura */}
      <div className="relative flex flex-wrap items-center gap-2">
        {/* largo o bastante para o exemplo da busca caber inteiro (zoom de 90% a 125%);
            encolhe até 16rem quando os filtros não cabem na mesma linha */}
        <div className="relative w-full sm:w-auto sm:min-w-64 sm:max-w-96 sm:flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={globalFilter}
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder.replace(/[.…]+$/, "") || "Buscar"}
            className="pl-8"
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore=""
            data-form-type="other"
          />
        </div>

        {(() => {
          // Mesmo método do Histórico de orçamentos: os primeiros filtros à
          // vista, com largura fixa; o resto em "Mais filtros", com contador.
          const limite = filtrosVisiveis ?? filters.length;
          const seletor = (filter: DataTableFilter, noPainel: boolean) => {
            const column = table.getAllLeafColumns().find((col) => col.id === filter.columnId);
            if (!column) return null;
            const value = (column.getFilterValue() as string | undefined) ?? "";
            const options = uniqueFilterOptions(filter.options);
            const select = (
              <Select
                key={filter.columnId}
                id={noPainel ? `filtro-${filter.columnId}` : undefined}
                value={value}
                onChange={(event) => column.setFilterValue(event.target.value || undefined)}
                className={cn(
                  "h-9 text-xs",
                  noPainel ? "w-full" : ["w-[calc(50%-0.25rem)]", filtrosVisiveis != null ? "sm:w-48" : "sm:w-auto sm:min-w-36"],
                )}
                aria-label={`Filtrar por ${filter.label}`}
              >
                <option key={`${filter.columnId}:all`} value="">
                  {noPainel ? "Todos" : rotuloSemFiltro(filter.label)}
                </option>
                {options.map((option) => (
                  <option key={`${filter.columnId}:${String(option.value ?? "")}`} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            );
            if (!noPainel) return select;
            return (
              <div key={filter.columnId}>
                <label htmlFor={`filtro-${filter.columnId}`} className="mb-1 block text-xs font-medium text-muted-foreground">
                  {filter.label}
                </label>
                {select}
              </div>
            );
          };
          const extras = filters.slice(limite);
          const ativosExtras = extras.filter((f) => columnFilters.some((c) => c.id === f.columnId && c.value)).length;
          return (
            <>
              {filters.slice(0, limite).map((filter) => seletor(filter, false))}
              {extras.length > 0 && (
                <details>
                  <summary className="flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent [&::-webkit-details-marker]:hidden">
                    <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden />
                    Mais filtros
                    {ativosExtras > 0 && (
                      <span className="rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">
                        {ativosExtras}
                      </span>
                    )}
                  </summary>
                  <div className="absolute left-0 top-full z-20 mt-2 grid w-[min(34rem,calc(100vw-2rem))] grid-cols-1 gap-3 rounded-lg border border-border bg-card p-4 shadow-lg sm:grid-cols-2">
                    {extras.map((filter) => seletor(filter, true))}
                  </div>
                </details>
              )}
              {filtrosVisiveis != null && temFiltro && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 text-muted-foreground"
                  onClick={() => {
                    setGlobalFilter("");
                    setColumnFilters([]);
                  }}
                >
                  Limpar
                </Button>
              )}
            </>
          );
        })()}

        <Badge variant={temFiltro ? "secondary" : "muted"} className="ml-auto" role="status" aria-live="polite">
          {temFiltro ? `${totalFiltrado} de ${data.length}` : quantos(data.length, "registro")}
        </Badge>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => atualizarDensity(compact ? "comfortable" : "compact")}
          aria-label={compact ? "Usar densidade confortavel" : "Usar densidade compacta"}
          title={compact ? "Densidade confortavel" : "Densidade compacta"}
          className="h-8 gap-1.5 px-2 text-xs"
        >
          {compact ? <Rows4 className="h-3.5 w-3.5" /> : <Rows3 className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{compact ? "Confortavel" : "Compacta"}</span>
        </Button>
      </div>

      <div
        {...rolagem}
        className={cn(
          "mt-4 hidden overflow-x-auto border border-border bg-card shadow-sm md:block",
          semLinhas ? "rounded-t-lg border-b-0" : "rounded-lg",
        )}
      >
        <Table className={cn(compact && "text-xs")}>
          <TableHeader className="bg-muted/60">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header, indice) => {
                  const meta = header.column.columnDef.meta as DataTableMeta | undefined;
                  const align = meta?.align ?? "left";
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      scope="col"
                      aria-sort={
                        header.column.getCanSort()
                          ? sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                              ? "descending"
                              : "none"
                          : undefined
                      }
                      className={cn(
                        compact && "h-8 px-2.5",
                        // título curto não quebra ("A caminho"); o comprido quebra em duas linhas equilibradas
                        typeof header.column.columnDef.header === "string" &&
                          header.column.columnDef.header.length <= 10 &&
                          "whitespace-nowrap",
                        align === "right" && "text-right",
                        align === "center" && "text-center",
                        indice === 0 && "app-coluna-fixa",
                        ehColunaDeAcoes(header.column.id) && "app-coluna-acoes",
                        meta?.className,
                      )}
                    >
                      {header.column.getCanSort() ? (
                        <Tooltip content={`Ordenar por ${String(header.column.columnDef.header)}`}>
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              "toque-texto inline-flex items-center gap-1 hover:text-foreground",
                              align === "right" && "flex-row-reverse",
                            )}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === "asc" ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : sorted === "desc" ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
                            )}
                          </button>
                        </Tooltip>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell, indice) => {
                  const meta = cell.column.columnDef.meta as DataTableMeta | undefined;
                  return (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        compact && "px-2.5 py-1.5",
                        meta?.align === "right" && "text-right tabular-nums",
                        meta?.align === "center" && "text-center",
                        indice === 0 && "app-coluna-fixa",
                        ehColunaDeAcoes(cell.column.id) && "app-coluna-acoes",
                        meta?.className,
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {/* Fora da área rolável: em tabelas largas a mensagem centralizada ficava cortada. */}
      {semLinhas && (
        <div className="hidden rounded-b-lg border border-t-0 border-border bg-card px-4 py-4 text-center text-sm text-muted-foreground shadow-sm md:block">
          {/* estado vazio em uma linha, sem ícone grande nem cartão alto (revisão de 11/11, 10.4) */}
          <EstadoVazio titulo={emptyTitle} texto={emptyText} acao={emptyAction} />
        </div>
      )}

      <div className="mt-4 grid gap-3 md:hidden">
        {table.getRowModel().rows.map((row) => (
          <div
            key={row.id}
            className={cn("rounded-lg border border-border bg-card shadow-sm", compact ? "p-3 text-sm" : "p-4")}
          >
            <div className="flex items-start justify-between gap-3">
              {/* e-mail e nome comprido quebram dentro do cartão em vez de empurrar a tela para o lado */}
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <div className="font-medium">
                  {(() => {
                    const titulo = getMobileTitle?.(row.original) ?? row.id;
                    const href = getMobileHref?.(row.original);
                    return href ? (
                      <Link href={href} className="text-brand-700 hover:underline dark:text-brand-300">
                        {titulo}
                      </Link>
                    ) : (
                      titulo
                    );
                  })()}
                </div>
                {getMobileDescription && (
                  <div className="mt-1 text-sm text-muted-foreground">
                    {getMobileDescription(row.original)}
                  </div>
                )}
              </div>
              {getMobileMeta && <div className="shrink-0">{getMobileMeta(row.original)}</div>}
            </div>
            {getMobileActions && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {getMobileActions(row.original)}
              </div>
            )}
          </div>
        ))}
        {table.getRowModel().rows.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-4 text-center text-sm text-muted-foreground">
            <EstadoVazio titulo={emptyTitle} texto={emptyText} acao={emptyAction} />
          </div>
        )}
      </div>

      {mostraRodapeDePaginas(totalFiltrado) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>Linhas por página</span>
            <Select
              value={String(table.getState().pagination.pageSize)}
              onChange={(event) => mudarLinhasPorPagina(Number(event.target.value))}
              className="h-8 w-auto px-2 py-1.5 text-xs"
              aria-label="Linhas por página"
            >
              {opcoesDeLinhas(linhasIniciais).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value={TODAS_AS_LINHAS}>Todos</option>
            </Select>
          </div>
          <div className="flex items-center gap-3">
            <span>
              Página {pageIndex + 1} de {Math.max(1, pageCount)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
