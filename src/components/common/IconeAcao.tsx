import type { LucideIcon } from "lucide-react";

/**
 * Conteúdo de um botão de ação em lista (pedido do dono, 28/09): só o ícone na tela,
 * o nome ao passar o mouse (title) e para o leitor de tela (sr-only). Usar como
 * `trigger` de ConfirmActionButton/CancelarComMotivo ou `children` de SubmitButton,
 * com CLASSE_BOTAO_ICONE (ou _PERIGO para arquivar, excluir e cancelar).
 *
 * Ícones do módulo: editar = Pencil, arquivar = Archive, excluir/remover = Trash2,
 * duplicar = Copy, cancelar = Ban, reativar = ArchiveRestore.
 */
export function IconeAcao({ icone: Icone, rotulo }: { icone: LucideIcon; rotulo: string }) {
  return (
    <span className="relative inline-flex" title={rotulo}>
      <Icone className="size-4" aria-hidden />
      <span className="sr-only">{rotulo}</span>
    </span>
  );
}

export const CLASSE_BOTAO_ICONE =
  "toque inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50";

export const CLASSE_BOTAO_ICONE_PERIGO =
  "toque inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-danger-soft hover:text-danger-strong disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Mesma ação com o nome escrito no celular, onde não existe passar o mouse
 * (lista que vira cartão). No computador fica só o ícone, com a dica.
 */
export function IconeAcaoComNome({ icone: Icone, rotulo }: { icone: LucideIcon; rotulo: string }) {
  return (
    <span className="relative inline-flex items-center gap-1.5" title={rotulo}>
      <Icone className="size-4" aria-hidden />
      <span className="md:sr-only">{rotulo}</span>
    </span>
  );
}

/** Soma-se a CLASSE_BOTAO_ICONE quando o conteúdo é IconeAcaoComNome. */
export const CLASSE_BOTAO_COM_NOME_NO_CELULAR = "max-md:w-auto max-md:border max-md:border-border max-md:px-2.5 max-md:text-xs max-md:font-medium max-md:text-foreground";
