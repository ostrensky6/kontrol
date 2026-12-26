"use client";

import { useId, useRef, useState } from "react";

import { PreencherComIa } from "@/components/ia/PreencherComIa";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lerInsumoComIa, redigirTermoComIa } from "@/lib/actions/ia-insumo";
import type { CampoInsumo } from "@/lib/cadastros/leitura-insumo";
import type { CampoTermo } from "@/lib/cadastros/textos-termo";
import { reduzirFoto } from "@/lib/ia/foto";
import type { RespostaIa } from "@/lib/ia/preencher";
import type { InsumoParecido } from "@/lib/pedido/item-novo";

const ROTULOS_INSUMO: Record<CampoInsumo, string> = {
  especificacao: "item",
  fabricante: "marca",
  codigo_fabricante: "código",
  nome_item: "natureza",
  tipo_embalagem: "tipo de embalagem",
  quantidade_embalagem: "quantidade na embalagem",
  unidade: "unidade",
};

const ROTULOS_TERMO: Record<CampoTermo, string> = {
  descricao_detalhada: "descrição",
  justificativa_tr: "justificativa",
  especificacoes_tr: "especificações",
  criterio_aceitabilidade: "critério de aceitabilidade",
};

const detalhe = (insumo: InsumoParecido) =>
  [insumo.fabricante, insumo.codigoFabricante && `cód. ${insumo.codigoFabricante}`].filter(Boolean).join(", ");

/** Foto do rótulo ou descrição → campos do cadastro. Os dois campos próprios não vão com o formulário. */
export function LerInsumoComIa<T extends string>({
  campos,
  iniciais,
  descricaoInicial = "",
  aoAcharParecidos,
}: {
  /** campos do formulário em volta: nome lido → `name` do campo */
  campos: Partial<Record<CampoInsumo, T>>;
  iniciais?: Partial<Record<T, string>>;
  descricaoInicial?: string;
  /** a tela mostra os parecidos no lugar dela; sem isto, eles aparecem aqui */
  aoAcharParecidos?: (parecidos: InsumoParecido[]) => void;
}) {
  const id = useId();
  const foto = useRef<HTMLInputElement>(null);
  const descricao = useRef<HTMLTextAreaElement>(null);
  const [parecidos, setParecidos] = useState<InsumoParecido[]>([]);
  const pares = Object.entries(campos) as [CampoInsumo, T][];

  async function consultar(): Promise<RespostaIa<T>> {
    const dados = new FormData();
    dados.set("descricao", descricao.current?.value ?? "");
    const arquivo = foto.current?.files?.[0];
    if (arquivo) dados.set("arquivo", await reduzirFoto(arquivo));
    const resposta = await lerInsumoComIa(dados);
    if (!resposta.ok) return resposta;
    setParecidos(resposta.parecidos ?? []);
    aoAcharParecidos?.(resposta.parecidos ?? []);
    return {
      ok: true,
      avisos: resposta.avisos,
      campos: Object.fromEntries(pares.map(([lido, nome]) => [nome, resposta.campos[lido]])) as Record<T, string>,
    };
  }

  return (
    <PreencherComIa<T>
      nome="cadastrar-insumo"
      botao="Ler e preencher"
      nota="A foto e a descrição vão para o provedor de inteligência artificial."
      rotulos={Object.fromEntries(pares.map(([lido, nome]) => [nome, ROTULOS_INSUMO[lido]])) as Record<T, string>}
      iniciais={iniciais}
      consultar={consultar}
      depois={
        !aoAcharParecidos &&
        parecidos.length > 0 && (
          <div className="mt-2 rounded-md border border-border px-3 py-2">
            <p className="font-medium">Parecidos no cadastro. Se for um destes, não cadastre de novo:</p>
            <ul className="mt-1 grid list-disc gap-0.5 pl-4">
              {parecidos.map((insumo) => (
                <li key={insumo.id}>
                  {insumo.especificacao}
                  {detalhe(insumo) && <span className="text-muted-foreground"> ({detalhe(insumo)})</span>}
                </li>
              ))}
            </ul>
          </div>
        )
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-foto`}>Foto do rótulo ou ficha em PDF</Label>
          <Input ref={foto} id={`${id}-foto`} type="file" accept="image/*,application/pdf" className="mt-1" />
        </div>
        <div>
          <Label htmlFor={`${id}-descricao`}>Ou descreva o insumo</Label>
          <Textarea
            ref={descricao}
            id={`${id}-descricao`}
            rows={2}
            maxLength={4000}
            defaultValue={descricaoInicial}
            placeholder="Cole o texto do site do fabricante"
            className="mt-1"
          />
        </div>
      </div>
    </PreencherComIa>
  );
}

/** Rascunho dos quatro textos do termo de referência, a partir do que já está no formulário. */
export function RedigirTermoComIa() {
  const id = useId();
  const uso = useRef<HTMLInputElement>(null);
  return (
    <PreencherComIa<CampoTermo>
      nome="textos-termo"
      botao="Redigir textos"
      lendo="Redigindo…"
      nota="Vão o produto, a marca, a embalagem e o uso. Só os textos em branco são preenchidos."
      rotulos={ROTULOS_TERMO}
      consultar={(form) => {
        const valor = (nome: string) => {
          const campo = form.elements.namedItem(nome);
          return campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement ? campo.value : "";
        };
        return redigirTermoComIa({
          nome: valor("especificacao"),
          marca: valor("fabricante"),
          codigo: valor("codigo_fabricante"),
          categoria: valor("nome_item"),
          tipoEmbalagem: valor("tipo_embalagem"),
          quantidade: valor("quantidade_embalagem"),
          unidade: valor("unidade"),
          uso: uso.current?.value ?? "",
        });
      }}
    >
      <div>
        <Label htmlFor={`${id}-uso`}>Para que serve no laboratório</Label>
        <Input ref={uso} id={`${id}-uso`} maxLength={1000} placeholder="Extração de DNA de amostras de água" className="mt-1" />
      </div>
    </PreencherComIa>
  );
}
