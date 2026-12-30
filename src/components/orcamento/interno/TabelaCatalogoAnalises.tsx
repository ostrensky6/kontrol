import { SubmitButton } from "@/components/common/SubmitButton";
import { FormEstado } from "@/components/orcamento/FormEstado";
import { salvarItemOrcamento } from "@/lib/actions/orcamentos";
import { formatCurrency as brl } from "@/lib/formatters";
import { corridaDivididaNoItem } from "@/lib/orcamento/item-custeio";
import type { Json } from "@/lib/supabase/database.types";

type ItemCatalogo = {
  codigo_analise: string;
  n_amostras: number;
  custo_unitario: number;
  valor_snapshot?: Json | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberFrom(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const PARTES_CUSTO = [
  { chave: "reagentes", rotulo: "Reagentes" },
  { chave: "equipamento", rotulo: "Equip." },
  { chave: "pessoal", rotulo: "Pessoal" },
  { chave: "overhead", rotulo: "Overhead" },
] as const;

/** Catálogo de análises do orçamento: incluir, remover e mudar a quantidade de amostras. */
export function TabelaCatalogoAnalises({
  analises,
  itens,
  orcId,
  bloqueado = false,
}: {
  bloqueado?: boolean;
  analises: Array<{
    codigo: string;
    nome: string | null;
    breakdown: {
      lote?: number | null;
      reagentes?: number;
      equipamento?: number;
      pessoal?: number;
      overhead?: number;
      custoTotal?: number;
      preco?: number;
    } | null;
  }>;
  itens: ItemCatalogo[];
  orcId: number;
}) {
  const itensPorCodigo = new Map(itens.map((item) => [item.codigo_analise, item]));
  const inputClass =
    "w-24 rounded-md border border-input bg-card px-2 py-1.5 text-right text-sm font-medium text-brand-700 dark:text-brand-300";

  return (
    <div className="mt-3 rounded-lg border border-border md:overflow-x-auto">
      {/* tabela-fora-do-padrao: no celular cada análise vira um cartão (mesma tabela, só CSS), com código e nome em cima. */}
      <table className="w-full text-sm md:min-w-[980px] md:text-right">
        <thead className="hidden bg-muted/50 text-xs text-muted-foreground md:table-header-group min-[1400px]:whitespace-nowrap">
          <tr>
            <th className="px-2 py-2 text-left">Incluir</th>
            <th className="px-2 py-2 text-left">Código</th>
            <th className="px-2 py-2 text-left">Nome</th>
            <th className="px-2 py-2">Lote</th>
            <th className="px-2 py-2">Custo por amostra</th>
            <th className="px-2 py-2">Composição por amostra</th>
            <th className="px-2 py-2">Amostras</th>
            <th className="px-2 py-2">Subtotal</th>
          </tr>
        </thead>
        <tbody className="block divide-y divide-border/70 md:table-row-group">
          {analises.map((analise) => {
            const item = itensPorCodigo.get(analise.codigo);
            const selecionada = Boolean(item);
            // no celular, a análise que ainda não entrou mostra só nome, custo e o botão
            const soIncluida = selecionada ? "" : "max-md:hidden";
            const custoUnitario = Number(item?.custo_unitario ?? analise.breakdown?.custoTotal ?? 0);
            // incluída: composição da quantidade pedida; fora do orçamento: a do lote cheio
            const composicaoGravada = isRecord(item?.valor_snapshot) && isRecord(item.valor_snapshot.composicao) ? item.valor_snapshot.composicao : null;
            // só o que tem valor, pelo nome: a coluna de iniciais pedia legenda
            const composicao = PARTES_CUSTO.map(({ chave, rotulo }) => ({
              rotulo,
              valor: numberFrom(composicaoGravada?.[chave], Number(analise.breakdown?.[chave] ?? 0)),
            })).filter((parte) => parte.valor >= 0.005);
            const amostras = Number(item?.n_amostras ?? 1);
            const dividida = corridaDivididaNoItem(item?.valor_snapshot);
            const temLote = Number(analise.breakdown?.lote ?? 0) > 1;
            return (
              <tr
                key={analise.codigo}
                className={`grid grid-cols-2 gap-x-3 gap-y-2 p-3 md:table-row md:p-0 ${selecionada ? "bg-brand-50/40 dark:bg-brand-950/10" : ""}`}
              >
                <td data-label="Incluir" className="order-6 self-end md:order-none md:table-cell md:px-2 md:py-1.5 md:text-left">
                  {bloqueado ? (
                    <span className="text-xs text-muted-foreground">{selecionada ? "Incluída" : "—"}</span>
                  ) : (
                  <FormEstado action={salvarItemOrcamento} mensagemClassName="mt-1 max-w-48 text-xs">
                    <input type="hidden" name="orcamento_id" value={orcId} />
                    <input type="hidden" name="codigo_analise" value={analise.codigo} />
                    <input type="hidden" name="n_amostras" value={amostras} />
                    <input type="hidden" name="acao" value={selecionada ? "remover" : "incluir"} />
                    <SubmitButton
                      variant="outline"
                      size="sm"
                      pendingLabel={selecionada ? "Removendo…" : "Incluindo…"}
                      className={`h-auto px-2.5 py-1 text-xs max-md:min-h-11 max-md:w-full ${
                        selecionada
                          ? "border-danger-strong/30 text-danger-strong hover:bg-danger-soft"
                          : "border-brand-200 text-brand-700 hover:bg-brand-50 dark:border-brand-900 dark:text-brand-300"
                      }`}
                    >
                      {selecionada ? "Remover" : "Incluir"}
                    </SubmitButton>
                  </FormEstado>
                  )}
                </td>
                <td className="order-1 col-span-2 font-semibold md:order-none md:table-cell md:px-2 md:py-1.5 md:text-left">{analise.codigo}</td>
                <td className="order-2 col-span-2 -mt-2 text-foreground md:order-none md:mt-0 md:table-cell md:max-w-xs md:px-2 md:py-1.5 md:text-left">{analise.nome ?? "—"}</td>
                <td data-label="Lote" className={`${soIncluida} order-7 tabular-nums md:order-none md:table-cell md:px-2 md:py-1.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-medium max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]`}>{analise.breakdown?.lote ?? "—"}</td>
                <td data-label="Custo por amostra" className="order-3 tabular-nums md:order-none md:table-cell md:px-2 md:py-1.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-medium max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]">
                  {brl(custoUnitario)}
                  {!selecionada && <span className="block text-xs text-muted-foreground">lote cheio</span>}
                </td>
                <td data-label="Composição por amostra" className={`${soIncluida} order-9 col-span-2 text-xs text-muted-foreground md:order-none md:table-cell md:px-2 md:py-1.5 min-[1400px]:whitespace-nowrap max-md:before:block max-md:before:text-[11px] max-md:before:font-medium max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]`}>
                  {composicao.length > 0 ? composicao.map((parte) => `${parte.rotulo} ${brl(parte.valor)}`).join(" · ") : "—"}
                </td>
                <td data-label="Amostras" className={`${soIncluida} order-5 md:order-none md:table-cell md:px-2 md:py-1.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-medium max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]`}>
                  {selecionada && bloqueado ? (
                    <span className="tabular-nums">
                      {amostras}
                      {dividida && <span className="block text-xs text-muted-foreground">corrida dividida</span>}
                    </span>
                  ) : selecionada ? (
                    <FormEstado action={salvarItemOrcamento} className="flex flex-wrap gap-2 md:justify-end" mensagemClassName="w-full text-xs md:text-right">
                      <input type="hidden" name="orcamento_id" value={orcId} />
                      <input type="hidden" name="codigo_analise" value={analise.codigo} />
                      <input type="hidden" name="acao" value="quantidade" />
                      <input
                        aria-label={`Amostras de ${analise.codigo}`}
                        name="n_amostras"
                        type="number"
                        min="1"
                        step="1"
                        defaultValue={amostras}
                        className={inputClass}
                      />
                      <SubmitButton variant="outline" size="sm" pendingLabel="Salvando…" className="h-auto px-2 py-1 text-xs max-md:min-h-11">
                        Salvar
                      </SubmitButton>
                      {temLote && (
                        <label className="flex w-full items-center gap-1.5 text-xs text-muted-foreground max-md:min-h-11 md:justify-end">
                          {/* a key acompanha o valor gravado: sem ela a caixa voltaria ao estado antigo depois de salvar */}
                          <input
                            key={String(dividida)}
                            type="checkbox"
                            name="dividir_corrida"
                            defaultChecked={dividida}
                            aria-label={`Dividir a corrida de ${analise.codigo} com outros trabalhos`}
                            className="size-4 accent-brand-600"
                          />
                          Dividir a corrida
                        </label>
                      )}
                    </FormEstado>
                  ) : (
                    <span className="text-muted-foreground/80">—</span>
                  )}
                </td>
                <td data-label="Subtotal" className={`${soIncluida} order-4 font-semibold tabular-nums md:order-none md:table-cell md:px-2 md:py-1.5 max-md:before:block max-md:before:text-[11px] max-md:before:font-medium max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)]`}>
                  {selecionada ? brl(custoUnitario * amostras) : <span className="font-normal text-muted-foreground">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
