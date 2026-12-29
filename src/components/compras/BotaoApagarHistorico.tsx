import Link from "next/link";
import { Trash2 } from "lucide-react";

import { minhasPermissoes } from "@/lib/auth/permissao-efetiva";

/** Só a lixeira, e só para o administrador: abre a tela que apaga o histórico de compras, tudo ou um período. */
export async function BotaoApagarHistorico() {
  if (!(await minhasPermissoes()).admin) return null;
  return (
    <Link
      href="/compras/apagar-historico"
      title="Apagar histórico de compras"
      aria-label="Apagar histórico de compras"
      className="toque inline-flex size-9 items-center justify-center rounded-md border border-input bg-card text-muted-foreground hover:border-danger-strong/30 hover:bg-danger-soft hover:text-danger-strong"
    >
      <Trash2 className="size-4" aria-hidden="true" />
    </Link>
  );
}
