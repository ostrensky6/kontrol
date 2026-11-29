"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { classesDaAba } from "@/components/layout/abas";
import { hrefAtivoNaBarra } from "@/config/modules";

export type SecaoDaSubnav = { href: string; label: string; desc?: string; ativoTambem?: string[]; contador?: number };

/**
 * Abas de segundo nível, logo abaixo da barra do módulo (seções do Estoque,
 * configurações dos orçamentos, cadastros de um grupo). A mesma aparência dos
 * lugares do módulo: botão com moldura, o aberto em azul claro (29/11/2026).
 */
export function SubnavAbas({ rotulo, secoes }: { rotulo: string; secoes: SecaoDaSubnav[] }) {
  const pathname = usePathname() ?? "";
  const ativo = hrefAtivoNaBarra(secoes, pathname);

  return (
    <nav aria-label={rotulo} className="border-b border-border bg-background/60 py-2 print:hidden">
      <div className="app-topnav-container flex gap-1.5 overflow-x-auto">
        {secoes.map((secao) => {
          const atual = secao.href === ativo;
          return (
            <Link
              key={secao.href}
              href={secao.href}
              title={secao.desc}
              aria-current={atual ? "page" : undefined}
              className={classesDaAba(atual)}
            >
              {secao.label}
              {secao.contador ? (
                <span className="rounded-full bg-warning-soft px-1.5 text-xs font-semibold text-warning-strong">
                  {secao.contador}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
