"use client";

import { createContext, useContext, useId, useRef, type ReactNode } from "react";

import { PreencherComIa } from "@/components/ia/PreencherComIa";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lerRotuloComIa } from "@/lib/actions/leitura-rotulo";
import { reduzirFoto } from "@/lib/ia/foto";

const PodeLerRotulo = createContext(false);

/** Liga a leitura do rótulo em todos os "Registrar chegada" da página (ver ComLeituraDeRotulo). */
export function LeituraDeRotulo({ ligada, children }: { ligada: boolean; children: ReactNode }) {
  return <PodeLerRotulo.Provider value={ligada}>{children}</PodeLerRotulo.Provider>;
}

/** Foto do rótulo → `codigo` (lote) e `validade` do formulário de chegada em volta. */
export function LerRotuloComIa({ insumoId }: { insumoId: number | null }) {
  const ligada = useContext(PodeLerRotulo);
  const id = useId();
  const foto = useRef<HTMLInputElement>(null);
  if (!ligada || !insumoId) return null;

  async function consultar(form: HTMLFormElement) {
    const dados = new FormData();
    dados.set("insumo_id", String(insumoId));
    const conteudo = form.elements.namedItem("conteudo_embalagem");
    if (conteudo instanceof HTMLInputElement) dados.set("conteudo", conteudo.value);
    const arquivo = foto.current?.files?.[0];
    if (arquivo) dados.set("arquivo", await reduzirFoto(arquivo));
    return lerRotuloComIa(dados);
  }

  return (
    <div className="col-span-2">
      <PreencherComIa
        nome="ler-rotulo"
        botao="Ler rótulo"
        nota="A foto e o nome do material vão para o provedor de inteligência artificial."
        rotulos={{ codigo: "código do lote", validade: "validade" }}
        consultar={consultar}
      >
        <div>
          <Label htmlFor={`${id}-foto`}>Foto do rótulo</Label>
          <Input ref={foto} id={`${id}-foto`} type="file" accept="image/*,application/pdf" className="mt-1" />
        </div>
      </PreencherComIa>
    </div>
  );
}
