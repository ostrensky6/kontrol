import Link from "next/link";

import { classesDaAba } from "@/components/layout/abas";

export const ABAS_EQUIPAMENTOS = [
  { id: "unidades", rotulo: "Unidades", href: "/estoque/equipamentos", descricao: "cada aparelho, manutenção e avisos" },
  { id: "tipos", rotulo: "Tipos e custo", href: "/estoque/equipamentos/tipos", descricao: "o cadastro de equipamentos e o custo por dia" },
  { id: "previsao", rotulo: "Previsão de compra", href: "/estoque/equipamentos/previsao", descricao: "o que a equipe vai precisar comprar" },
] as const;

export type AbaEquipamentos = (typeof ABAS_EQUIPAMENTOS)[number]["id"];

/**
 * Equipamentos é uma tela só, em Estoque, com três abas: as unidades e a
 * manutenção, o cadastro de tipos com o custo e a previsão de compra. Cada
 * aba tem o seu endereço, para o link abrir no mesmo lugar.
 */
export function AbasEquipamentos({ ativa }: { ativa: AbaEquipamentos }) {
  return (
    // mesma aparência das outras abas do topo (SubnavAbas): botão com moldura, a aberta em azul claro
    <nav aria-label="Abas de Equipamentos" className="flex gap-1.5 overflow-x-auto">
      {ABAS_EQUIPAMENTOS.map((aba) => {
        const atual = aba.id === ativa;
        return (
          <Link
            key={aba.id}
            href={aba.href}
            aria-current={atual ? "page" : undefined}
            title={aba.descricao}
            className={classesDaAba(atual)}
          >
            {aba.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
