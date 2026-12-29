"use client";

import { useRouter } from "next/navigation";

import { Combobox } from "@/components/ui/combobox";

/** Começar de um orçamento anterior: a escolha recarrega o formulário já preenchido. */
export function CopiarDeOrcamento({ opcoes, atual }: { opcoes: Array<{ id: number; rotulo: string }>; atual: number | null }) {
  const router = useRouter();
  return (
    <div className="w-full sm:w-80">
      <label htmlFor="copiar-de" className="sr-only">Começar de um orçamento anterior</label>
      <Combobox
        id="copiar-de"
        key={atual ?? "novo"}
        name="copiar_de"
        placeholder="Começar de um orçamento anterior"
        defaultValue={atual ? String(atual) : ""}
        options={opcoes.map((o) => ({ value: String(o.id), label: o.rotulo }))}
        onValueChange={(valor) => router.push(valor ? `/orcamento/demandas/nova?copiar=${valor}` : "/orcamento/demandas/nova")}
      />
    </div>
  );
}
