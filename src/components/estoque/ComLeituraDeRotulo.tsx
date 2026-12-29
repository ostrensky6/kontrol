import type { ReactNode } from "react";

import { LeituraDeRotulo } from "@/components/estoque/LerRotuloComIa";
import { funcaoIaDisponivel } from "@/lib/ia/servidor";

/** Envolve as telas com "Registrar chegada": quem pode usar a IA ganha a foto do rótulo no formulário. */
export async function ComLeituraDeRotulo({ children }: { children: ReactNode }) {
  return <LeituraDeRotulo ligada={await funcaoIaDisponivel("ler_rotulo")}>{children}</LeituraDeRotulo>;
}
