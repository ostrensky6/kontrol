import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  classesValor,
  type EstadoCalculado,
} from "@/lib/orcamento/tom-valor";

/**
 * Primitivos da convenção visual global §8.2 do plano de redesenho:
 *   Azul  = dado que o usuário insere, escolhe ou edita.
 *   Neutro = dado que o sistema calcula, deriva, bloqueia ou snapshota.
 *
 * Use estes componentes (e não classes ad-hoc) para que a regra fique idêntica
 * em todo o app. A lógica de cor vive em `@/lib/orcamento/tom-valor`.
 */

/** Valor inserido/escolhido/editável pelo usuário — renderizado em azul. */
export function ValorEntrada({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn(classesValor("entrada"), className)}>{children}</span>;
}

/** Valor calculado/derivado/bloqueado/snapshotado — renderizado em neutro. */
export function ValorCalculado({
  children,
  estado,
  className,
}: {
  children: ReactNode;
  estado?: EstadoCalculado;
  className?: string;
}) {
  return (
    <span className={cn(classesValor("calculado", estado), className)}>{children}</span>
  );
}
