"use server";

import { revalidatePath } from "next/cache";

import { pode } from "@/lib/auth/permissao-efetiva";
import { hashConteudo, MENSAGEM_ARQUIVO, tipoArquivoPlanilha } from "@/lib/cadastros/importacao";
import { carregarPlanilha } from "@/lib/cadastros/leitura-planilha";
import { agruparMensagensPorLinha } from "@/lib/cadastros/mensagens-importacao";
import {
  CAMPOS_BEM,
  FICHA_VAZIA,
  SITUACOES_BEM,
  donoDoCodigo,
  duplicidadesPossiveis,
  fichaDoBem,
  indiceDuplicidade,
  linhaDoBanco,
  nomeDoBem,
  textoLimpo,
  validarFicha,
  type ChaveCampoBem,
  type FichaBem,
} from "@/lib/equipamentos/bens";
import { atualizarBem, atualizarBens, inserirBens, lerContextoBens } from "@/lib/equipamentos/bens-banco";
import {
  interpretarLinha,
  lerAbaBens,
  planejarImportacao,
  resumirImportacao,
  type ItemImportacao,
  type ResumoImportacao,
} from "@/lib/equipamentos/bens-importacao";
import type { EstadoAcao } from "@/lib/erros";
import { hojeIso } from "@/lib/formatters";
import { registrarErro } from "@/lib/monitoramento/erros";
import { createClientUntyped } from "@/lib/supabase/server";

const SEM_PERMISSAO = "Sua função não permite alterar equipamentos.";

function revalidar() {
  for (const rota of ["/estoque/equipamentos", "/estoque/equipamentos/tipos", "/etiquetas", "/projetos", "/"]) revalidatePath(rota);
}

export type EstadoBem = EstadoAcao & {
  /** possíveis repetições: a pessoa confere e confirma antes de gravar */
  duplicidades?: string[];
  id?: number;
};

const MAX_OBSERVACOES = 1000;

/** Cadastra um bem ou salva as mudanças de um que já existe (campo oculto `id`). */
export async function salvarBem(_prev: EstadoBem, form: FormData): Promise<EstadoBem> {
  if (!(await pode("cadastros.editar"))) return { ok: false, message: SEM_PERMISSAO };
  const idTexto = textoLimpo(form.get("id"));
  const id = /^\d+$/.test(idTexto) ? Number(idTexto) : null;
  if (idTexto && id == null) return { ok: false, message: "Bem não encontrado. Recarregue a página." };

  const supabase = await createClientUntyped();
  const { contexto, erro } = await lerContextoBens(supabase);
  if (erro) return { ok: false, message: erro };
  const atual = id == null ? null : (contexto.bens.find((bem) => Number(bem.id) === id) ?? null);
  if (id != null && !atual) return { ok: false, message: "Este bem não existe mais. Recarregue a página." };

  // o formulário usa as mesmas conversões da planilha; aqui campo vazio limpa o valor
  const celulas: Record<string, unknown> = {};
  for (const chave of [...CAMPOS_BEM.map((campo) => campo.chave), "numero_serie", "fabricante", "modelo"]) {
    celulas[chave] = textoLimpo(form.get(chave));
  }
  const lida = interpretarLinha(celulas, contexto.catalogos);
  const ficha: FichaBem = { ...FICHA_VAZIA, ...lida.valores };
  // nome de local repetido no cadastro: mantém a ligação que o bem já tinha
  if (atual && ficha.local_id == null && ficha.local_uso && ficha.local_uso === textoLimpo(atual.local_uso)) {
    ficha.local_id = atual.local_id == null ? null : Number(atual.local_id);
  }
  const anterior = atual ? fichaDoBem(atual) : null;
  const errors: Record<string, string> = {};
  for (const falha of lida.erros) errors[falha.coluna] ??= falha.mensagem;
  const conferida = validarFicha(ficha, { hoje: hojeIso(), anterior });
  for (const falha of conferida.erros) errors[falha.campo] ??= falha.mensagem;

  const equipamentoTexto = textoLimpo(form.get("equipamento_id"));
  const equipamento = equipamentoTexto ? (contexto.catalogos.equipamentos.find((item) => String(item.id) === equipamentoTexto) ?? null) : null;
  if (equipamentoTexto && !equipamento) errors.equipamento_id = "escolha um equipamento da lista";

  const indice = indiceDuplicidade(contexto.bens);
  const dono = donoDoCodigo(ficha.codigo_patrimonio, indice, id);
  if (dono) errors.codigo_patrimonio = `${ficha.codigo_patrimonio} já é o código de ${nomeDoBem(dono)}`;

  const situacao = textoLimpo(form.get("status_operacional")) || (atual?.status_operacional ?? "operacional");
  if (!SITUACOES_BEM.some((item) => item.valor === situacao)) errors.status_operacional = "escolha uma situação da lista";
  const observacoes = String(form.get("observacoes") ?? "").trim();
  if (observacoes.length > MAX_OBSERVACOES) errors.observacoes = `mais de ${MAX_OBSERVACOES} caracteres`;

  if (Object.keys(errors).length > 0) {
    const nomes = CAMPOS_BEM.filter((campo) => errors[campo.chave as ChaveCampoBem]).map((campo) => campo.rotulo);
    return { ok: false, errors, message: nomes.length > 0 ? `Confira: ${nomes.join(", ")}.` : "Confira os campos destacados." };
  }

  const duplicidades = duplicidadesPossiveis(ficha, indice, id);
  const conhecidas = new Set(anterior ? duplicidadesPossiveis(anterior, indice, id) : []);
  const novas = duplicidades.filter((aviso) => !conhecidas.has(aviso));
  if (novas.length > 0 && form.get("confirmar_duplicidade") !== "on") {
    return { ok: false, duplicidades: novas, message: "Este bem pode já estar cadastrado. Confira e confirme para salvar." };
  }

  const linha = {
    ...linhaDoBanco(ficha, equipamento),
    observacoes: observacoes || null,
    status_operacional: situacao,
    // bem que volta ao uso volta também para as listas de unidades ativas
    ativo: ["inativo", "descartado"].includes(situacao) ? (atual?.ativo ?? true) : true,
  };
  const avisos = [...lida.avisos, ...conferida.avisos];
  if (conferida.faltam.length > 0) avisos.push(`ainda falta ${conferida.faltam.map((campo) => campo.rotulo).join(", ")}`);
  const complemento = avisos.length > 0 ? ` Atenção: ${avisos.join("; ")}.` : "";
  if (id != null) {
    const falha = await atualizarBem(supabase, id, linha);
    if (falha) return { ok: false, message: `O bem não foi salvo: ${falha}` };
    revalidar();
    return { ok: true, id, message: `Bem salvo.${complemento}` };
  }
  const gravado = await inserirBens(supabase, [linha]);
  if (gravado.erro) return { ok: false, message: `O bem não foi cadastrado: ${gravado.erro}` };
  revalidar();
  return { ok: true, id: gravado.ids[0], message: `Bem cadastrado.${complemento}` };
}

export type EstadoImportacaoBens = {
  ok: boolean;
  /** "conferido" = nada foi gravado ainda */
  etapa?: "conferido" | "importado";
  message?: string;
  resumo?: ResumoImportacao;
  erros?: string[];
  avisos?: string[];
  /** bens que já estão no Kontrol e o que muda em cada um */
  repetidos?: { nome: string; linha: number; mudancas: string[] }[];
  /** confere que o arquivo gravado é o que foi conferido */
  arquivo?: string;
};

const MAX_REPETIDOS = 200;

function quantos(numero: number, um: string, varios: string) {
  return `${numero} ${numero === 1 ? um : varios}`;
}

function mensagens(itens: readonly ItemImportacao[], campo: "erros" | "avisos"): string[] {
  return agruparMensagensPorLinha(itens.flatMap((item) => item[campo])).map((grupo) => grupo.texto);
}

/**
 * Importa a planilha dos bens em duas etapas. Conferir (padrão) lê o arquivo e
 * mostra o que vai acontecer; gravar (`etapa=gravar`) confere de novo o mesmo
 * arquivo e grava o que está certo. Linha com erro nunca é gravada, e bem que já
 * está no Kontrol só muda com `atualizar_existentes`.
 */
export async function importarBens(_prev: EstadoImportacaoBens, form: FormData): Promise<EstadoImportacaoBens> {
  if (!(await pode("cadastros.editar"))) return { ok: false, message: SEM_PERMISSAO };
  const file = form.get("arquivo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Escolha a planilha preenchida (.xlsx)." };
  const conteudo = await file.arrayBuffer();
  const tipo = tipoArquivoPlanilha(new Uint8Array(conteudo.slice(0, 512)));
  if (tipo !== "xlsx") return { ok: false, message: MENSAGEM_ARQUIVO[tipo] };

  let planilha: Awaited<ReturnType<typeof carregarPlanilha>>;
  try {
    planilha = await carregarPlanilha(conteudo);
  } catch (error) {
    await registrarErro({
      origem: "servidor",
      mensagem: "Importação de bens: arquivo não pôde ser aberto",
      rota: "/estoque/equipamentos",
      detalhe: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, message: "Não foi possível abrir o arquivo. Se ele tiver senha, salve uma cópia sem senha como “Pasta de Trabalho do Excel (.xlsx)” e tente de novo." };
  }
  const aba = lerAbaBens(planilha.workbook);
  if (aba.erro) return { ok: false, message: aba.erro, avisos: aba.avisos };

  const supabase = await createClientUntyped();
  const { contexto, erro } = await lerContextoBens(supabase);
  if (erro) return { ok: false, message: erro };
  const itens = planejarImportacao(aba.linhas, contexto.bens, contexto.catalogos, hojeIso());
  const resumo = resumirImportacao(itens);
  const arquivo = hashConteudo(conteudo);
  const conferencia: EstadoImportacaoBens = {
    ok: true,
    etapa: "conferido",
    resumo,
    arquivo,
    erros: mensagens(itens, "erros"),
    avisos: [...aba.avisos, ...mensagens(itens, "avisos")],
    repetidos: itens
      .filter((item) => item.situacao === "mudanca" || item.situacao === "igual")
      .slice(0, MAX_REPETIDOS)
      .map((item) => ({ nome: item.nome, linha: item.linha, mudancas: item.mudancas ?? [] })),
  };
  if (form.get("etapa") !== "gravar") return conferencia;
  if (textoLimpo(form.get("arquivo_conferido")) !== arquivo) {
    return { ...conferencia, message: "O arquivo mudou depois da conferência. Confira de novo e importe." };
  }

  const novos = itens.filter((item) => item.situacao === "novo");
  const mudancas = form.get("atualizar_existentes") === "on" ? itens.filter((item) => item.situacao === "mudanca") : [];
  if (novos.length === 0 && mudancas.length === 0) return { ...conferencia, ok: false, message: "Não há nada para importar nesta planilha." };

  const gravados = await inserirBens(supabase, novos.map((item) => item.gravar ?? {}));
  if (gravados.erro) return { ...conferencia, ok: false, message: `Nada foi gravado: ${gravados.erro}` };
  const atualizados = await atualizarBens(supabase, mudancas);
  revalidar();

  const partes = [quantos(gravados.ids.length, "bem cadastrado", "bens cadastrados")];
  if (mudancas.length > 0) partes.push(quantos(atualizados.feitos, "bem atualizado", "bens atualizados"));
  if (resumo.comErro > 0) partes.push(quantos(resumo.comErro, "linha com erro ficou de fora", "linhas com erro ficaram de fora"));
  return {
    ok: atualizados.erros.length === 0,
    etapa: "importado",
    resumo,
    message: `${partes.join("; ")}.`,
    erros: [...atualizados.erros, ...(conferencia.erros ?? [])],
    avisos: conferencia.avisos,
  };
}
