/**
 * Cadastro patrimonial dos bens (0200, pedido do Antonio de 29/12/2026).
 *
 * Um bem é uma linha de `equipamento_unidades`: o aparelho do laboratório, que
 * também está no catálogo de equipamentos, ou qualquer outro bem (veículo,
 * móvel, computador), que só tem nome. Este arquivo tem os campos da planilha
 * padrão, a padronização do proprietário e as regras da ficha; a tela, a
 * importação e a exportação usam as mesmas funções. Sem Supabase nem Excel.
 */
import { normalizarBusca } from "@/lib/busca";

export type RegimeUso = "proprio_atgc" | "comodato" | "terceiro" | "outro";

/** As mesmas opções do Patrimônio do Prumo. */
export const REGIMES_USO: readonly { valor: RegimeUso; rotulo: string }[] = [
  { valor: "proprio_atgc", rotulo: "Próprio da ATGC" },
  { valor: "comodato", rotulo: "Comodato" },
  { valor: "terceiro", rotulo: "De terceiro" },
  { valor: "outro", rotulo: "Outro" },
];

export function rotuloRegime(valor: string | null | undefined): string | null {
  return REGIMES_USO.find((regime) => regime.valor === valor)?.rotulo ?? null;
}

/** Sugestões de tipo; o campo aceita outro texto. */
export const TIPOS_BEM = [
  "Equipamento de laboratório",
  "Equipamento de campo",
  "Informática",
  "Veículo",
  "Embarcação",
  "Mobiliário",
  "Ferramenta",
  "Eletrônico",
] as const;

/** Situação de uso da unidade (0052), a mesma da manutenção e das reservas. */
export const SITUACOES_BEM = [
  { valor: "operacional", rotulo: "Operacional" },
  { valor: "em_manutencao", rotulo: "Em manutenção" },
  { valor: "calibracao_pendente", rotulo: "Calibração pendente" },
  { valor: "calibracao_vencida", rotulo: "Calibração vencida" },
  { valor: "reservado", rotulo: "Reservado" },
  { valor: "inativo", rotulo: "Inativo" },
  { valor: "descartado", rotulo: "Descartado" },
] as const;

export function rotuloSituacao(status: string, ativo = true): string {
  const valor = ativo || status === "descartado" ? status : "inativo";
  return SITUACOES_BEM.find((situacao) => situacao.valor === valor)?.rotulo ?? valor;
}

/** Donos com grafia única. Qualquer outro é o nome da instituição (ou da pessoa). */
export const PROPRIETARIOS_PADRAO = ["ATGC", "UFPR"] as const;

export type ChaveCampoBem =
  | "codigo_patrimonio"
  | "bem"
  | "patrimonio_de"
  | "regime_uso"
  | "tipo_bem"
  | "responsavel_guarda"
  | "origem_recursos"
  | "data_aquisicao"
  | "nota_fiscal_aquisicao"
  | "projeto"
  | "local_uso"
  | "inicio_uso"
  | "custo_aquisicao"
  | "garantia_ate"
  | "vida_util_meses"
  | "valor_residual"
  | "evidencia";

export type CampoBem = {
  chave: ChaveCampoBem;
  rotulo: string;
  obrigatorio: boolean;
  tipo: "texto" | "data" | "valor" | "inteiro" | "lista";
  max?: number;
  /** o que escrever; vai para a planilha e para a ajuda */
  dica: string;
  exemplo: string;
};

/** Os 17 campos, na ordem da planilha padrão. */
export const CAMPOS_BEM: readonly CampoBem[] = [
  { chave: "codigo_patrimonio", rotulo: "Código patrimonial", obrigatorio: true, tipo: "texto", max: 80, dica: "Número da plaqueta. Não se repete.", exemplo: "PAT-0001" },
  { chave: "bem", rotulo: "Bem (descrição)", obrigatorio: true, tipo: "texto", max: 300, dica: "Nome do bem. Igual ao do catálogo de equipamentos, os dois ficam ligados.", exemplo: "Centrífuga refrigerada" },
  { chave: "patrimonio_de", rotulo: "Proprietário", obrigatorio: true, tipo: "lista", max: 120, dica: "ATGC, UFPR ou o nome da outra instituição.", exemplo: "UFPR" },
  { chave: "regime_uso", rotulo: "Regime de uso", obrigatorio: false, tipo: "lista", dica: "Próprio da ATGC, Comodato, De terceiro ou Outro.", exemplo: "Comodato" },
  { chave: "tipo_bem", rotulo: "Tipo do bem", obrigatorio: false, tipo: "lista", max: 120, dica: "Por exemplo: Equipamento de laboratório, Informática, Veículo.", exemplo: "Equipamento de laboratório" },
  { chave: "responsavel_guarda", rotulo: "Responsável pela guarda", obrigatorio: false, tipo: "lista", max: 200, dica: "Pessoa que responde pelo bem.", exemplo: "Nome da pessoa" },
  { chave: "origem_recursos", rotulo: "Origem dos recursos", obrigatorio: false, tipo: "texto", max: 200, dica: "De onde veio o dinheiro da compra.", exemplo: "Recursos próprios" },
  { chave: "data_aquisicao", rotulo: "Data de aquisição", obrigatorio: false, tipo: "data", dica: "dd/mm/aaaa.", exemplo: "15/03/2024" },
  { chave: "nota_fiscal_aquisicao", rotulo: "Nota fiscal de aquisição", obrigatorio: false, tipo: "texto", max: 120, dica: "Número da nota.", exemplo: "12345" },
  { chave: "projeto", rotulo: "Projeto", obrigatorio: true, tipo: "lista", dica: "Projeto cadastrado no Kontrol em que o bem é usado.", exemplo: "Nome do projeto" },
  { chave: "local_uso", rotulo: "Local de uso", obrigatorio: true, tipo: "lista", max: 200, dica: "Um dos Locais do Kontrol ou outro lugar, por extenso.", exemplo: "Laboratório de genética" },
  { chave: "inicio_uso", rotulo: "Início do uso", obrigatorio: true, tipo: "data", dica: "dd/mm/aaaa.", exemplo: "01/04/2024" },
  { chave: "custo_aquisicao", rotulo: "Valor de referência (R$)", obrigatorio: false, tipo: "valor", dica: "Valor do bem, em reais.", exemplo: "25.000,00" },
  { chave: "garantia_ate", rotulo: "Garantia até", obrigatorio: false, tipo: "data", dica: "Último dia da garantia, dd/mm/aaaa.", exemplo: "15/03/2026" },
  { chave: "vida_util_meses", rotulo: "Vida útil em meses", obrigatorio: false, tipo: "inteiro", dica: "Número inteiro, de 1 a 1200.", exemplo: "120" },
  { chave: "valor_residual", rotulo: "Valor residual (R$)", obrigatorio: false, tipo: "valor", dica: "Quanto o bem deve valer no fim da vida útil.", exemplo: "2.500,00" },
  { chave: "evidencia", rotulo: "Evidência ou protocolo", obrigatorio: true, tipo: "texto", max: 500, dica: "Documento, termo ou protocolo que comprova o bem.", exemplo: "Termo de responsabilidade 12/2024" },
];

/** Linha de `v_patrimonio_bens` (0200): um nome por campo, já com projeto e local por extenso. */
export type BemPatrimonial = {
  id: number;
  codigo_patrimonio: string | null;
  bem: string | null;
  proprietario: string | null;
  proprietario_tipo: "atgc" | "ufpr" | "outra" | null;
  regime_uso: string | null;
  tipo_bem: string | null;
  responsavel_guarda: string | null;
  origem_recursos: string | null;
  data_aquisicao: string | null;
  nota_fiscal_aquisicao: string | null;
  projeto_id: number | null;
  projeto: string | null;
  local_id: number | null;
  local_uso: string | null;
  inicio_uso: string | null;
  valor_referencia: number | string | null;
  garantia_ate: string | null;
  vida_util_meses: number | null;
  valor_residual: number | string | null;
  evidencia: string | null;
  equipamento_id: number | null;
  numero_serie: string | null;
  fabricante: string | null;
  modelo: string | null;
  status_operacional: string;
  ativo: boolean;
  observacoes: string | null;
  cadastro_completo: boolean;
};

export const COLUNAS_BEM =
  "id, codigo_patrimonio, bem, proprietario, proprietario_tipo, regime_uso, tipo_bem, responsavel_guarda, origem_recursos, data_aquisicao, nota_fiscal_aquisicao, projeto_id, projeto, local_id, local_uso, inicio_uso, valor_referencia, garantia_ate, vida_util_meses, valor_residual, evidencia, equipamento_id, numero_serie, fabricante, modelo, status_operacional, ativo, observacoes, cadastro_completo";

/** Valores da ficha, já convertidos e com projeto e local resolvidos. */
export type FichaBem = {
  codigo_patrimonio: string | null;
  bem: string | null;
  patrimonio_de: string | null;
  regime_uso: RegimeUso | null;
  tipo_bem: string | null;
  responsavel_guarda: string | null;
  origem_recursos: string | null;
  data_aquisicao: string | null;
  nota_fiscal_aquisicao: string | null;
  projeto_id: number | null;
  /** local cadastrado; quando existe, `local_uso` guarda só o nome dele */
  local_id: number | null;
  local_uso: string | null;
  inicio_uso: string | null;
  custo_aquisicao: number | null;
  garantia_ate: string | null;
  vida_util_meses: number | null;
  valor_residual: number | null;
  evidencia: string | null;
  numero_serie: string | null;
  fabricante: string | null;
  modelo: string | null;
};

export type Nomeado = { id: number; nome: string };

/** O que já existe no Kontrol e a ficha pode usar. */
export type CatalogosBem = {
  projetos: readonly Nomeado[];
  locais: readonly Nomeado[];
  equipamentos: readonly Nomeado[];
  /** proprietários já escritos em outros bens, para repetir a mesma grafia */
  proprietarios: readonly string[];
};

// ---- textos -----------------------------------------------------------------

export function textoLimpo(valor: unknown): string {
  return String(valor ?? "").replace(/\s+/g, " ").trim();
}

/** Comparação de nomes: sem acento, sem maiúscula, sem pontuação e sem espaço sobrando. */
export function chaveNome(valor: unknown): string {
  return normalizarBusca(textoLimpo(valor))
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** O código patrimonial é o mesmo com maiúscula ou minúscula. */
export function chaveCodigo(valor: unknown): string {
  return textoLimpo(valor).toLowerCase();
}

/** "PAT-0001", "pat 1" e "PAT1" são parecidos: só letras e números, sem zero à esquerda. */
export function chaveCodigoParecido(valor: unknown): string {
  return normalizarBusca(valor)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b([a-z]*)0+(?=\d)/g, "$1")
    .replace(/\s+/g, "");
}

function numero(valor: unknown): number | null {
  if (valor == null || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

// ---- proprietário -----------------------------------------------------------

const GRAFIAS_PADRAO: Record<string, (typeof PROPRIETARIOS_PADRAO)[number]> = {
  atgc: "ATGC",
  "atgc genetica ambiental": "ATGC",
  "atgc genetica ambiental ltda": "ATGC",
  ufpr: "UFPR",
  "universidade federal do parana": "UFPR",
  "universidade federal do parana ufpr": "UFPR",
  "ufpr universidade federal do parana": "UFPR",
};

/** Dizem que é de outro, mas não de quem. */
const SEM_NOME = new Set(["outra", "outras", "outro", "outros", "outra instituicao", "outras instituicoes", "terceiro", "terceiros", "de terceiro"]);

export type ProprietarioPadronizado = { valor: string | null; erro?: string; aviso?: string };

/**
 * Uma grafia por dono: "atgc genética ambiental ltda" vira ATGC, "Universidade
 * Federal do Paraná" vira UFPR e o nome de outra instituição repete a grafia
 * que já está em uso.
 */
export function padronizarProprietario(valor: unknown, emUso: readonly string[] = []): ProprietarioPadronizado {
  const texto = textoLimpo(valor);
  if (!texto) return { valor: null };
  const chave = chaveNome(texto);
  const padrao = GRAFIAS_PADRAO[chave];
  if (padrao) return { valor: padrao };
  if (!chave || SEM_NOME.has(chave)) {
    return { valor: null, erro: "escreva o nome da instituição dona do bem, em vez de “outra”" };
  }
  const igual = emUso.find((nome) => chaveNome(nome) === chave);
  const final = igual ? textoLimpo(igual) : texto;
  const palavras = chave.split(" ");
  const parecido = palavras.includes("ufpr") ? "UFPR" : palavras.includes("atgc") ? "ATGC" : null;
  return parecido
    ? { valor: final, aviso: `“${final}” fica como outra instituição. Se o dono é a ${parecido}, escreva só ${parecido}` }
    : { valor: final };
}

export type TipoProprietario = "atgc" | "ufpr" | "outra";

export function tipoProprietario(valor: string | null | undefined): TipoProprietario | null {
  const texto = textoLimpo(valor).toUpperCase();
  if (!texto) return null;
  if (texto === "ATGC") return "atgc";
  return texto === "UFPR" ? "ufpr" : "outra";
}

// ---- regime, projeto, local e catálogo --------------------------------------

const REGIME_POR_CHAVE: Record<string, RegimeUso> = {
  "proprio da atgc": "proprio_atgc",
  "proprio atgc": "proprio_atgc",
  proprio: "proprio_atgc",
  comodato: "comodato",
  "de terceiro": "terceiro",
  "de terceiros": "terceiro",
  terceiro: "terceiro",
  terceiros: "terceiro",
  outro: "outro",
  outros: "outro",
};

export function resolverRegime(valor: unknown): { regime: RegimeUso | null; erro?: string } {
  const texto = textoLimpo(valor);
  if (!texto) return { regime: null };
  const direto = REGIMES_USO.find((regime) => regime.valor === texto);
  const regime = direto?.valor ?? REGIME_POR_CHAVE[chaveNome(texto)];
  return regime
    ? { regime }
    : { regime: null, erro: `“${texto}” não é uma opção. Use ${REGIMES_USO.map((item) => item.rotulo).join(", ")}` };
}

/** Rótulo de cada projeto; nome repetido ganha o número, para dar para escolher. */
export function rotulosPorId(itens: readonly Nomeado[]): Map<number, string> {
  const vezes = new Map<string, number>();
  for (const item of itens) vezes.set(chaveNome(item.nome), (vezes.get(chaveNome(item.nome)) ?? 0) + 1);
  return new Map(
    itens.map((item) => [
      item.id,
      (vezes.get(chaveNome(item.nome)) ?? 0) > 1 ? `${textoLimpo(item.nome)} (nº ${item.id})` : textoLimpo(item.nome),
    ]),
  );
}

export function resolverProjeto(valor: unknown, projetos: readonly Nomeado[]): { projeto_id: number | null; erro?: string } {
  const texto = textoLimpo(valor);
  if (!texto) return { projeto_id: null };
  const chave = chaveNome(texto);
  const rotulos = rotulosPorId(projetos);
  const peloRotulo = projetos.filter((projeto) => chaveNome(rotulos.get(projeto.id)) === chave);
  if (peloRotulo.length === 1) return { projeto_id: peloRotulo[0].id };
  const peloNome = projetos.filter((projeto) => chaveNome(projeto.nome) === chave);
  if (peloNome.length === 1) return { projeto_id: peloNome[0].id };
  if (peloNome.length > 1) {
    return { projeto_id: null, erro: `há ${peloNome.length} projetos com o nome “${texto}”. Use um destes: ${peloNome.map((projeto) => rotulos.get(projeto.id)).join("; ")}` };
  }
  const proximo = chave.length >= 4
    ? projetos.find((projeto) => chaveNome(projeto.nome).includes(chave) || (chaveNome(projeto.nome).length >= 4 && chave.includes(chaveNome(projeto.nome))))
    : undefined;
  return {
    projeto_id: null,
    erro: `“${texto}” não está nos projetos do Kontrol${proximo ? `. Seria “${rotulos.get(proximo.id)}”?` : ""}`,
  };
}

/** Local cadastrado quando o nome bate com um só; senão, o texto como veio. */
export function resolverLocal(valor: unknown, locais: readonly Nomeado[]): { local_id: number | null; local_uso: string | null } {
  const texto = textoLimpo(valor);
  if (!texto) return { local_id: null, local_uso: null };
  const iguais = locais.filter((local) => chaveNome(local.nome) === chaveNome(texto));
  return iguais.length === 1
    ? { local_id: iguais[0].id, local_uso: textoLimpo(iguais[0].nome) }
    : { local_id: null, local_uso: texto };
}

/** Equipamento do catálogo com o mesmo nome do bem, quando é um só. */
export function resolverEquipamento(bem: unknown, equipamentos: readonly Nomeado[]): number | null {
  const chave = chaveNome(bem);
  if (!chave) return null;
  const iguais = equipamentos.filter((equipamento) => chaveNome(equipamento.nome) === chave);
  return iguais.length === 1 ? iguais[0].id : null;
}

// ---- ficha ------------------------------------------------------------------

/** Patrimônio do Prumo. O fim do endereço pede a atualização na chegada. */
export const PRUMO_PATRIMONIO = "https://prumo-atgc.vercel.app/#financeiro/patrimonio/atualizar";

export const FICHA_VAZIA: FichaBem = {
  codigo_patrimonio: null,
  bem: null,
  patrimonio_de: null,
  regime_uso: null,
  tipo_bem: null,
  responsavel_guarda: null,
  origem_recursos: null,
  data_aquisicao: null,
  nota_fiscal_aquisicao: null,
  projeto_id: null,
  local_id: null,
  local_uso: null,
  inicio_uso: null,
  custo_aquisicao: null,
  garantia_ate: null,
  vida_util_meses: null,
  valor_residual: null,
  evidencia: null,
  numero_serie: null,
  fabricante: null,
  modelo: null,
};

/** Ficha do bem que já está no Kontrol. */
export function fichaDoBem(bem: BemPatrimonial): FichaBem {
  const regime = REGIMES_USO.find((item) => item.valor === bem.regime_uso)?.valor ?? null;
  const texto = (valor: string | null) => textoLimpo(valor) || null;
  return {
    codigo_patrimonio: texto(bem.codigo_patrimonio),
    bem: texto(bem.bem),
    patrimonio_de: texto(bem.proprietario),
    regime_uso: regime,
    tipo_bem: texto(bem.tipo_bem),
    responsavel_guarda: texto(bem.responsavel_guarda),
    origem_recursos: texto(bem.origem_recursos),
    data_aquisicao: bem.data_aquisicao ?? null,
    nota_fiscal_aquisicao: texto(bem.nota_fiscal_aquisicao),
    projeto_id: bem.projeto_id == null ? null : Number(bem.projeto_id),
    local_id: bem.local_id == null ? null : Number(bem.local_id),
    local_uso: texto(bem.local_uso),
    inicio_uso: bem.inicio_uso ?? null,
    custo_aquisicao: numero(bem.valor_referencia),
    garantia_ate: bem.garantia_ate ?? null,
    vida_util_meses: numero(bem.vida_util_meses),
    valor_residual: numero(bem.valor_residual),
    evidencia: texto(bem.evidencia),
    numero_serie: texto(bem.numero_serie),
    fabricante: texto(bem.fabricante),
    modelo: texto(bem.modelo),
  };
}

function valorDoCampo(ficha: FichaBem, chave: ChaveCampoBem): unknown {
  if (chave === "projeto") return ficha.projeto_id;
  return ficha[chave];
}

/** Campos obrigatórios da planilha padrão que a ficha ainda não tem. */
export function camposFaltantes(ficha: FichaBem): CampoBem[] {
  return CAMPOS_BEM.filter((campo) => campo.obrigatorio && (valorDoCampo(ficha, campo.chave) ?? "") === "");
}

export type ErroCampo = { campo: ChaveCampoBem; mensagem: string };

/** Valor máximo de numeric(12,2). */
const VALOR_MAXIMO = 9_999_999_999.99;

/**
 * Confere a ficha. No bem novo todos os campos obrigatórios precisam estar
 * preenchidos. No que já estava incompleto (cadastrado antes da planilha
 * padrão) dá para completar aos poucos: só não se apaga um obrigatório que já
 * tinha valor. O que ainda falta volta em `faltam`.
 *
 * `semProjeto`: na importação, o bem novo pode entrar com o projeto a definir. A
 * pessoa escolhe depois na lista de projetos, aqui ou no Prumo.
 */
export function validarFicha(
  ficha: FichaBem,
  { hoje, anterior = null, semProjeto = false }: { hoje: string; anterior?: FichaBem | null; semProjeto?: boolean },
): { erros: ErroCampo[]; avisos: string[]; faltam: CampoBem[] } {
  const erros: ErroCampo[] = [];
  const avisos: string[] = [];
  const faltam = camposFaltantes(ficha);
  const jaFaltavam = new Set(anterior ? camposFaltantes(anterior).map((campo) => campo.chave) : []);
  if (semProjeto && !anterior) jaFaltavam.add("projeto");
  for (const campo of faltam) {
    if (!jaFaltavam.has(campo.chave)) erros.push({ campo: campo.chave, mensagem: "campo obrigatório" });
  }
  // sem nome não há bem, mesmo no cadastro antigo
  if (!ficha.bem && !erros.some((erro) => erro.campo === "bem")) erros.push({ campo: "bem", mensagem: "campo obrigatório" });

  for (const campo of CAMPOS_BEM) {
    const valor = valorDoCampo(ficha, campo.chave);
    if (campo.max && typeof valor === "string" && valor.length > campo.max) {
      erros.push({ campo: campo.chave, mensagem: `mais de ${campo.max} caracteres` });
    }
    if (campo.tipo === "data" && typeof valor === "string" && (valor < "1900-01-01" || valor > "2200-12-31")) {
      erros.push({ campo: campo.chave, mensagem: "data fora do possível" });
    }
    if (campo.tipo === "valor" && typeof valor === "number" && (valor < 0 || valor > VALOR_MAXIMO)) {
      erros.push({ campo: campo.chave, mensagem: valor < 0 ? "não pode ser negativo" : "valor alto demais" });
    }
  }
  if (ficha.data_aquisicao && ficha.data_aquisicao > hoje) erros.push({ campo: "data_aquisicao", mensagem: "não pode ser no futuro" });
  if (ficha.inicio_uso && ficha.inicio_uso > hoje) erros.push({ campo: "inicio_uso", mensagem: "não pode ser no futuro" });
  if (ficha.inicio_uso && ficha.data_aquisicao && ficha.inicio_uso < ficha.data_aquisicao) {
    erros.push({ campo: "inicio_uso", mensagem: "não pode ser antes da data de aquisição" });
  }
  if (ficha.garantia_ate && ficha.data_aquisicao && ficha.garantia_ate < ficha.data_aquisicao) {
    erros.push({ campo: "garantia_ate", mensagem: "não pode ser antes da data de aquisição" });
  }
  if (ficha.vida_util_meses != null && (!Number.isInteger(ficha.vida_util_meses) || ficha.vida_util_meses < 1 || ficha.vida_util_meses > 1200)) {
    erros.push({ campo: "vida_util_meses", mensagem: "use um número inteiro de 1 a 1200" });
  }
  if (ficha.valor_residual != null && ficha.custo_aquisicao != null && ficha.valor_residual > ficha.custo_aquisicao) {
    erros.push({ campo: "valor_residual", mensagem: "não pode ser maior que o valor de referência" });
  }

  const dono = tipoProprietario(ficha.patrimonio_de);
  if (ficha.regime_uso === "proprio_atgc" && dono && dono !== "atgc") {
    avisos.push(`o regime é “Próprio da ATGC”, mas o proprietário é ${ficha.patrimonio_de}`);
  }
  if ((ficha.regime_uso === "comodato" || ficha.regime_uso === "terceiro") && dono === "atgc") {
    avisos.push(`o regime é “${rotuloRegime(ficha.regime_uso)}”, mas o proprietário é a ATGC`);
  }
  return { erros, avisos, faltam };
}

// ---- duplicidade ------------------------------------------------------------

export type BemComparavel = Pick<
  BemPatrimonial,
  "id" | "codigo_patrimonio" | "bem" | "numero_serie" | "nota_fiscal_aquisicao"
>;

export function nomeDoBem(bem: Pick<BemPatrimonial, "id" | "codigo_patrimonio" | "bem">): string {
  const nome = textoLimpo(bem.bem) || `Bem #${bem.id}`;
  return bem.codigo_patrimonio ? `${textoLimpo(bem.codigo_patrimonio)} (${nome})` : `${nome}, #${bem.id}`;
}

/** Índices dos bens já cadastrados, para procurar repetidos sem varrer a base a cada linha. */
export function indiceDuplicidade(existentes: readonly BemComparavel[]) {
  const porCodigo = new Map<string, BemComparavel>();
  const porParecido = new Map<string, BemComparavel[]>();
  const porSerie = new Map<string, BemComparavel[]>();
  const porNota = new Map<string, BemComparavel[]>();
  const juntar = (mapa: Map<string, BemComparavel[]>, chave: string, bem: BemComparavel) =>
    mapa.set(chave, [...(mapa.get(chave) ?? []), bem]);
  for (const bem of existentes) {
    if (chaveCodigo(bem.codigo_patrimonio)) {
      porCodigo.set(chaveCodigo(bem.codigo_patrimonio), bem);
      juntar(porParecido, chaveCodigoParecido(bem.codigo_patrimonio), bem);
    }
    if (chaveSerie(bem.numero_serie)) juntar(porSerie, chaveSerie(bem.numero_serie), bem);
    if (chaveNota(bem)) juntar(porNota, chaveNota(bem), bem);
  }
  return { porCodigo, porParecido, porSerie, porNota };
}

export type IndiceDuplicidade = ReturnType<typeof indiceDuplicidade>;

function chaveSerie(valor: unknown): string {
  const chave = chaveNome(valor).replace(/ /g, "");
  // "s n", "0" e afins não identificam um aparelho
  return chave.length >= 4 ? chave : "";
}

function chaveNota(bem: { bem: string | null; nota_fiscal_aquisicao: string | null }): string {
  const nota = chaveCodigoParecido(bem.nota_fiscal_aquisicao);
  const nome = chaveNome(bem.bem);
  return nota && nome ? `${nome}|${nota}` : "";
}

/** Bem que já usa o código patrimonial (a repetição é erro, não aviso). */
export function donoDoCodigo(codigo: string | null, indice: IndiceDuplicidade, proprioId?: number | null): BemComparavel | null {
  const achado = codigo ? indice.porCodigo.get(chaveCodigo(codigo)) : undefined;
  return achado && achado.id !== proprioId ? achado : null;
}

/** Possíveis repetições que não dão certeza: código parecido, mesma série, mesmo bem na mesma nota. */
export function duplicidadesPossiveis(ficha: FichaBem, indice: IndiceDuplicidade, proprioId?: number | null): string[] {
  const avisos: string[] = [];
  const outros = (lista: BemComparavel[] | undefined) => (lista ?? []).filter((bem) => bem.id !== proprioId);
  const listar = (lista: BemComparavel[]) =>
    `${lista.slice(0, 3).map(nomeDoBem).join("; ")}${lista.length > 3 ? ` e mais ${lista.length - 3}` : ""}`;

  if (ficha.codigo_patrimonio) {
    const parecidos = outros(indice.porParecido.get(chaveCodigoParecido(ficha.codigo_patrimonio)))
      .filter((bem) => chaveCodigo(bem.codigo_patrimonio) !== chaveCodigo(ficha.codigo_patrimonio));
    if (parecidos.length > 0) avisos.push(`código ${ficha.codigo_patrimonio} parecido com ${listar(parecidos)}`);
  }
  const mesmaSerie = chaveSerie(ficha.numero_serie) ? outros(indice.porSerie.get(chaveSerie(ficha.numero_serie))) : [];
  if (mesmaSerie.length > 0) avisos.push(`mesmo número de série de ${listar(mesmaSerie)}`);
  const mesmaNota = chaveNota(ficha) ? outros(indice.porNota.get(chaveNota(ficha))) : [];
  if (mesmaNota.length > 0) avisos.push(`mesmo bem na mesma nota fiscal de ${listar(mesmaNota)}`);
  return avisos;
}

// ---- gravação ---------------------------------------------------------------

/** Colunas de `equipamento_unidades`. O nome igual ao do catálogo não é copiado. */
export function linhaDoBanco(ficha: FichaBem, equipamento: Nomeado | null) {
  const nomeDoCatalogo = equipamento != null && chaveNome(equipamento.nome) === chaveNome(ficha.bem);
  return {
    equipamento_id: equipamento?.id ?? null,
    descricao: nomeDoCatalogo ? null : ficha.bem,
    codigo_patrimonio: ficha.codigo_patrimonio,
    patrimonio_de: ficha.patrimonio_de,
    regime_uso: ficha.regime_uso,
    tipo_bem: ficha.tipo_bem,
    responsavel_guarda: ficha.responsavel_guarda,
    origem_recursos: ficha.origem_recursos,
    data_aquisicao: ficha.data_aquisicao,
    nota_fiscal_aquisicao: ficha.nota_fiscal_aquisicao,
    projeto_id: ficha.projeto_id,
    local_id: ficha.local_id,
    local_uso: ficha.local_id == null ? ficha.local_uso : null,
    inicio_uso: ficha.inicio_uso,
    custo_aquisicao: ficha.custo_aquisicao,
    garantia_ate: ficha.garantia_ate,
    vida_util_meses: ficha.vida_util_meses,
    valor_residual: ficha.valor_residual,
    evidencia: ficha.evidencia,
    numero_serie: ficha.numero_serie,
    fabricante: ficha.fabricante,
    modelo: ficha.modelo,
  };
}

export type LinhaBemBanco = ReturnType<typeof linhaDoBanco>;

// ---- filtros da lista e da exportação ---------------------------------------

export type FiltrosBens = {
  q?: string;
  proprietario?: string;
  projeto?: string;
  local?: string;
  guarda?: string;
  cadastro?: string;
};

/** Valor dos filtros para "não preenchido" e, no proprietário, "qualquer outra instituição". */
export const FILTRO_VAZIO = "_sem";
export const FILTRO_OUTRAS = "_outras";

export function lerFiltrosBens(params: Record<string, string | string[] | undefined>): FiltrosBens {
  const filtros: FiltrosBens = {};
  for (const chave of ["q", "proprietario", "projeto", "local", "guarda", "cadastro"] as const) {
    const bruto = params[chave];
    const valor = textoLimpo(Array.isArray(bruto) ? bruto[0] : bruto).slice(0, 200);
    if (valor) filtros[chave] = valor;
  }
  return filtros;
}

function casaTexto(valor: string | null, filtro: string | undefined): boolean {
  if (!filtro) return true;
  return filtro === FILTRO_VAZIO ? !textoLimpo(valor) : chaveNome(valor) === chaveNome(filtro);
}

export function filtrarBens<T extends BemPatrimonial>(bens: readonly T[], filtros: FiltrosBens): T[] {
  const palavras = normalizarBusca(filtros.q).split(/\s+/).filter(Boolean);
  return bens.filter((bem) => {
    if (palavras.length > 0) {
      const alvo = normalizarBusca(
        [bem.codigo_patrimonio, bem.bem, bem.proprietario, bem.tipo_bem, bem.responsavel_guarda, bem.projeto, bem.local_uso, bem.numero_serie, bem.fabricante, bem.modelo, bem.nota_fiscal_aquisicao, bem.evidencia, `#${bem.id}`]
          .filter(Boolean)
          .join(" "),
      );
      if (!palavras.every((palavra) => alvo.includes(palavra))) return false;
    }
    if (filtros.proprietario === FILTRO_OUTRAS) {
      if (bem.proprietario_tipo !== "outra") return false;
    } else if (!casaTexto(bem.proprietario, filtros.proprietario)) return false;
    if (filtros.projeto) {
      if (filtros.projeto === FILTRO_VAZIO ? bem.projeto_id != null : String(bem.projeto_id ?? "") !== filtros.projeto) return false;
    }
    if (!casaTexto(bem.local_uso, filtros.local)) return false;
    if (!casaTexto(bem.responsavel_guarda, filtros.guarda)) return false;
    if (filtros.cadastro === "completo" && !bem.cadastro_completo) return false;
    if (filtros.cadastro === "incompleto" && bem.cadastro_completo) return false;
    return true;
  });
}

/** Valores em uso num campo, um por grafia, em ordem alfabética. */
export function valoresEmUso(valores: readonly (string | null | undefined)[]): string[] {
  const porChave = new Map<string, string>();
  for (const valor of valores) {
    const texto = textoLimpo(valor);
    if (texto && !porChave.has(chaveNome(texto))) porChave.set(chaveNome(texto), texto);
  }
  return [...porChave.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
}

export type ResumoBens = { total: number; atgc: number; ufpr: number; outras: number; semDono: number; incompletos: number; valor: number };

export function resumirBens(bens: readonly BemPatrimonial[]): ResumoBens {
  const resumo: ResumoBens = { total: bens.length, atgc: 0, ufpr: 0, outras: 0, semDono: 0, incompletos: 0, valor: 0 };
  for (const bem of bens) {
    if (bem.proprietario_tipo === "atgc") resumo.atgc += 1;
    else if (bem.proprietario_tipo === "ufpr") resumo.ufpr += 1;
    else if (bem.proprietario_tipo === "outra") resumo.outras += 1;
    else resumo.semDono += 1;
    if (!bem.cadastro_completo) resumo.incompletos += 1;
    resumo.valor += numero(bem.valor_referencia) ?? 0;
  }
  return resumo;
}
