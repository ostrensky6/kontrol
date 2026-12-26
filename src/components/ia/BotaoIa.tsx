import type { ReactNode } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Botão que consulta a IA, com o que sai do Kontrol escrito ao lado. */
export function BotaoIa({
  consultando,
  aoClicar,
  children,
  lendo = "Lendo…",
  nota,
}: {
  consultando: boolean;
  aoClicar: () => void;
  children: ReactNode;
  lendo?: string;
  /** o que sai do Kontrol, em uma frase */
  nota: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button type="button" size="sm" variant="outline" onClick={aoClicar} disabled={consultando}>
        {consultando ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
        {consultando ? lendo : children}
      </Button>
      <p className="text-xs text-muted-foreground">{nota}</p>
    </div>
  );
}
