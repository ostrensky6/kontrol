"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArchiveRestore,
  Bell,
  Boxes,
  Bug,
  Building2,
  Calculator,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Database,
  DollarSign,
  FileText,
  FlaskConical,
  FolderKanban,
  FolderOpen,
  History,
  Home,
  Inbox,
  LayoutGrid,
  LifeBuoy,
  MapPin,
  Microscope,
  PackageCheck,
  PackageSearch,
  Percent,
  ScanLine,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  TestTube2,
  Truck,
  UserCog,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { moduleIsActive } from "@/config/modules";

export type Accent = "brand" | "blue" | "amber" | "violet" | "slate";
export const NAV_ICONS = {
  Activity,
  ArchiveRestore,
  Bell,
  Boxes,
  Bug,
  Building2,
  Calculator,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Database,
  DollarSign,
  FileText,
  FlaskConical,
  FolderKanban,
  FolderOpen,
  History,
  Home,
  Inbox,
  LayoutGrid,
  LifeBuoy,
  MapPin,
  Microscope,
  PackageCheck,
  PackageSearch,
  Percent,
  ScanLine,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  TestTube2,
  Truck,
  UserCog,
  UsersRound,
  Wrench,
} satisfies Record<string, LucideIcon>;

export type NavIcon = keyof typeof NAV_ICONS;
export type NavLink = {
  href: string;
  label: string;
  desc?: string;
  icon?: NavIcon;
  shortcut?: string;
};
export type NavGroup = {
  title: string;
  accent: Accent;
  icon?: NavIcon;
  href?: string;
  desc?: string;
  activePaths?: string[];
  links: NavLink[];
};

export function SideNav({
  groups,
  onNavigate,
  collapsed = false,
}: {
  groups: NavGroup[];
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();

  function grupoAtivo(group: NavGroup) {
    if (group.activePaths?.length) return moduleIsActive({ activePaths: group.activePaths }, pathname);
    const href = group.href ?? group.links[0]?.href;
    return Boolean(href && (pathname === href || pathname.startsWith(href + "/")));
  }

  // Leitor de tela recebe a mesma indicação que a cor: "página" quando o link
  // é exatamente a página aberta, "local" quando ela está dentro do módulo.
  function ariaCorrente(ativo: boolean, href: string) {
    if (!ativo) return undefined;
    return pathname === href ? ("page" as const) : ("location" as const);
  }

  if (collapsed) {
    return (
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Navegação compacta">
        <ul className="space-y-1">
          {groups.map((g) => {
            const ativo = grupoAtivo(g);
            const LinkIcone = g.icon ? NAV_ICONS[g.icon] : Activity;
            const href = g.href ?? g.links[0]?.href ?? "/";
            return (
              <li key={g.title}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  title={g.title}
                  aria-label={g.title}
                  aria-current={ariaCorrente(ativo, href)}
                  className={cn(
                    "relative flex h-10 w-10 items-center justify-center rounded-md transition-colors",
                    ativo
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {ativo && (
                    <span
                      className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                  )}
                  <LinkIcone className="h-4 w-4" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Navegação principal">
      {groups.map((g) => {
        const GrupoIcone = g.icon ? NAV_ICONS[g.icon] : Activity;
        const temLinkAtivo = grupoAtivo(g);
        const href = g.href ?? g.links[0]?.href ?? "/";
        return (
          <Link
            key={g.title}
            href={href}
            onClick={onNavigate}
            aria-current={ariaCorrente(temLinkAtivo, href)}
            className={cn(
              "group relative mb-1 flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-left transition-colors last:mb-0",
              temLinkAtivo
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
            )}
          >
            {temLinkAtivo && (
              <span
                className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
            {/* ícone solto, sem caixinha em volta: o menu fica mais leve e o
                módulo aberto se destaca pelo fundo e pela barrinha (rodada 10) */}
            <GrupoIcone
              className={cn("h-[18px] w-[18px] shrink-0", !temLinkAtivo && "text-muted-foreground/80 group-hover:text-foreground")}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm leading-5", temLinkAtivo ? "font-semibold" : "font-medium")}>{g.title}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
