"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { HelpCircle, Search } from "lucide-react";

import { classesDaAba } from "@/components/layout/abas";
import { abrirAjudaContextual } from "@/components/layout/ContextHelp";
import { NAV_ICONS, type NavIcon } from "@/components/layout/SideNav";
import { SinoAvisos } from "@/components/layout/SinoAvisos";
import { useRolagemLateral } from "@/components/common/useRolagemLateral";
import { Button } from "@/components/ui/button";
import { hrefAtivoNaBarra, moduleIsActive } from "@/config/modules";
import { cn } from "@/lib/utils";

export type ModuloDaBarra = {
  id: string;
  label: string;
  activePaths: string[];
  itens: Array<{ href: string; label: string; desc?: string; icon?: NavIcon; ativoTambem?: string[] }>;
};

export function abrirPaletaComandos() {
  window.dispatchEvent(new Event("kontrol:open-command-palette"));
}

/**
 * Barra do topo, a mesma em todas as telas (revisão de 11/11, 10.2): à
 * esquerda os lugares do módulo aberto; à direita a busca, o sino e a ajuda.
 * No celular a busca, o sino e a ajuda ficam na barra do logotipo.
 */
export function BarraSuperior({ modulos }: { modulos: ModuloDaBarra[] }) {
  const pathname = usePathname() ?? "";
  const modulo = modulos.find((item) => moduleIsActive(item, pathname));
  // módulo com um lugar só (Início, Projetos, Ajuda) não precisa de barra de lugares
  const itens = modulo && modulo.itens.length > 1 ? modulo.itens : [];
  const hrefAtivo = hrefAtivoNaBarra(itens, pathname);
  // No celular os lugares rolam para o lado: o lugar aberto entra na tela e a
  // borda direita esmaece enquanto houver mais lugares escondidos.
  const { caixa: barra, props: rolagem } = useRolagemLateral<HTMLElement>();
  useEffect(() => {
    const ativo = barra?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!barra || !ativo || barra.scrollWidth <= barra.clientWidth) return;
    const inicio = ativo.getBoundingClientRect().left - barra.getBoundingClientRect().left + barra.scrollLeft;
    barra.scrollTo({ left: Math.max(0, inicio - (barra.clientWidth - ativo.offsetWidth) / 2) });
  }, [hrefAtivo, barra]);

  return (
    <div
      data-testid="barra-superior"
      className={cn(
        "border-b border-border bg-card/90 py-2 backdrop-blur print:hidden",
        itens.length === 0 && "hidden md:block",
      )}
    >
      <div className="app-topnav-container flex items-center gap-3">
        {modulo && itens.length > 0 ? (
          // os lugares do módulo cabem numa linha só a partir de 1280 px (o Estoque tem sete;
          // com a moldura de 29/11 o espaço interno é de 8 px no computador):
          // abaixo de 1640 px o ícone sai e fica o nome. Se ainda assim não couber, a barra
          // quebra em duas linhas: nenhum lugar fica escondido. No celular ela rola para o lado.
          <nav
            {...rolagem}
            aria-label={`Navegação de ${modulo.label}`}
            className="app-lugares-modulo flex min-w-0 flex-1 gap-1.5 overflow-x-auto md:flex-wrap md:gap-1 md:overflow-visible"
          >
            {itens.map((item) => {
              const ativo = item.href === hrefAtivo;
              const Icon = item.icon ? NAV_ICONS[item.icon] : undefined;
              return (
                // lugar aberto em azul claro com moldura azul; os outros com
                // moldura e o fundo da barra, para se verem como botões (29/11)
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={ativo ? "page" : undefined}
                  title={item.desc?.replaceAll("**", "")}
                  className={cn(classesDaAba(ativo), "gap-2 md:px-2")}
                >
                  {Icon && <Icon className="h-3.5 w-3.5 md:hidden min-[1640px]:block" aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        ) : (
          <div className="flex-1" />
        )}

        <div role="group" aria-label="Busca, avisos e ajuda" className="hidden shrink-0 items-center gap-1 md:flex">
          <Button
            type="button"
            variant="outline"
            onClick={abrirPaletaComandos}
            aria-label="Buscar ou executar"
            className="h-9 gap-2 border-border bg-background px-2.5 text-sm text-muted-foreground shadow-none hover:text-foreground"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden min-[1340px]:inline">Buscar</span>
            <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground 2xl:inline">
              Ctrl K
            </kbd>
          </Button>
          <SinoAvisos />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={abrirAjudaContextual}
            aria-label="Ajuda contextual"
            title="Ajuda desta tela"
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
          >
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
