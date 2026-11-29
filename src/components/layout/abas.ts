import { cn } from "@/lib/utils";

/**
 * Aparência única dos botões de aba do topo: os lugares do módulo (barra de
 * cima) e as subabas logo abaixo dela ou no alto da tela. Pedido de Antonio
 * em 29/11/2026: quem olha precisa ver de cara que ali há funções, não texto.
 * Por isso toda aba tem moldura; a aberta fica em azul claro com a moldura
 * azul (como já era) e as outras ficam com o fundo da tela e a moldura.
 */
export function classesDaAba(aberta: boolean) {
  return cn(
    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-[13px] transition-colors toque",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
    aberta
      ? "border-primary/60 bg-primary/10 font-semibold text-primary hover:bg-primary/15"
      : "border-popover-border/80 bg-transparent font-medium text-muted-foreground hover:border-primary/60 hover:bg-primary/5 hover:text-foreground",
  );
}
