"use server";

import type ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCadastrosParaImportacao, type CadastroConfig } from "@/lib/cadastros/config";
import { carregarPlanilha } from "@/lib/cadastros/leitura-planilha";
import { mensagemNomeRepetido } from "@/lib/cadastros/nome-repetido";
import { registrarErro } from "@/lib/monitoramento/erros";
import { mensagemDoBanco, type EstadoAcao } from "@/lib/erros";
import { avisoDeLeitura } from "@/lib/supabase/conferir-leitura";
import { semLinhasAfetadas } from "@/lib/supabase/escrita";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { criariaCicloLocal } from "@/lib/cadastros/locais";
import {
  QUANTIDADE_INSUMO_KEY,
  QUANTIDADE_INSUMO_LABEL,
  aplicarPadroesCadastro,
  completarInsumoNovo,
  diferencas,
  erroLinha,
  hashConteudo,
  MENSAGEM_ARQUIVO,
  lerAbaCadastro,
  localizarAbasCadastro,
  mensagemSemAbaReconhecida,
  normalizarChave,
  operacaoIdDeterministico,
  payloadRpcInsumo,
  registroAtualizado,
  registroNovo,
  rotuloCampo,
  tipoArquivoPlanilha,
  valoresEquivalentes,
} from "@/lib/cadastros/importacao";
import { projetarQuantidadeInsumos, type LoteInsumo } from "@/lib/cadastros/insumos";
import { opcoesParaCampos } from "@/lib/cadastros/xlsx";
import { lerLinhasCadastro, prepararSalarioTecnico } from "@/lib/cadastros/salario";
import { podeVerSalario } from "@/lib/auth/permissao-efetiva";
import { dadosCriacaoInsumo } from "@/lib/cadastros/insumo-rpc";
import { createClientUntyped } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/auth/roles";
import { CODIGO_BARRAS_MAX, codigoBarrasValido, separarCodigosBarras } from "@/lib/scanner/codigo-barras";
import { conflitosCodigos, mensagemConflitos, sincronizarCodigosInsumo } from "@/lib/scanner/vinculos-codigo";
import { CATEGORIAS_CURTAS, ehCategoriaCurta } from "@/lib/cadastros/categorias-curtas";
import { TIPOS_EMBALAGEM } from "@/lib/estoque/tipo-embalagem";
import {
  linhasPatrimonioDoFormulario,
  planoPatrimonios,
  validarPatrimonios,
  type UnidadePatrimonio,
} from "@/lib/equipamentos/patrimonios";
import { conflitoPatrimonio, gravarPatrimonios, lerUnidadesPatrimonio } from "@/lib/equipamentos/patrimonios-banco";
import { quantos } from "@/lib/plural";

/** Retorno padrão (EstadoAcao, src/lib/erros.ts) + id do registro criado. */
export type FormState = EstadoAcao & {
  createdId?: number;
  blockers?: ExclusaoBlocker[];
};

export type ExclusaoBlocker = {
  tipo: string;
  rotulo: string;
  contagem: number;
  identificador?: string;
  href?: string;
};

export type ImportCadastroResumo = {
  aba: string;
  inseridos: number;
  atualizados: number;
  /** linhas que batem com um registro existente sem nenhuma diferença */
  inalterados: number;
  /** linhas não importadas por erro */
  ignorados: number;
  erros: string[];
  avisos: string[];
};

export type ImportCadastrosState = {
  ok: boolean;
  message?: string;
  resumo?: ImportCadastroResumo[];
};

// ---- helpers de coerção ----
const reqNum = (opts: { min?: number; max?: number } = {}) =>
  z.preprocess(
    (v) => (v === "" || v == null ? undefined : Number(v)),
    z
      .number({ error: "Obrigatório" })
      .refine((n) => !Number.isNaN(n), "Número inválido")
      .refine((n) => opts.min == null || n >= opts.min, `Mínimo ${opts.min}`)
      .refine((n) => opts.max == null || n <= opts.max, `Máximo ${opts.max}`),
  );
const optNum = (opts: { min?: number; max?: number } = {}) =>
  z.preprocess(
    (v) => (v === "" || v == null ? null : Number(v)),
    z
      .number()
      .refine((n) => opts.min == null || n >= opts.min, `Mínimo ${opts.min}`)
      .refine((n) => opts.max == null || n <= opts.max, `Máximo ${opts.max}`)
      .nullable(),
  );
const reqStr = z.string().trim().min(1, "Obrigatório");
const quantidadeInsumoSchema = z.preprocess(
  (v) => (v === "" || v == null ? 0 : Number(v)),
  z
    .number({ error: "Número inválido" })
    .refine((n) => !Number.isNaN(n), "Número inválido")
    .refine((n) => Number.isInteger(n), "Use um número inteiro de embalagens")
    .refine((n) => n >= 0, "Mínimo 0"),
);
const optStr = z.preprocess(
  (v) => (v === "" || v == null ? null : String(v).trim()),
  z.string().nullable(),
);
const optDate = optStr;
/** texto opcional com o mesmo limite do banco (0187: textos da planilha de compras) */
const optTexto = (max: number) =>
  z.preprocess(
    (v) => (v === "" || v == null ? null : String(v).trim()),
    z.string().max(max, `Até ${max.toLocaleString("pt-BR")} caracteres`).nullable(),
  );

/** caixinha em que "não veio" é diferente de "desmarcada" (coluna ausente na planilha não muda nada) */
const marcacaoOpcional = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : ["on", "true", "sim", "1"].includes(String(v).trim().toLowerCase()) || v === true),
  z.boolean().optional(),
);

function dateFromInput(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateToInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(dateText: unknown, days: unknown): string | null {
  const base = dateFromInput(dateText);
  const n = Number(days);
  if (!base || !Number.isFinite(n) || n <= 0) return null;
  const result = new Date(base);
  result.setUTCDate(result.getUTCDate() + Math.round(n));
  return dateToInput(result);
}

function addYears(dateText: unknown, years: unknown): string | null {
  const n = Number(years);
  if (!Number.isFinite(n) || n <= 0) return null;
  return addDays(dateText, n * 365.2425);
}

const boolForm = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** Quantidade na embalagem: obrigatória e maior que 0 (a contagem em frascos depende dela). */
const quantidadeEmbalagemSchema = z.preprocess(
  (v) => (v === "" || v == null ? undefined : Number(v)),
  z
    .number({ error: "Obrigatório" })
    .refine((n) => Number.isFinite(n) && n > 0, "Informe quanto vem em 1 embalagem (maior que 0)"),
);

const tecnicosSchema = z.object({
  nome: reqStr,
  processo: optStr,
  valor_mes: reqNum({ min: 0 }),
  horas_mes_base: reqNum({ min: 1 }),
  percentual_dedicado: reqNum({ min: 0, max: 100 }),
  ativo: boolForm,
});
/** Sem permissão (ou valor "XXX"): o salário não é validado nem gravado. */
const tecnicosSemSalarioSchema = tecnicosSchema.omit({ valor_mes: true });

const SCHEMAS: Record<string, z.ZodType<Record<string, unknown>>> = {
  // 0174: previsão de equipamentos (aba EQ da planilha)
  previsao_equipamentos: z.object({
    nome: reqStr,
    laboratorio_id: optNum({ min: 0 }),
    prioridade: z.preprocess(
      (v) => (v === "" || v == null ? 2 : Number(v)),
      z.number().int().min(1, "Prioridade de 1 a 3").max(3, "Prioridade de 1 a 3"),
    ),
    quantidade: z.preprocess(
      (v) => (v === "" || v == null ? 1 : Number(v)),
      z.number().int("Quantidade inteira").min(1, "Quantidade maior que zero"),
    ),
    valor_estimado: optNum({ min: 0 }),
    justificativa: optStr,
    patrimonio_de: optStr,
    situacao: z.preprocess(
      (v) => (v === "" || v == null ? "previsto" : v),
      z.enum(["previsto", "pedido", "comprado", "descartado"]),
    ),
    pedido_interno_id: optNum({ min: 1 }),
    observacoes: optStr,
  }),
  // 0173: responsáveis do administrativo e do pagamento (linhas fixas; só edição)
  responsaveis: z
    .object({
      usuario_id: z.preprocess(
        (v) => (v === "" || v == null ? null : v),
        z.string().uuid("Responsável inválido").nullable(),
      ),
      substituto_id: z.preprocess(
        (v) => (v === "" || v == null ? null : v),
        z.string().uuid("Substituto inválido").nullable(),
      ),
      observacoes: optStr,
    })
    .superRefine((d, ctx) => {
      if (d.substituto_id && d.substituto_id === d.usuario_id) {
        ctx.addIssue({ code: "custom", path: ["substituto_id"], message: "O substituto precisa ser outra pessoa" });
      }
    }),
  // 0188: fontes de pagamento (o financeiro escolhe uma ao aprovar o pedido)
  fontes_pagamento: z.object({
    nome: z.string().trim().min(1, "Obrigatório").max(80, "Até 80 caracteres"),
    descricao: optStr,
    modelo_documento: z.preprocess(
      (v) => (v === "" || v == null ? null : v),
      z.enum(["solicitacao_compras", "termo_referencia"]).nullable(),
    ),
    ordem: z.preprocess((v) => (v === "" || v == null ? 100 : Number(v)), z.number().int("Número inteiro").min(0)),
    ativo: boolForm,
  }),
  // 0169: laboratórios e áreas com a coordenação que aprova
  coordenacoes: z
    .object({
      nome: reqStr,
      ativo: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
      coordenador_id: z.preprocess(
        (v) => (v === "" || v == null ? null : v),
        z.string().uuid("Coordenação inválida").nullable(),
      ),
      substituto_id: z.preprocess(
        (v) => (v === "" || v == null ? null : v),
        z.string().uuid("Substituto inválido").nullable(),
      ),
      observacoes: optStr,
    })
    .superRefine((d, ctx) => {
      if (d.substituto_id && d.substituto_id === d.coordenador_id) {
        ctx.addIssue({ code: "custom", path: ["substituto_id"], message: "O substituto precisa ser outra pessoa" });
      }
    }),
  clientes: z.object({
    nome: reqStr,
    cnpj: optStr,
    endereco: optStr,
    contato: optStr,
    email: optStr,
    telefone: optStr,
    observacoes: optStr,
    ativo: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  }),
  projetos: z.object({
    nome: reqStr,
    cliente_id: optNum({ min: 0 }),
    responsavel: optStr,
    // D3 (0136): coordenador do projeto é um usuário
    coordenador_id: z.preprocess(
      (v) => (v === "" || v == null ? null : v),
      z.string().uuid("Coordenador inválido").nullable(),
    ),
    status: z.preprocess(
      (v) => (v === "" || v == null ? "proposto" : v),
      z.enum(["proposto", "ativo", "concluido", "cancelado"]),
    ),
    data_inicio: optDate,
    data_fim: optDate,
    descricao: optStr,
  }).superRefine((d, ctx) => {
    if (d.data_inicio && d.data_fim && String(d.data_fim) < String(d.data_inicio)) {
      ctx.addIssue({
        code: "custom",
        path: ["data_fim"],
        message: "A data de término não pode ser anterior à de início",
      });
    }
  }),
  equipamentos: z.object({
    nome: reqStr,
    quantidade: reqNum({ min: 0 }),
    custo_unitario: reqNum({ min: 0 }),
    data_aquisicao: optDate,
    data_validade: optDate,
    vida_util_anos: optNum({ min: 0 }),
    // em branco = sem manutenção; a coluna não aceita vazio
    percentual_manutencao_anual: optNum({ min: 0, max: 1 }).transform((v) => v ?? 0),
    manutencao_anual_fixa: optNum({ min: 0 }),
    // equipamento de outra instituição, cobrado por amostra
    custo_parceiro_por_amostra: optNum({ min: 0 }),
    custo_parceiro_estimado: marcacaoOpcional,
    custo_parceiro_fonte: optTexto(500),
    possui: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  }).transform((d) => ({
    ...d,
    // Calculada (campo só leitura no formulário). Sem aquisição e vida útil,
    // mantém o que veio (planilha) ou, na edição, o valor gravado (undefined
    // não é enviado ao banco).
    data_validade: addYears(d.data_aquisicao, d.vida_util_anos) ?? d.data_validade ?? undefined,
  })),
  insumos: z
    .object({
      tipo_insumo_id: optNum({ min: 0 }),
      nome_item: optStr,
      especificacao: reqStr,
      fabricante: optStr,
      codigo_fabricante: optStr,
      codigo_interno: optStr,
      custo_total_embalagem: reqNum({ min: 0 }),
      quantidade_embalagem: quantidadeEmbalagemSchema,
      unidade: reqStr,
      // 0192: como a embalagem fechada é chamada (pacote, caixa, kit, frasco...)
      tipo_embalagem: z.preprocess(
        (v) => (v === "" || v == null ? null : String(v).trim()),
        z.enum(TIPOS_EMBALAGEM.map((tipo) => tipo.valor) as [string, ...string[]], { error: "Escolha um tipo da lista" }).nullable(),
      ),
      unidade_consumo: optStr,
      fator_conversao: reqNum({ min: 0.000001 }),
      data_aquisicao: optDate,
      data_fabricacao: optDate,
      validade_dias: optNum({ min: 0 }),
      data_validade: optDate,
      fornecedor_id: optNum({ min: 0 }),
      fornecedor_alt_id: optNum({ min: 0 }),
      categoria_compra: optStr,
      quantidade_minima_compra: optNum({ min: 0 }),
      prazo_entrega_max_dias: optNum({ min: 0 }),
      ponto_reposicao: optNum({ min: 0 }),
      estoque_seguranca: optNum({ min: 0 }),
      lead_time_dias: optNum({ min: 0 }),
      condicao_armazenamento: optStr,
      validade_apos_abertura_dias: optNum({ min: 0 }),
      sds_url: optStr,
      // 0168: sinônimos (antes eram descartados aqui e não gravavam)
      sinonimos: optStr,
      // 0174: produto controlado (só pela FUNPAR) e laboratório dono
      controlado: marcacaoOpcional,
      laboratorio_id: optNum({ min: 0 }),
      // 0187: textos da planilha de solicitação de compras
      descricao_detalhada: optTexto(4000),
      fornecedores_sugeridos: optTexto(2000),
      observacoes_internas: optTexto(2000),
      justificativa_tr: optTexto(4000),
      especificacoes_tr: optTexto(4000),
      criterio_aceitabilidade: optTexto(4000),
    })
    .transform((d) => ({
      ...d,
      ponto_reposicao: d.ponto_reposicao ?? 0,
      estoque_seguranca: d.estoque_seguranca ?? 0,
      data_validade:
        d.data_validade ??
        addDays(d.data_fabricacao ?? d.data_aquisicao, d.validade_dias),
      // custo unitário derivado da embalagem
      custo_unitario:
        Number(d.quantidade_embalagem) > 0
          ? Number(d.custo_total_embalagem) / Number(d.quantidade_embalagem)
          : null,
    })),
  tipo_insumos: z.object({
    nome: reqStr,
    classe: z.preprocess(
      (v) => (v === "" || v == null ? "insumo" : v),
      z.enum(["reagente", "consumivel", "material", "equipamento_consumivel", "servico", "insumo"]),
    ),
    unidade_referencia: optStr,
    finalidade: optStr,
    observacoes: optStr,
    ativo: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  }),
  tecnicos: tecnicosSchema,
  overhead: z.object({
    item: reqStr,
    custo_mensal: reqNum({ min: 0 }),
    percentual_compensada: reqNum({ min: 0, max: 100 }),
    horas_bancada_mes: reqNum({ min: 1 }),
  }),
  fornecedores: z.object({
    nome: reqStr,
    cnpj: optStr,
    contato: optStr,
    email: optStr,
    telefone: optStr,
    site: optStr,
    endereco: optStr,
    catalogo_padrao: optStr,
    prazo_medio_dias: optNum({ min: 0 }),
    prazo_max_dias: optNum({ min: 0 }),
    observacoes: optStr,
    ativo: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  }),
  locais: z.object({
    nome: reqStr,
    tipo: optStr,
    parent_id: optNum({ min: 0 }),
    condicao_armazenamento: optStr,
  }),
};

const TABELAS: Record<string, string> = {
  fontes_pagamento: "fontes_recurso",
  coordenacoes: "coordenacoes_area",
  responsaveis: "responsaveis_compras",
  previsao_equipamentos: "previsao_equipamentos",
  clientes: "clientes",
  projetos: "projetos",
  equipamentos: "equipamentos",
  insumos: "insumos",
  tipo_insumos: "tipo_insumos",
  tecnicos: "tecnicos",
  overhead: "overhead",
  fornecedores: "fornecedores",
  locais: "locais",
};

/** Páginas que derivam dados dos cadastros — revalidadas a cada alteração. */
const DEPENDENTES = [
  "/cadastros",
  "/custeio",
  "/analises",
  "/orcamento",
  "/estoque",
  "/compras",
  "/planejamento",
  "/insumos",
  // Painel de alertas, reposição e telas de estoque que mostram o insumo.
  "/suprimentos",
  "/estoque/situacao",
  "/estoque/inventario",
  "/recebimento",
  // unidades do equipamento (números do patrimônio)
  "/estoque/equipamentos",
  "/",
];
function revalidarDependentes(slug: string) {
  revalidatePath(`/cadastros/${slug}`);
  for (const p of DEPENDENTES) revalidatePath(p);
}

/**
 * Códigos de barras do formulário do insumo (campo próprio, não o "Código do
 * fabricante"). null = o campo não veio no envio (nada a sincronizar).
 */
function codigosBarrasDoFormulario(formData: FormData): { codigos: string[]; erro: string | null } | null {
  if (formData.get("_codigos_barras_enviado") !== "1") return null;
  const codigos = separarCodigosBarras(formData.get("_codigos_barras"));
  const invalido = codigos.find((codigo) => !codigoBarrasValido(codigo));
  return {
    codigos,
    erro: invalido ? `Código de barras inválido ou maior que ${CODIGO_BARRAS_MAX} caracteres: ${invalido.slice(0, 30)}…` : null,
  };
}

async function gravarCodigosBarras(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  insumoId: number,
  codigos: string[],
  remover: boolean,
) {
  const usuario = await usuarioAtual();
  const resultado = await sincronizarCodigosInsumo(supabase, insumoId, codigos, {
    remover,
    criadoPor: usuario?.email ?? usuario?.id ?? null,
  });
  if (!resultado.erro) {
    revalidatePath("/estoque/leitura");
    revalidatePath("/scanner/triagem");
  }
  return resultado.erro;
}

function formToObject(formData: FormData): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("_")) continue;
    o[k] = v;
  }
  return o;
}

/**
 * Técnicos: aplica a regra do salário (ver prepararSalarioTecnico) e escolhe o
 * schema. Os demais cadastros passam direto.
 */
function schemaEObjeto(
  slug: string,
  obj: Record<string, unknown>,
  opcoes: { podeVerSalario: boolean; contexto: "formulario" | "importacao" },
): { schema: z.ZodType<Record<string, unknown>> | undefined; obj: Record<string, unknown> } {
  if (slug !== "tecnicos") return { schema: SCHEMAS[slug], obj };
  const preparado = prepararSalarioTecnico(obj, {
    podeVer: opcoes.podeVerSalario,
    contexto: opcoes.contexto,
  });
  return {
    schema: preparado.semSalario ? tecnicosSemSalarioSchema : tecnicosSchema,
    obj: preparado.obj,
  };
}

/**
 * Recusa do banco em texto para o usuário (mensagemDoBanco). Os gatilhos de
 * exclusão (0120, 0129) já explicam em português por que o registro não pode
 * sair (código 23503): essa explicação é mantida.
 */
type ErroBanco = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
};

function mensagemRecusa(error: ErroBanco, emUso?: string) {
  const texto = (error.message ?? "").trim();
  if (error.code === "23503" && texto && !/violates|foreign key|constraint/i.test(texto)) return texto;
  if (error.code === "23503" && emUso) return emUso;
  return mensagemDoBanco(error);
}

/** Recusa de criação ou edição: nome repetido diz qual registro já existe e não conta como erro do app. */
async function recusaAoGravar(supabase: unknown, slug: string, dados: Record<string, unknown>, error: ErroBanco) {
  return (await mensagemNomeRepetido(supabase, error, slug === "insumos" ? dados.especificacao : dados.nome)) ?? mensagemRecusa(error);
}

function textoCurto(valor: unknown, limite: number): string | undefined {
  if (typeof valor !== "string") return undefined;
  const texto = valor.trim();
  return texto && texto.length <= limite ? texto : undefined;
}

function hrefInternoSeguro(valor: unknown): string | undefined {
  const href = textoCurto(valor, 180);
  if (!href) return undefined;
  return /^\/(?:estoque\/lotes\/\d+|compras\/\d+|pedido\/\d+|analises\/[^/?#]+)$/.test(href)
    ? href
    : undefined;
}

/**
 * Contrato do gatilho de proteção: DETAIL contém
 * {"blockers":[{tipo,rotulo,contagem,identificador?,href?}]}.
 * Dados fora do formato ou links externos são descartados; nunca são
 * apresentados como prova de vínculo.
 */
function blockersDaRecusa(error: ErroBanco): ExclusaoBlocker[] {
  if (!error.details) return [];
  try {
    const detalhe: unknown = JSON.parse(error.details);
    if (!detalhe || typeof detalhe !== "object" || !("blockers" in detalhe)) return [];
    const lista = (detalhe as { blockers?: unknown }).blockers;
    if (!Array.isArray(lista)) return [];

    return lista.flatMap((item): ExclusaoBlocker[] => {
      if (!item || typeof item !== "object") return [];
      const bruto = item as Record<string, unknown>;
      const tipo = textoCurto(bruto.tipo, 80);
      const rotulo = textoCurto(bruto.rotulo, 120);
      const contagem = Number(bruto.contagem);
      if (!tipo || !rotulo || !Number.isSafeInteger(contagem) || contagem <= 0) return [];

      const identificador = textoCurto(bruto.identificador, 120);
      const href = hrefInternoSeguro(bruto.href);
      return [{
        tipo,
        rotulo,
        contagem,
        ...(identificador ? { identificador } : {}),
        ...(href ? { href } : {}),
      }];
    });
  } catch {
    return [];
  }
}

function mensagemBlockers(blockers: ExclusaoBlocker[]) {
  const resumo = blockers
    .map(({ contagem, rotulo, identificador }) =>
      `${contagem} ${rotulo}${identificador ? ` (${identificador})` : ""}`,
    )
    .join("; ");
  return `Não é possível excluir este insumo: ${resumo}. Inative-o para impedir novos usos e preservar o histórico.`;
}

function idPositivo(valor: unknown): number | undefined {
  const id = Number(valor);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

async function enriquecerBlockersInsumo(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  insumoId: number,
  blockers: ExclusaoBlocker[],
): Promise<ExclusaoBlocker[]> {
  const resultado = blockers.map((blocker) => ({ ...blocker }));
  const indice = (tipo: string) =>
    resultado.findIndex((blocker) => blocker.tipo === tipo && !blocker.identificador);
  const preencher = (i: number, identificador: string, href: string) => {
    if (i >= 0) resultado[i] = { ...resultado[i], identificador, href };
  };

  let i = indice("insumo_analise");
  if (i >= 0) {
    try {
      const { data, error } = await supabase
        .from("insumo_analise")
        .select("codigo_analise")
        .eq("insumo_id", insumoId)
        .limit(1);
      const codigo = !error ? textoCurto(data?.[0]?.codigo_analise, 120) : undefined;
      if (codigo) preencher(i, codigo, `/analises/${encodeURIComponent(codigo)}`);
    } catch { /* RLS/erro mantém somente a contagem comprovada pelo banco. */ }
  }

  i = indice("pedidos_compra_itens");
  if (i >= 0) {
    try {
      const { data, error } = await supabase
        .from("pedidos_compra_itens")
        .select("pedido_id")
        .eq("insumo_id", insumoId)
        .limit(1);
      const pedidoId = !error ? idPositivo(data?.[0]?.pedido_id) : undefined;
      if (pedidoId) preencher(i, `Compra #${pedidoId}`, `/compras/${pedidoId}`);
    } catch { /* RLS/erro mantém somente a contagem comprovada pelo banco. */ }
  }

  i = indice("pedidos_internos_itens");
  if (i >= 0) {
    try {
      const { data, error } = await supabase
        .from("pedidos_internos_itens")
        .select("pedido_interno_id")
        .eq("insumo_id", insumoId)
        .limit(1);
      const pedidoId = !error ? idPositivo(data?.[0]?.pedido_interno_id) : undefined;
      if (pedidoId) preencher(i, `Pedido #${pedidoId}`, `/pedido/${pedidoId}`);
    } catch { /* RLS/erro mantém somente a contagem comprovada pelo banco. */ }
  }

  i = indice("lotes_estoque");
  if (i >= 0) {
    try {
      const { data, error } = await supabase
        .from("lotes_estoque")
        .select("id, codigo_lote")
        .eq("insumo_id", insumoId)
        .limit(1);
      const loteId = !error ? idPositivo(data?.[0]?.id) : undefined;
      const codigo = !error ? textoCurto(data?.[0]?.codigo_lote, 120) : undefined;
      if (loteId) preencher(i, codigo ?? `Lote #${loteId}`, `/estoque/lotes/${loteId}`);
    } catch { /* RLS/erro mantém somente a contagem comprovada pelo banco. */ }
  }

  return resultado;
}

const NADA_ALTERADO =
  "Nada foi alterado: o registro não existe mais ou seu perfil não tem permissão para alterá-lo.";

const EM_USO =
  "Não é possível excluir: o registro está em uso (ex.: em uma análise, lote ou pedido). Se não for mais usado, desative-o.";

function errosZod(error: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = String(issue.path[0] ?? "");
    // Campo obrigatório ausente: a mensagem padrão do zod sai em inglês.
    const ausente = issue.code === "invalid_type" && /received undefined/.test(issue.message);
    if (path && !errors[path]) errors[path] = ausente ? "obrigatório" : issue.message;
  }
  return errors;
}

/**
 * Colunas calculadas no servidor que acompanham a edição de outros campos.
 * Recebe os campos enviados pelo formulário e diz se a coluna deve ser gravada.
 */
const DERIVADOS: Record<string, Record<string, (enviados: Set<string>) => boolean>> = {
  insumos: {
    custo_unitario: (e) => e.has("custo_total_embalagem") || e.has("quantidade_embalagem"),
    data_validade: (e) =>
      ["data_validade", "data_fabricacao", "data_aquisicao", "validade_dias"].some((c) => e.has(c)),
  },
  equipamentos: {
    data_validade: (e) => e.has("data_aquisicao") || e.has("vida_util_anos"),
  },
};

/**
 * Edição: grava só as colunas que o formulário enviou (e as derivadas delas).
 * Campo fora do formulário (oculto, só leitura, dado de lote ou sem
 * permissão) preserva o valor gravado em vez de virar NULL; ex.: a
 * hierarquia dos locais (CAD-6).
 */
function payloadEdicao(
  slug: string,
  dados: Record<string, unknown>,
  enviados: Set<string>,
): Record<string, unknown> {
  const derivados = DERIVADOS[slug] ?? {};
  const payload: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(dados)) {
    if (valor === undefined) continue;
    if (enviados.has(chave) || derivados[chave]?.(enviados)) payload[chave] = valor;
  }
  return payload;
}

const TEXTOS_PLANILHA_INSUMO = [
  "descricao_detalhada",
  "fornecedores_sugeridos",
  "observacoes_internas",
  "justificativa_tr",
  "especificacoes_tr",
  "criterio_aceitabilidade",
] as const;

/** Campos do insumo fora da lista fechada da RPC de criação (gravados logo depois). */
function camposExtrasInsumo(dados: Record<string, unknown>): Record<string, unknown> | null {
  const extras: Record<string, unknown> = {};
  if (typeof dados.sinonimos === "string" && dados.sinonimos.trim()) extras.sinonimos = dados.sinonimos.trim().slice(0, 1000);
  if (dados.controlado === true) extras.controlado = true;
  // 0192: tipo de embalagem
  if (typeof dados.tipo_embalagem === "string" && dados.tipo_embalagem) extras.tipo_embalagem = dados.tipo_embalagem;
  if (typeof dados.laboratorio_id === "number" && dados.laboratorio_id > 0) extras.laboratorio_id = dados.laboratorio_id;
  // 0187: textos da planilha de compras
  for (const campo of TEXTOS_PLANILHA_INSUMO) {
    const valor = dados[campo];
    if (typeof valor === "string" && valor.trim()) extras[campo] = valor.trim();
  }
  return Object.keys(extras).length > 0 ? extras : null;
}

function semIndefinidos(dados: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(dados).filter(([, valor]) => valor !== undefined));
}

const AVISO_SEM_CUSTO =
  " Atenção: com valor da embalagem R$ 0, o insumo entra sem custo nas análises.";

function avisoSemCusto(slug: string, dados: Record<string, unknown>) {
  return slug === "insumos" && "custo_total_embalagem" in dados && Number(dados.custo_total_embalagem) === 0
    ? AVISO_SEM_CUSTO
    : "";
}

/** Local não pode ficar dentro de si mesmo nem de um local que está dentro dele. */
async function conferirHierarquiaLocal(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  id: number | null,
  parentId: unknown,
): Promise<string | null> {
  if (parentId == null || parentId === "") return null;
  const pai = Number(parentId);
  if (id != null && pai === id) return "Um local não pode ficar dentro de si mesmo";
  if (id == null) return null;
  const { data, error } = await supabase.from("locais").select("id, parent_id");
  if (error) return null; // o banco continua sendo a última palavra
  return criariaCicloLocal((data ?? []) as { id: number; parent_id: number | null }[], id, pai)
    ? "Este local já contém o local escolhido; escolha outro"
    : null;
}

/** Categoria curta fora da lista só é aceita quando já era a do insumo (cadastro anterior à lista fixa). */
async function conferirCategoriaCurta(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  id: number | null,
  valor: unknown,
): Promise<string | null> {
  if (valor == null || valor === "" || ehCategoriaCurta(valor)) return null;
  const recusa = `Escolha uma categoria da lista: ${CATEGORIAS_CURTAS.join(", ")}.`;
  if (id == null) return recusa;
  const { data, error } = await supabase.from("insumos").select("nome_item").eq("id", id).maybeSingle();
  const semLeitura = avisoDeLeitura("a categoria gravada neste insumo", { error });
  if (semLeitura) return semLeitura;
  return String((data as { nome_item?: string | null } | null)?.nome_item ?? "") === String(valor) ? null : recusa;
}

export async function salvarRegistro(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const slug = String(formData.get("_slug") ?? "");
  const idRaw = formData.get("_id");
  const id = idRaw ? Number(idRaw) : null;

  const tabela = TABELAS[slug];
  if (!SCHEMAS[slug] || !tabela) return { ok: false, message: "Cadastro inválido." };

  // checkbox ausente não vem no FormData
  const objFormulario = aplicarPadroesCadastro(slug, formToObject(formData));
  // checkbox desmarcado não vem no formulário (na planilha, coluna ausente não muda nada)
  if (slug === "insumos" && !("controlado" in objFormulario)) objFormulario.controlado = "false";
  if (slug === "equipamentos" && "custo_parceiro_por_amostra" in objFormulario && !("custo_parceiro_estimado" in objFormulario)) {
    objFormulario.custo_parceiro_estimado = "false";
  }
  const { schema, obj } = schemaEObjeto(slug, objFormulario, {
    podeVerSalario: slug === "tecnicos" ? await podeVerSalario() : false,
    contexto: "formulario",
  });
  if (!schema) return { ok: false, message: "Cadastro inválido." };

  const parsed = schema.safeParse(obj);
  if (!parsed.success) {
    return { ok: false, message: "Verifique os campos destacados.", errors: errosZod(parsed.error) };
  }

  const supabase = await createClientUntyped();

  const codigosBarras = slug === "insumos" ? codigosBarrasDoFormulario(formData) : null;
  if (codigosBarras?.erro) {
    return { ok: false, message: "Verifique os campos destacados.", errors: { codigos_barras: codigosBarras.erro } };
  }
  if (codigosBarras && codigosBarras.codigos.length > 0) {
    // um código ativo aponta para um só cadastro: recusa antes de salvar
    let conflitos: Awaited<ReturnType<typeof conflitosCodigos>>;
    try {
      conflitos = await conflitosCodigos(supabase, id, codigosBarras.codigos);
    } catch (erro) {
      return { ok: false, message: mensagemDoBanco(erro) };
    }
    if (conflitos.length > 0) {
      return {
        ok: false,
        message: "Verifique os campos destacados.",
        errors: { codigos_barras: mensagemConflitos(conflitos) },
      };
    }
  }

  // 15/12/2026: a categoria curta (Natureza/Rubrica) é escolhida na lista. Um
  // valor antigo, de quando o campo era texto livre, só passa se não mudou.
  if (slug === "insumos") {
    const erroCategoria = await conferirCategoriaCurta(supabase, id, parsed.data.nome_item);
    if (erroCategoria) {
      return { ok: false, message: "Verifique os campos destacados.", errors: { nome_item: erroCategoria } };
    }
  }

  // 15/12/2026: números do patrimônio, um por unidade, no cadastro do equipamento.
  // Conferidos antes de salvar; gravados logo depois (as unidades são de Estoque > Equipamentos).
  const patrimonios = slug === "equipamentos" ? linhasPatrimonioDoFormulario(formData) : null;
  let unidadesPatrimonio: UnidadePatrimonio[] = [];
  if (patrimonios) {
    if (id) {
      const leitura = await lerUnidadesPatrimonio(supabase, id);
      if (leitura.erro) return { ok: false, message: `Não foi possível ler as unidades do equipamento: ${leitura.erro}` };
      unidadesPatrimonio = leitura.unidades;
    }
    const erroPatrimonio =
      validarPatrimonios(unidadesPatrimonio, patrimonios, Number(parsed.data.quantidade)) ??
      (await conflitoPatrimonio(supabase, patrimonios));
    if (erroPatrimonio) {
      return { ok: false, message: "Verifique os campos destacados.", errors: { patrimonios: erroPatrimonio } };
    }
  }

  if (slug === "locais") {
    const erroHierarquia = await conferirHierarquiaLocal(supabase, id, parsed.data.parent_id);
    if (erroHierarquia) {
      return { ok: false, message: "Verifique os campos destacados.", errors: { parent_id: erroHierarquia } };
    }
  }

  if (id) {
    const payload = payloadEdicao(slug, parsed.data, new Set(Object.keys(obj)));
    // o RLS recusa sem erro (0 linhas): sem esta conferência a tela diria "Atualizado."
    const { data, error } = await supabase.from(tabela).update(payload).eq("id", id).select("id");
    if (error) return { ok: false, message: await recusaAoGravar(supabase, slug, parsed.data, error) };
    if (!data?.length) return { ok: false, message: NADA_ALTERADO };

    if (codigosBarras) {
      const erroCodigos = await gravarCodigosBarras(supabase, id, codigosBarras.codigos, true);
      if (erroCodigos) {
        revalidarDependentes(slug);
        return { ok: false, message: `Dados salvos, mas os códigos de barras não: ${erroCodigos}`, errors: { codigos_barras: erroCodigos } };
      }
    }

    if (patrimonios) {
      const erroPatrimonio = await gravarPatrimonios(supabase, id, planoPatrimonios(unidadesPatrimonio, patrimonios));
      if (erroPatrimonio) {
        revalidarDependentes(slug);
        return { ok: false, message: `Dados salvos, mas os números do patrimônio não: ${erroPatrimonio}`, errors: { patrimonios: erroPatrimonio } };
      }
    }

    revalidarDependentes(slug);
    return { ok: true, message: `Atualizado.${avisoSemCusto(slug, payload)}` };
  }

  const payload = semIndefinidos(parsed.data);

  // Insumos: a quantidade (embalagens fechadas) é informada no próprio
  // cadastro e entra direto no estoque (sem quarentena desde a 0130), atômico com a criação do
  // insumo; ver public.criar_insumo_com_quantidade.
  if (slug === "insumos") {
    const quantidadeParsed = quantidadeInsumoSchema.safeParse(formData.get("quantidade"));
    if (!quantidadeParsed.success) {
      return {
        ok: false,
        message: "Verifique os campos destacados.",
        errors: { quantidade: quantidadeParsed.error.issues[0]?.message ?? "Inválido" },
      };
    }
    const operacaoId = String(formData.get("_operacao_id") ?? "").trim() || crypto.randomUUID();
    // A RPC recusa chaves fora da lista de 0109 (ex.: custo_unitario, que ela
    // mesma deriva da embalagem): envia só os campos aceitos.
    const { data, error } = await supabase.rpc("criar_insumo_com_quantidade", {
      // campos aceitos pela RPC + número do lote informado no cadastro (0113)
      p_dados_insumo: dadosCriacaoInsumo(payloadRpcInsumo(payload), formData),
      p_quantidade_embalagens: quantidadeParsed.data,
      p_operacao_id: operacaoId,
    });
    if (error) return { ok: false, message: await recusaAoGravar(supabase, slug, parsed.data, error) };

    const createdId = (data as { insumo_id?: number } | null)?.insumo_id;
    if (typeof createdId !== "number" || !Number.isSafeInteger(createdId) || createdId <= 0) {
      return {
        ok: false,
        message: "Não foi possível confirmar o identificador do registro criado.",
      };
    }

    const erroCodigos =
      codigosBarras && codigosBarras.codigos.length > 0
        ? await gravarCodigosBarras(supabase, createdId, codigosBarras.codigos, false)
        : null;
    // Sinônimos (0168), controlado e laboratório (0174) não estão na lista
    // fechada da RPC de criação: gravam logo depois.
    const extras = camposExtrasInsumo(payload);
    // sem linha devolvida os extras não foram gravados (RLS barra sem erro)
    const gravacaoExtras = extras
      ? await supabase.from("insumos").update(extras).eq("id", createdId).select("id")
      : null;
    const erroSinonimos = gravacaoExtras
      ? gravacaoExtras.error ?? (semLinhasAfetadas(gravacaoExtras.data) ? { message: "nenhuma linha gravada" } : null)
      : null;

    revalidarDependentes(slug);
    return {
      ok: true,
      message: `Criado.${avisoSemCusto(slug, payload)}${erroCodigos ? ` Os códigos de barras não foram gravados (${erroCodigos}); edite o insumo para incluí-los.` : ""}${erroSinonimos ? " Tipo de embalagem, sinônimos, controlado, laboratório ou os textos da planilha não foram gravados; edite o insumo para incluí-los." : ""}`,
      createdId,
    };
  }

  const { data, error } = await supabase.from(tabela).insert(payload).select("id").single();
  if (error) return { ok: false, message: await recusaAoGravar(supabase, slug, parsed.data, error) };

  const createdId = data?.id;
  if (typeof createdId !== "number" || !Number.isSafeInteger(createdId) || createdId <= 0) {
    return {
      ok: false,
      message: "Não foi possível confirmar o identificador do registro criado.",
    };
  }

  const erroPatrimonioNovo = patrimonios
    ? await gravarPatrimonios(supabase, createdId, planoPatrimonios([], patrimonios))
    : null;

  revalidarDependentes(slug);
  return {
    ok: true,
    message: `Criado.${erroPatrimonioNovo ? ` Os números do patrimônio não foram gravados (${erroPatrimonioNovo}); edite o equipamento para incluí-los.` : ""}`,
    createdId,
  };
}

export async function excluirRegistro(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const slug = String(formData.get("_slug") ?? "");
  const id = Number(formData.get("_id"));
  const tabela = TABELAS[slug];
  if (!tabela || !id) return { ok: false, message: "Registro inválido." };

  const supabase = await createClientUntyped();
  const { data, error } = await supabase.from(tabela).delete().eq("id", id).select("id");

  if (error) {
    const comprovados = slug === "insumos" ? blockersDaRecusa(error) : [];
    if (comprovados.length > 0) {
      const blockers = error.code === "23503"
        ? await enriquecerBlockersInsumo(supabase, id, comprovados)
        : comprovados;
      return { ok: false, message: mensagemBlockers(blockers), blockers };
    }
    if (slug === "insumos" && error.code === "23503") {
      return {
        ok: false,
        message: "Não foi possível confirmar com segurança quais vínculos usam este insumo. Nada foi excluído.",
      };
    }
    return { ok: false, message: mensagemRecusa(error, EM_USO) };
  }
  if (!data?.length) return { ok: false, message: NADA_ALTERADO };

  revalidarDependentes(slug);
  return { ok: true, message: "Excluído." };
}

/**
 * Exclusão definitiva de insumo junto com lotes, movimentações, itens de
 * compra/pedido e demais vínculos (0145). Só depois da recusa da exclusão
 * simples e de confirmação explícita na tela; o banco exige "Editar insumos"
 * (0147), a mesma caixinha de Privilégios que libera editar insumos.
 */
export async function excluirInsumoEmCascata(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = Number(formData.get("_id"));
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "Registro inválido." };
  if (formData.get("confirmacao") !== "apagar") {
    return { ok: false, message: "Confirme que entende que o histórico será apagado." };
  }

  const supabase = await createClientUntyped();
  const { error } = await supabase.rpc("excluir_insumo_em_cascata", { p_insumo_id: id });
  if (error) return { ok: false, message: mensagemDoBanco(error) };

  revalidarDependentes("insumos");
  return { ok: true, message: "Insumo e histórico excluídos." };
}

/**
 * Lifecycle mínimo do catálogo de insumos. Não reenvia o formulário completo
 * nem altera estoque/histórico; RLS e o banco continuam sendo a autoridade.
 */
export async function alterarAtivoRegistro(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const slug = String(formData.get("_slug") ?? "");
  const id = Number(formData.get("_id"));
  const valor = String(formData.get("ativo") ?? "").trim().toLowerCase();
  if (slug !== "insumos" || !Number.isSafeInteger(id) || id <= 0) {
    return { ok: false, message: "Registro inválido." };
  }
  if (!["true", "false", "1", "0", "on", "off"].includes(valor)) {
    return { ok: false, message: "Estado do cadastro inválido." };
  }

  const ativo = valor === "true" || valor === "1" || valor === "on";
  const supabase = await createClientUntyped();
  const { data, error } = await supabase
    .from("insumos")
    .update({ ativo })
    .eq("id", id)
    .select("id, ativo");

  if (error) return { ok: false, message: mensagemRecusa(error) };
  if (!data?.length) return { ok: false, message: NADA_ALTERADO };

  revalidarDependentes("insumos");
  return { ok: true, message: ativo ? "Insumo reativado." : "Insumo inativado." };
}

// ---- importação XLSX ("só adicionar e atualizar") ----

function mapaNatural(existingRows: Record<string, unknown>[], rotulo: string) {
  const map = new Map<string, Record<string, unknown> | null>();
  for (const row of existingRows) {
    const key = normalizarChave(row[rotulo]);
    if (!key) continue;
    map.set(key, map.has(key) ? null : row);
  }
  return map;
}

function errosDaLinha(cfg: CadastroConfig, excelRow: number, error: z.ZodError) {
  const erros = Object.entries(errosZod(error)).map(([campo, mensagem]) =>
    erroLinha(excelRow, rotuloCampo(cfg, campo), mensagem),
  );
  return erros.length ? erros : [`Linha ${excelRow}: dados inválidos.`];
}

async function quantidadesAtuaisInsumos(
  supabase: Awaited<ReturnType<typeof createClientUntyped>>,
  existingRows: Record<string, unknown>[],
) {
  const { data: lotes, error } = await lerTudo<LoteInsumo>((de, ate) =>
    supabase
      .from("lotes_estoque")
      .select("id, insumo_id, status, quantidade_atual, validade, validade_apos_abertura, data_abertura")
      .order("id")
      .range(de, ate),
  );
  if (error) return null;
  return new Map(
    projetarQuantidadeInsumos(
      existingRows.map((row) => ({ id: row.id })),
      lotes,
    ).map((row) => [String(row.id), Number(row.quantidade ?? 0)]),
  );
}

async function importarCadastro(
  cfg: CadastroConfig,
  sheet: ExcelJS.Worksheet,
  arquivoHash: string,
  linhaCabecalho = 1,
): Promise<ImportCadastroResumo> {
  const resumo: ImportCadastroResumo = {
    aba: cfg.titulo,
    inseridos: 0,
    atualizados: 0,
    inalterados: 0,
    ignorados: 0,
    erros: [],
    avisos: [],
  };
  const tabela = TABELAS[cfg.slug];
  if (!SCHEMAS[cfg.slug] || !tabela) {
    resumo.erros.push("Cadastro sem schema/tabela configurado.");
    return resumo;
  }

  const supabase = await createClientUntyped();
  const podeVerSalarioTecnicos = cfg.slug === "tecnicos" ? await podeVerSalario() : false;
  const { data: existing, error: selectError } = await lerLinhasCadastro(supabase, tabela, {
    podeVerSalario: podeVerSalarioTecnicos,
  });
  if (selectError) {
    resumo.erros.push(mensagemDoBanco(selectError, `Não foi possível ler ${cfg.titulo.toLowerCase()} para comparar.`));
    return resumo;
  }

  const existingRows = (existing ?? []) as Record<string, unknown>[];
  const existingById = new Map(existingRows.map((row) => [Number(row.id), row]));
  const existingByNatural = mapaNatural(existingRows, cfg.rotulo);
  const opcoes = await opcoesParaCampos(cfg.campos);
  const { linhas, colunas, ignoradas } = lerAbaCadastro(sheet, cfg, opcoes, linhaCabecalho);
  // Coluna que saiu do cadastro (relatório de 14/12/2026): a planilha antiga
  // ainda a traz. Ela é ignorada com um aviso próprio, sem pedir para renomear.
  const retiradas =
    cfg.slug === "insumos"
      ? ignoradas.filter((titulo) => normalizarChave(titulo) === normalizarChave("Categoria de compra"))
      : [];
  const naoReconhecidas = ignoradas.filter((titulo) => !retiradas.includes(titulo));
  if (retiradas.length > 0) {
    resumo.avisos.push(
      'A coluna "Categoria de compra" saiu do cadastro de insumos e foi ignorada. O que já estava gravado continua como estava.',
    );
  }
  if (naoReconhecidas.length > 0) {
    resumo.avisos.push(
      `Colunas não reconhecidas, ignoradas: ${naoReconhecidas.join(", ")}. Renomeie com um nome da planilha modelo se quiser importá-las.`,
    );
  }
  const rotuloNatural = rotuloCampo(cfg, cfg.rotulo);
  const quantidadeAtual =
    cfg.slug === "insumos" && colunas.has(QUANTIDADE_INSUMO_KEY) && existingRows.length > 0
      ? await quantidadesAtuaisInsumos(supabase, existingRows)
      : null;

  const naturaisImportados = new Set<string>();
  const idsTocados = new Set<number>();
  let houveMudanca = false;
  const falhar = (mensagens: string[]) => {
    resumo.ignorados += 1;
    resumo.erros.push(...mensagens);
  };

  // Insumos: códigos de barras da planilha só são acrescentados (nunca
  // removidos); código de outro insumo vira aviso e não bloqueia a linha.
  let usuarioImportacao: Awaited<ReturnType<typeof usuarioAtual>> | undefined;
  const vincularCodigosDaLinha = async (insumoId: number, linha: { excelRow: number; codigosBarras: string[] | null }) => {
    if (cfg.slug !== "insumos" || !linha.codigosBarras?.length) return 0;
    let conflitos: Awaited<ReturnType<typeof conflitosCodigos>>;
    try {
      conflitos = await conflitosCodigos(supabase, insumoId, linha.codigosBarras);
    } catch {
      // a linha já foi gravada: só os códigos ficam para a próxima importação
      resumo.avisos.push(
        `Linha ${linha.excelRow}: não consegui conferir os códigos de barras agora; eles não foram vinculados. Importe de novo para tentar.`,
      );
      return 0;
    }
    for (const conflito of conflitos) {
      resumo.avisos.push(
        `Linha ${linha.excelRow}: código de barras ${conflito.codigo} já é de “${conflito.descricao}”; não foi vinculado.`,
      );
    }
    const livres = linha.codigosBarras.filter((codigo) => !conflitos.some((c) => c.codigo === codigo));
    if (livres.length === 0) return 0;
    usuarioImportacao ??= await usuarioAtual();
    const resultado = await sincronizarCodigosInsumo(supabase, insumoId, livres, {
      remover: false,
      criadoPor: usuarioImportacao?.email ?? usuarioImportacao?.id ?? null,
      origem: "manual",
    });
    if (resultado.erro) {
      resumo.avisos.push(`Linha ${linha.excelRow}: códigos de barras não gravados (${resultado.erro}).`);
      return 0;
    }
    return resultado.adicionados;
  };

  // Técnicos: "XXX"/em branco no salário = manter o atual; sem permissão o
  // salário da planilha é sempre ignorado (o banco rejeitaria a alteração).
  const validar = (registro: Record<string, unknown>) => {
    const { schema, obj } = schemaEObjeto(cfg.slug, registro, {
      podeVerSalario: podeVerSalarioTecnicos,
      contexto: "importacao",
    });
    return schema!.safeParse(obj);
  };

  for (const linha of linhas) {
    if (linha.erros.length > 0) {
      falhar(linha.erros);
      continue;
    }
    resumo.avisos.push(...linha.avisos);

    const naturalKey = normalizarChave(linha.valores[cfg.rotulo]);
    let alvo: Record<string, unknown> | null = null;
    if (linha.id != null && existingById.has(linha.id)) {
      alvo = existingById.get(linha.id) ?? null;
    } else if (naturalKey && existingByNatural.has(naturalKey)) {
      alvo = existingByNatural.get(naturalKey) ?? null;
      if (!alvo) {
        falhar([
          `Linha ${linha.excelRow}: ${rotuloNatural} "${String(linha.valores[cfg.rotulo])}" aparece mais de uma vez em ${cfg.titulo}; informe o ID para atualizar com segurança.`,
        ]);
        continue;
      }
    }

    if (alvo) {
      const alvoId = Number(alvo.id);
      if (idsTocados.has(alvoId)) {
        falhar([`Linha ${linha.excelRow}: o registro ID ${alvoId} já foi atualizado por outra linha da planilha.`]);
        continue;
      }
      const parsed = validar(registroAtualizado(cfg, alvo, linha.valores));
      if (!parsed.success) {
        falhar(errosDaLinha(cfg, linha.excelRow, parsed.error));
        continue;
      }
      idsTocados.add(alvoId);
      if (naturalKey) naturaisImportados.add(naturalKey);

      const codigosAdicionados = await vincularCodigosDaLinha(alvoId, linha);

      if (quantidadeAtual && linha.quantidade != null) {
        const atual = quantidadeAtual.get(String(alvoId)) ?? 0;
        if (!valoresEquivalentes(linha.quantidade, atual)) {
          resumo.avisos.push(
            `Linha ${linha.excelRow}: ${QUANTIDADE_INSUMO_LABEL} ignorada para item existente (atual ${atual}, planilha ${linha.quantidade}). Registre entradas e baixas em Estoque.`,
          );
        }
      }

      const payload = diferencas(parsed.data, alvo);
      if (Object.keys(payload).length === 0) {
        if (codigosAdicionados > 0) {
          resumo.atualizados += 1;
          houveMudanca = true;
        } else {
          resumo.inalterados += 1;
        }
        continue;
      }
      const { data: atualizada, error } = await supabase.from(tabela).update(payload).eq("id", alvoId).select("id");
      if (error) {
        falhar([`Linha ${linha.excelRow}: ${await recusaAoGravar(supabase, cfg.slug, parsed.data, error)}`]);
        continue;
      }
      // só conta como atualizada a linha que o banco devolveu (RLS barra sem erro)
      if (semLinhasAfetadas(atualizada)) {
        falhar([`Linha ${linha.excelRow}: não atualizada (o registro não existe mais ou seu perfil não pode alterá-lo).`]);
        continue;
      }
      resumo.atualizados += 1;
      houveMudanca = true;
      continue;
    }

    if (naturalKey && naturaisImportados.has(naturalKey)) {
      falhar([`Linha ${linha.excelRow}: ${rotuloNatural} repetido na planilha.`]);
      continue;
    }
    let valoresNovos = linha.valores;
    if (cfg.slug === "insumos") {
      const completo = completarInsumoNovo(linha.valores, linha.excelRow);
      valoresNovos = completo.valores;
      resumo.avisos.push(...completo.avisos);
    }
    const parsed = validar(registroNovo(cfg, valoresNovos));
    if (!parsed.success) {
      falhar(errosDaLinha(cfg, linha.excelRow, parsed.error));
      continue;
    }

    if (cfg.slug === "insumos") {
      // Mesmo caminho do formulário: criação atômica com a quantidade inicial
      // (embalagens fechadas). operacao_id determinístico por arquivo+linha
      // torna o reenvio do mesmo arquivo idempotente (sem estoque duplicado).
      const quantidade = quantidadeInsumoSchema.safeParse(linha.quantidade ?? 0);
      if (!quantidade.success) {
        falhar([
          erroLinha(
            linha.excelRow,
            QUANTIDADE_INSUMO_LABEL,
            quantidade.error.issues[0]?.message ?? "inválida",
          ),
        ]);
        continue;
      }
      const { data, error } = await supabase.rpc("criar_insumo_com_quantidade", {
        p_dados_insumo: payloadRpcInsumo(parsed.data),
        p_quantidade_embalagens: quantidade.data,
        p_operacao_id: operacaoIdDeterministico(arquivoHash, cfg.slug, linha.excelRow),
      });
      if (error) {
        falhar([`Linha ${linha.excelRow}: ${await recusaAoGravar(supabase, cfg.slug, parsed.data, error)}`]);
        continue;
      }
      if (naturalKey) naturaisImportados.add(naturalKey);
      const novoId = Number((data as { insumo_id?: number } | null)?.insumo_id);
      if (Number.isSafeInteger(novoId) && novoId > 0) {
        await vincularCodigosDaLinha(novoId, linha);
        const extras = camposExtrasInsumo(parsed.data);
        if (extras) {
          const { data: extrasGravados, error: erroExtras } = await supabase
            .from("insumos")
            .update(extras)
            .eq("id", novoId)
            .select("id");
          if (erroExtras) resumo.avisos.push(`Linha ${linha.excelRow}: tipo de embalagem, sinônimos, controlado ou laboratório não gravados (${mensagemRecusa(erroExtras)}).`);
          else if (semLinhasAfetadas(extrasGravados)) resumo.avisos.push(`Linha ${linha.excelRow}: tipo de embalagem, sinônimos, controlado ou laboratório não gravados (sem permissão para alterar o insumo).`);
        }
      }
      if ((data as { repetido?: boolean } | null)?.repetido) {
        resumo.inalterados += 1;
        resumo.avisos.push(
          `Linha ${linha.excelRow}: já importada antes com este mesmo arquivo; nada foi criado de novo.`,
        );
        continue;
      }
      resumo.inseridos += 1;
      houveMudanca = true;
      continue;
    }

    const { error } = await supabase.from(tabela).insert(parsed.data);
    if (error) {
      falhar([`Linha ${linha.excelRow}: ${await recusaAoGravar(supabase, cfg.slug, parsed.data, error)}`]);
      continue;
    }
    if (naturalKey) naturaisImportados.add(naturalKey);
    resumo.inseridos += 1;
    houveMudanca = true;
  }

  if (houveMudanca) revalidarDependentes(cfg.slug);
  return resumo;
}

/**
 * Importa a planilha de cadastros. Só adiciona e atualiza: nunca exclui
 * registros; em registros existentes, células vazias e colunas ausentes
 * mantêm o valor atual. Abas ausentes são ignoradas.
 */
export async function importarCadastrosWorkbook(
  _prev: ImportCadastrosState,
  formData: FormData,
): Promise<ImportCadastrosState> {
  const file = formData.get("arquivo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Selecione uma planilha do Excel (.xlsx) para importar." };
  }

  const conteudo = await file.arrayBuffer();
  const tipo = tipoArquivoPlanilha(new Uint8Array(conteudo.slice(0, 512)));
  if (tipo !== "xlsx") return { ok: false, message: MENSAGEM_ARQUIVO[tipo] };

  let planilha: Awaited<ReturnType<typeof carregarPlanilha>>;
  try {
    planilha = await carregarPlanilha(conteudo);
  } catch (error) {
    const detalhe = error instanceof Error ? error.message : String(error);
    await registrarErro({
      origem: "servidor",
      mensagem: `Importação de cadastros: arquivo não pôde ser aberto (${file.name})`,
      rota: "/cadastros",
      detalhe,
    });
    return {
      ok: false,
      message: `Não foi possível abrir o arquivo "${file.name}" como planilha do Excel (${detalhe.slice(0, 160)}). Se ele estiver protegido por senha ou com rótulo de confidencialidade, salve uma cópia sem proteção como "Pasta de Trabalho do Excel (*.xlsx)" e importe essa cópia.`,
    };
  }
  if (planilha.leitor === "reserva") {
    // O leitor principal falhou; os valores vieram do leitor simples. Fica
    // registrado para sabermos que tipo de arquivo o ExcelJS não aceita, como
    // aviso: a importação deu certo para a pessoa.
    await registrarErro({
      origem: "servidor",
      situacao: "aviso",
      mensagem: `Importação de cadastros: leitor de reserva usado (${file.name})`,
      rota: "/cadastros",
      detalhe: planilha.falhaPrincipal ?? null,
    });
  }
  const { workbook } = planilha;
  const arquivoHash = hashConteudo(conteudo);

  const configs = getCadastrosParaImportacao();
  const abas = localizarAbasCadastro(workbook, configs);
  if (abas.length === 0) {
    return { ok: false, message: mensagemSemAbaReconhecida(workbook, configs) };
  }

  const resumo: ImportCadastroResumo[] = [];
  for (const { cfg, sheet, linhaCabecalho, pelo } of abas) {
    let item: ImportCadastroResumo;
    try {
      item = await importarCadastro(cfg, sheet, arquivoHash, linhaCabecalho);
    } catch (error) {
      // Uma aba com problema não derruba as outras nem esconde a causa.
      const detalhe = error instanceof Error ? error.message : String(error);
      await registrarErro({
        origem: "servidor",
        mensagem: `Importação de cadastros: falha na aba "${sheet.name}" (${cfg.titulo})`,
        rota: "/cadastros",
        detalhe: error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : detalhe,
      });
      item = {
        aba: cfg.titulo,
        inseridos: 0,
        atualizados: 0,
        inalterados: 0,
        ignorados: 0,
        erros: [`A aba "${sheet.name}" não pôde ser importada: ${detalhe.slice(0, 200)}`],
        avisos: [],
      };
    }
    if (planilha.leitor === "reserva") {
      item.avisos.unshift("Planilha lida só pelos valores das células (fórmulas, cores e imagens foram ignoradas).");
    }
    if (pelo === "cabecalho") {
      item.avisos.unshift(`A aba "${sheet.name}" foi importada como ${cfg.titulo} pelos nomes das colunas.`);
    }
    if (linhaCabecalho > 1) {
      item.avisos.unshift(`Cabeçalho encontrado na linha ${linhaCabecalho} da aba "${sheet.name}".`);
    }
    resumo.push(item);
  }

  const soma = (campo: "inseridos" | "atualizados" | "inalterados" | "ignorados") =>
    resumo.reduce((acc, item) => acc + item[campo], 0);
  const totalErros = resumo.reduce((acc, item) => acc + item.erros.length, 0);
  const partes = [
    quantos(soma("inseridos"), "inserido"),
    quantos(soma("atualizados"), "atualizado"),
    `${soma("inalterados")} sem alteração`,
  ];
  if (soma("ignorados") > 0) partes.push(quantos(soma("ignorados"), "linha com erro não importada", "linhas com erro não importadas"));

  return {
    ok: totalErros === 0,
    message: `${totalErros === 0 ? "Importação concluída" : "Importação concluída com erros"}: ${partes.join(", ")}. Nada foi excluído; células vazias mantêm o valor atual.`,
    resumo,
  };
}

