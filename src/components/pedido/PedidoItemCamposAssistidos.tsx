"use client";

import { useMemo, useState } from "react";

import {
  atendeFiltroCategoriaCurta,
  categoriaCurtaDaLista,
  opcoesFiltroCategoriaCurta,
} from "@/lib/cadastros/categorias-curtas";
import type { EstoqueParaPedido } from "@/lib/estoque/estoque-para-pedido";
import { nomeEmbalagem } from "@/lib/estoque/tipo-embalagem";
import { formatNumber } from "@/lib/formatters";
import { acharPorCodigoFabricante, marcaComCodigo, rotuloCodigoFabricante } from "@/lib/pedido/codigo-fabricante";
import { ehItemNovo } from "@/lib/pedido/item-novo";

export type PedidoItemCatalogo = {
  id: number;
  especificacao: string | null;
  /** Categoria curta do insumo (campo "Natureza/Rubrica"): é por ela que o pedido filtra. */
  nomeItem?: string | null;
  tipoInsumo?: string | null;
  unidade: string | null;
  /** Marca do cadastro do insumo. */
  fabricante?: string | null;
  /** Número de catálogo / part number: identifica o produto sem ambiguidade. */
  codigoFabricante?: string | null;
  custoUnitario?: number | null;
  /** Insumo contado em embalagens fechadas (0123): item em embalagens, preço por embalagem. */
  emFrascos?: boolean;
  conteudoEmbalagem?: number | null;
  /** Tipo de embalagem do cadastro (0192): pacote, caixa, frasco... Sem ele, "embalagem". */
  tipoEmbalagem?: string | null;
  custoEmbalagem?: number | null;
  unidades?: string[];
  modelos?: string[];
  volumes?: string[];
  fornecedores?: string[];
  /** Nomes equivalentes (0168), para achar o item pelo nome usado no laboratório. */
  sinonimos?: string[];
  /** Estoque na hora de pedir (disponível, reservado, a caminho, locais). */
  estoque?: EstoqueParaPedido | null;
};

export type PedidoItemDefaults = {
  tipo?: string | null;
  insumoId?: number | null;
  especificacao?: string | null;
  modelo?: string | null;
  volume?: string | null;
  quantidade?: number | string | null;
  unidade?: string | null;
  orcamentoPrevio?: number | string | null;
  fornecedorSugerido?: string | null;
  observacao?: string | null;
  caracteristicas?: string | null;
  exigenciaTecnica?: string | null;
  exclusividade?: string | null;
  outrosFornecedores?: string | null;
};

const inputCls = "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm";
const unidadesVendaveisPadrao = [
  "un",
  "unidade",
  "frasco",
  "kit",
  "caixa",
  "pacote",
  "embalagem",
  "tubo",
  "placa",
  "cartucho",
  "L",
  "mL",
  "uL",
  "g",
  "kg",
  "mg",
  "ug",
  "ng",
  "reacoes",
  "testes",
  "metro",
  "cm",
  "par",
];

function uniq(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))];
}

type LayoutItem = "page" | "dialog" | "painel";
type CampoComLargura = "tipo" | "categoria" | "especificacao" | "quantidade" | "unidade" | "modelo" | "volume" | "insumo" | "fornecedor" | "orcamento" | "observacao";

/**
 * Largura de cada campo na grade de 12 colunas. "page" aperta os campos na tela
 * larga (xl); "painel" é a mesma grade sem esse aperto, porque a janela do
 * "Novo pedido" é mais estreita que a tela; "dialog" é a grade de 2 colunas.
 */
const SPANS: Record<LayoutItem, Record<CampoComLargura, string>> = {
  page: {
    tipo: "md:col-span-2 xl:col-span-1",
    categoria: "md:col-span-3 xl:col-span-2",
    especificacao: "md:col-span-6 xl:col-span-4",
    quantidade: "md:col-span-2",
    unidade: "md:col-span-2 xl:col-span-1",
    modelo: "md:col-span-3 xl:col-span-2",
    volume: "md:col-span-3 xl:col-span-2",
    insumo: "md:col-span-4 xl:col-span-3",
    fornecedor: "md:col-span-4 xl:col-span-3",
    orcamento: "md:col-span-2",
    observacao: "md:col-span-8 xl:col-span-5",
  },
  painel: {
    tipo: "md:col-span-2",
    categoria: "md:col-span-3",
    insumo: "md:col-span-7",
    especificacao: "md:col-span-6",
    quantidade: "md:col-span-3",
    unidade: "md:col-span-3",
    modelo: "md:col-span-3",
    volume: "md:col-span-3",
    fornecedor: "md:col-span-4",
    orcamento: "md:col-span-2",
    observacao: "md:col-span-12",
  },
  dialog: {
    tipo: "",
    categoria: "",
    especificacao: "sm:col-span-2",
    quantidade: "",
    unidade: "",
    modelo: "",
    volume: "",
    insumo: "",
    fornecedor: "",
    orcamento: "",
    observacao: "sm:col-span-2",
  },
};

export function PedidoItemCamposAssistidos({
  catalogo,
  fornecedores = [],
  unidadesPadrao = unidadesVendaveisPadrao,
  defaults = {},
  layout = "page",
  idPrefix = layout,
  obrigatorios = true,
}: {
  catalogo: PedidoItemCatalogo[];
  fornecedores?: string[];
  unidadesPadrao?: string[];
  defaults?: PedidoItemDefaults;
  /** "page": faixa larga do pedido; "dialog": janela estreita; "painel": dentro do "Novo pedido" */
  layout?: LayoutItem;
  idPrefix?: string;
  /**
   * Especificação e quantidade obrigatórias para o navegador. No "Novo pedido"
   * os campos ficam dentro do formulário do pedido e a lista de itens é
   * conferida à parte: ali vai `false`, para o envio não travar em campo vazio.
   */
  obrigatorios?: boolean;
}) {
  const [insumoId, setInsumoId] = useState(defaults.insumoId ? String(defaults.insumoId) : "");
  const [insumoBusca, setInsumoBusca] = useState(() => {
    const inicial = catalogo.find((item) => item.id === defaults.insumoId);
    return inicial ? rotuloInsumo(inicial) : "";
  });
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [tipo, setTipo] = useState(defaults.tipo ?? "material");
  const [especificacao, setEspecificacao] = useState(defaults.especificacao ?? "");
  const [unidade, setUnidade] = useState(defaults.unidade ?? "");
  const [modelo, setModelo] = useState(defaults.modelo ?? "");
  const [volume, setVolume] = useState(defaults.volume ?? "");
  const [fornecedor, setFornecedor] = useState(defaults.fornecedorSugerido ?? "");
  const [orcamento, setOrcamento] = useState(defaults.orcamentoPrevio ?? "");

  const selecionado = useMemo(
    () => catalogo.find((item) => String(item.id) === insumoId) ?? null,
    [catalogo, insumoId],
  );
  // Só a categoria curta filtra (relatório de 14/12/2026): antes o filtro
  // misturava tipo técnico, categoria curta e categoria de compra, e o insumo
  // só aparecia para quem acertasse a grafia de quem cadastrou.
  const categorias = useMemo(() => opcoesFiltroCategoriaCurta(catalogo.map((item) => item.nomeItem)), [catalogo]);
  const catalogoFiltrado = useMemo(
    () => catalogo.filter((item) => atendeFiltroCategoriaCurta(item.nomeItem, categoriaFiltro)),
    [catalogo, categoriaFiltro],
  );
  const unidadeOptions = uniq([selecionado?.unidade, ...(selecionado?.unidades ?? []), unidade, ...unidadesPadrao]);
  const modeloOptions = uniq([...(selecionado?.modelos ?? []), modelo]);
  const volumeOptions = uniq([...(selecionado?.volumes ?? []), volume]);
  const fornecedorOptions = uniq([...(selecionado?.fornecedores ?? []), fornecedor, ...fornecedores]);

  const ids = {
    tipo: `pedido-item-tipo-${idPrefix}`,
    categoria: `pedido-item-categoria-${idPrefix}`,
    insumoBusca: `pedido-item-insumo-busca-${idPrefix}`,
    insumoSelecao: `pedido-item-insumo-selecao-${idPrefix}`,
    insumoAjuda: `pedido-item-insumo-ajuda-${idPrefix}`,
    itemNovo: `pedido-item-novo-${idPrefix}`,
    especificacao: `pedido-item-especificacao-${idPrefix}`,
    quantidade: `pedido-item-quantidade-${idPrefix}`,
    unidade: `pedido-item-unidade-${idPrefix}`,
    modelo: `pedido-item-modelo-${idPrefix}`,
    volume: `pedido-item-volume-${idPrefix}`,
    fornecedor: `pedido-item-fornecedor-${idPrefix}`,
    orcamento: `pedido-item-orcamento-${idPrefix}`,
    observacao: `pedido-item-observacao-${idPrefix}`,
    insumos: `pedido-item-insumos-${idPrefix}`,
    unidades: `pedido-item-unidades-${idPrefix}`,
    modelos: `pedido-item-modelos-${idPrefix}`,
    volumes: `pedido-item-volumes-${idPrefix}`,
    fornecedores: `pedido-item-fornecedores-${idPrefix}`,
  };

  const span = SPANS[layout];
  // item novo: material ou equipamento descrito à mão, sem insumo do cadastro
  const itemNovo = ehItemNovo({ tipo, insumo_id: insumoId }) && especificacao.trim() !== "";

  function preencherInsumo(insumo: PedidoItemCatalogo) {
    setInsumoId(String(insumo.id));
    setInsumoBusca(rotuloInsumo(insumo));
    setEspecificacao(insumo.especificacao ?? insumo.nomeItem ?? "");
    // Com código do fabricante, o item leva marca e código: quem cota e quem
    // recebe confere o produto exato, não só o nome.
    setModelo(insumo.codigoFabricante ? marcaComCodigo(insumo.fabricante, insumo.codigoFabricante) : insumo.modelos?.[0] ?? "");
    setFornecedor(insumo.fornecedores?.[0] ?? "");
    if (insumo.emFrascos) {
      // O banco grava o item em embalagens fechadas; quantidade e preço seguem a embalagem,
      // com o nome que o cadastro do insumo dá a ela (pacote, caixa, frasco...).
      setUnidade(nomeEmbalagem(insumo.tipoEmbalagem, 1));
      setVolume(`${insumo.conteudoEmbalagem} ${insumo.unidade}`);
      setOrcamento(insumo.custoEmbalagem ?? "");
      return;
    }
    setUnidade(insumo.unidade ?? insumo.unidades?.[0] ?? "");
    setVolume(insumo.volumes?.[0] ?? "");
    setOrcamento(insumo.custoUnitario ?? "");
  }

  function selecionarInsumo(value: string) {
    setInsumoId(value);
    const insumo = catalogo.find((item) => String(item.id) === value);
    if (insumo) preencherInsumo(insumo);
  }

  function buscarInsumo(value: string) {
    setInsumoBusca(value);
    const normalizado = value.trim().toLowerCase();
    const insumo =
      catalogo.find((item) => rotuloInsumo(item).toLowerCase() === normalizado) ??
      acharPorCodigoFabricante(catalogo, value) ??
      catalogo.find((item) => (item.especificacao ?? item.nomeItem ?? "").trim().toLowerCase() === normalizado);
    if (insumo) {
      preencherInsumo(insumo);
      if (rotuloInsumo(insumo).toLowerCase() !== normalizado) setInsumoBusca(value);
      return;
    }
    setInsumoId("");
    if (!especificacao && value.trim()) setEspecificacao(value.trim());
  }

  return (
    <>
      <div className={span.tipo}>
        <label htmlFor={ids.tipo} className="block text-xs text-muted-foreground/80">Tipo</label>
        <select id={ids.tipo} name="tipo" value={tipo} onChange={(event) => setTipo(event.target.value)} className={`${inputCls} mt-1 w-full`}>
          <option value="material">Material</option>
          <option value="servico">Serviço</option>
          <option value="equipamento">Equipamento</option>
        </select>
      </div>
      <input type="hidden" name="insumo_id" value={insumoId} />
      <div className={span.categoria}>
        <label htmlFor={ids.categoria} className="block text-xs text-muted-foreground/80">Categoria</label>
        <select id={ids.categoria} value={categoriaFiltro} onChange={(event) => setCategoriaFiltro(event.target.value)} className={inputCls}>
          <option value="">Todas as categorias</option>
          {categorias.map((categoria) => (
            <option key={categoria.value} value={categoria.value}>
              {categoria.label}
            </option>
          ))}
        </select>
      </div>
      <div className={span.insumo}>
        <label htmlFor={ids.insumoBusca} className="block text-xs text-muted-foreground/80">Insumo existente</label>
        <input
          id={ids.insumoBusca}
          list={ids.insumos}
          value={insumoBusca}
          onChange={(event) => buscarInsumo(event.target.value)}
          placeholder="Código do fabricante, produto ou categoria"
          aria-describedby={!selecionado && tipo !== "servico" ? ids.insumoAjuda : undefined}
          className={inputCls}
        />
        <datalist id={ids.insumos}>
          {catalogoFiltrado.map((insumo) => (
            <option key={insumo.id} value={rotuloInsumo(insumo)} />
          ))}
        </datalist>
        {catalogo.length > 0 && (
          <select
            id={ids.insumoSelecao}
            aria-label="Selecionar insumo na lista filtrada"
            value={insumoId}
            onChange={(event) => selecionarInsumo(event.target.value)}
            className="mt-1 w-full rounded-md border border-input bg-card px-2 py-1.5 text-xs text-muted-foreground"
          >
            <option value="">Selecionar na lista filtrada</option>
            {catalogoFiltrado.map((insumo) => (
              <option key={insumo.id} value={insumo.id}>
                {[insumo.especificacao ?? insumo.nomeItem ?? `Insumo #${insumo.id}`, rotuloCodigoFabricante(insumo.codigoFabricante)]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </select>
        )}
        {selecionado ? <CodigoDoInsumo insumo={selecionado} /> : null}
        {selecionado ? <EstoqueDoInsumo estoque={selecionado.estoque} /> : null}
        {!selecionado && tipo !== "servico" ? (
          <p id={ids.insumoAjuda} className="mt-1 text-xs text-muted-foreground">
            Não está na lista? Escreva o item em “Especificação”: ele entra como item novo.
          </p>
        ) : null}
      </div>
      <div className={span.especificacao}>
        <label htmlFor={ids.especificacao} className="block text-xs text-muted-foreground/80">Especificação</label>
        <input
          id={ids.especificacao}
          name="especificacao"
          required={obrigatorios}
          value={especificacao}
          onChange={(event) => setEspecificacao(event.target.value)}
          aria-describedby={itemNovo ? ids.itemNovo : undefined}
          className={inputCls}
        />
        {itemNovo ? (
          <p id={ids.itemNovo} data-testid="item-novo-aviso" className="mt-1 text-xs text-info-strong">
            Item novo: quem conduz a compra cadastra o insumo antes da aprovação financeira.
          </p>
        ) : null}
      </div>
      <div className={span.quantidade}>
        <label htmlFor={ids.quantidade} className="block text-xs text-muted-foreground/80">Qtd</label>
        <input
          id={ids.quantidade}
          name="quantidade"
          type="number"
          min="0.0001"
          step="any"
          required={obrigatorios}
          defaultValue={defaults.quantidade ?? 1}
          className={inputCls}
        />
      </div>
      <div className={span.unidade}>
        <label htmlFor={ids.unidade} className="block text-xs text-muted-foreground/80">Unidade</label>
        <input
          id={ids.unidade}
          name="unidade"
          list={ids.unidades}
          value={unidade}
          onChange={(event) => setUnidade(event.target.value)}
          className={inputCls}
        />
        <datalist id={ids.unidades}>{unidadeOptions.map((value) => <option key={value} value={value} />)}</datalist>
      </div>
      <div className={span.modelo}>
        <label htmlFor={ids.modelo} className="block text-xs text-muted-foreground/80">Marca/modelo</label>
        <input
          id={ids.modelo}
          name="modelo"
          list={ids.modelos}
          value={modelo}
          onChange={(event) => setModelo(event.target.value)}
          className={inputCls}
        />
        <datalist id={ids.modelos}>{modeloOptions.map((value) => <option key={value} value={value} />)}</datalist>
      </div>
      <div className={span.volume}>
        <label htmlFor={ids.volume} className="block text-xs text-muted-foreground/80">Volume</label>
        <input
          id={ids.volume}
          name="volume"
          list={ids.volumes}
          value={volume}
          onChange={(event) => setVolume(event.target.value)}
          className={inputCls}
        />
        <datalist id={ids.volumes}>{volumeOptions.map((value) => <option key={value} value={value} />)}</datalist>
      </div>
      <div className={span.fornecedor}>
        <label htmlFor={ids.fornecedor} className="block text-xs text-muted-foreground/80">Fornecedor sugerido</label>
        <input
          id={ids.fornecedor}
          name="fornecedor_sugerido"
          list={ids.fornecedores}
          value={fornecedor}
          onChange={(event) => setFornecedor(event.target.value)}
          className={inputCls}
        />
        <datalist id={ids.fornecedores}>{fornecedorOptions.map((value) => <option key={value} value={value} />)}</datalist>
      </div>
      <div className={span.orcamento}>
        <label htmlFor={ids.orcamento} className="block text-xs text-muted-foreground/80">Preço estimado (un.)</label>
        <input
          id={ids.orcamento}
          name="orcamento_previo"
          type="number"
          min="0"
          step="0.01"
          value={orcamento}
          onChange={(event) => setOrcamento(event.target.value)}
          className={inputCls}
        />
      </div>
      <div className={span.observacao}>
        <label htmlFor={ids.observacao} className="block text-xs text-muted-foreground/80">Observação</label>
        <input id={ids.observacao} name="observacao" defaultValue={defaults.observacao ?? ""} className={inputCls} />
      </div>
      <details
        className={`${layout === "dialog" ? "sm:col-span-2" : "md:col-span-12"} rounded-md border border-border px-3 py-2`}
        open={Boolean(defaults.caracteristicas || defaults.exigenciaTecnica || defaults.exclusividade || defaults.outrosFornecedores)}
      >
        <summary className="cursor-pointer text-sm font-medium">Exigências do item e outros fornecedores (opcional)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={`${idPrefix}-caracteristicas`} className="block text-xs text-muted-foreground/80">Características indispensáveis</label>
            <textarea
              id={`${idPrefix}-caracteristicas`}
              name="caracteristicas"
              rows={2}
              maxLength={2000}
              defaultValue={defaults.caracteristicas ?? ""}
              placeholder="Ex.: livre de DNA e RNA, estéril, rack com 96"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-exigencia`} className="block text-xs text-muted-foreground/80">Marca ou especificação exigida por protocolo</label>
            <textarea
              id={`${idPrefix}-exigencia`}
              name="exigencia_tecnica"
              rows={2}
              maxLength={2000}
              defaultValue={defaults.exigenciaTecnica ?? ""}
              aria-describedby={`${idPrefix}-exigencia-ajuda`}
              placeholder="Qual protocolo exige e por quê"
              className={inputCls}
            />
            <p id={`${idPrefix}-exigencia-ajuda`} className="mt-1 text-xs text-muted-foreground">Exigência técnica não prova exclusividade.</p>
          </div>
          <div>
            <label htmlFor={`${idPrefix}-exclusividade`} className="block text-xs text-muted-foreground/80">Fornecedor ou produto exclusivo</label>
            <textarea
              id={`${idPrefix}-exclusividade`}
              name="exclusividade"
              rows={2}
              maxLength={2000}
              defaultValue={defaults.exclusividade ?? ""}
              aria-describedby={`${idPrefix}-exclusividade-ajuda`}
              placeholder="Só se houver exclusividade de fato"
              className={inputCls}
            />
            <p id={`${idPrefix}-exclusividade-ajuda`} className="mt-1 text-xs text-muted-foreground">Anexe a comprovação (carta ou declaração) no pedido.</p>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${idPrefix}-outros-fornecedores`} className="block text-xs text-muted-foreground/80">Outros fornecedores</label>
            <input
              id={`${idPrefix}-outros-fornecedores`}
              name="outros_fornecedores"
              maxLength={1000}
              defaultValue={defaults.outrosFornecedores ?? ""}
              placeholder="Se souber, separe por ponto e vírgula"
              className={inputCls}
            />
          </div>
        </div>
      </details>
    </>
  );
}

function rotuloInsumo(insumo: PedidoItemCatalogo) {
  // Sinônimos entram no rótulo para a busca da lista achar "tip" em
  // "ponteira" (a lista do navegador procura dentro do texto).
  // O código do fabricante vem logo depois do nome: digitar o código acha o
  // produto exato, sem confundir tamanho, cor ou embalagem.
  const base = uniq([
    insumo.especificacao ?? insumo.nomeItem ?? `Insumo #${insumo.id}`,
    rotuloCodigoFabricante(insumo.codigoFabricante),
    insumo.tipoInsumo,
    categoriaCurtaDaLista(insumo.nomeItem) ?? insumo.nomeItem,
  ]).join(" | ");
  return insumo.sinonimos?.length ? `${base} | também: ${insumo.sinonimos.join(", ")}` : base;
}

/** Código do fabricante do insumo escolhido, para conferir que é o produto certo. */
function CodigoDoInsumo({ insumo }: { insumo: PedidoItemCatalogo }) {
  const codigo = insumo.codigoFabricante?.trim();
  if (codigo) {
    return (
      <p data-testid="codigo-fabricante-escolhido" className="mt-2 text-xs">
        <b>Código do fabricante:</b> <span className="font-mono">{codigo}</span>
        {insumo.fabricante ? ` (${insumo.fabricante})` : ""}
      </p>
    );
  }
  return (
    <p data-testid="codigo-fabricante-escolhido" className="mt-2 text-xs text-warning-strong">
      Sem código do fabricante no cadastro: confira tamanho, cor e marca antes de pedir.
    </p>
  );
}

/**
 * Antes de pedir: quanto há, quanto está reservado para planos, quanto já está
 * a caminho e onde fica guardado. Evita pedido duplicado.
 */
export function EstoqueDoInsumo({ estoque }: { estoque?: EstoqueParaPedido | null }) {
  if (estoque === undefined) return null;
  const unidade = estoque?.unidade ? ` ${estoque.unidade}` : "";
  const qtd = (valor: number) => `${formatNumber(valor)}${unidade}`;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="estoque-do-insumo"
      className="mt-2 rounded-md border border-border bg-muted/40 px-2 py-1.5 text-xs"
    >
      {!estoque || estoque.disponivel == null ? (
        <p>Sem saldo registrado no estoque para este insumo.</p>
      ) : (
        <p>
          <b>Disponível:</b> {qtd(estoque.disponivel)}
          {estoque.reservado > 0 ? <> · <b>Reservado:</b> {qtd(estoque.reservado)}</> : null}
        </p>
      )}
      {estoque && estoque.aCaminho > 0 ? (
        <p className={estoque.aCaminhoAtrasado > 0 ? "font-medium text-danger-strong" : "text-info-strong"}>
          <b>Comprado, a caminho:</b> {qtd(estoque.aCaminho)}
          {estoque.aCaminhoAtrasado > 0 ? ` (${qtd(estoque.aCaminhoAtrasado)} atrasado)` : ""}. Confira antes de pedir de novo.
        </p>
      ) : null}
      {estoque && estoque.aguardandoAprovacao > 0 ? (
        <p className="text-warning-strong" data-testid="pedido-aguardando-aprovacao">
          <b>Já pedido, aguardando aprovação:</b> {qtd(estoque.aguardandoAprovacao)}. Ainda não é compra: não conte com a entrega.
        </p>
      ) : null}
      {estoque && estoque.locais.length > 0 ? (
        <p className="text-muted-foreground"><b>Onde está:</b> {estoque.locais.join(", ")}</p>
      ) : null}
    </div>
  );
}
