"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer, RefreshCw, Search, type LucideIcon } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { IconeIa } from "@/components/ia/IconeIa";
import { RespostaKontrol, type EstadoDaPergunta } from "@/components/layout/RespostaKontrol";
import type { NavGroup } from "@/components/layout/SideNav";
import { perguntarAoKontrol, podePerguntar } from "@/lib/actions/perguntas";

type QuickAction = {
  id: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  run: () => void;
};

const EXEMPLOS = ["O que vence este mês?", "O que está acabando?", "Como dar baixa em um lote?"];

/**
 * Paleta de comandos (⌘K / Ctrl+K): busca e navegação rápida. Para quem pode
 * usar a inteligência artificial, também responde perguntas: o que a busca
 * acha continua vindo primeiro, e a pergunta fica no rodapé.
 */
export function CommandPalette({ groups }: { groups: NavGroup[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busca, setBusca] = React.useState("");
  const [comPerguntas, setComPerguntas] = React.useState<boolean | null>(null);
  const [resposta, setResposta] = React.useState<EstadoDaPergunta | null>(null);
  const pedido = React.useRef(0);

  // só pergunta ao servidor quando a busca abre, e uma vez só
  React.useEffect(() => {
    if (!open || comPerguntas !== null) return;
    podePerguntar().then(setComPerguntas, () => setComPerguntas(false));
  }, [open, comPerguntas]);

  function mudarBusca(texto: string) {
    pedido.current += 1; // a resposta que ainda estiver a caminho não vale mais
    setResposta(null);
    setBusca(texto);
  }

  function mudarAberta(aberta: boolean) {
    setOpen(aberta);
    if (!aberta) mudarBusca("");
  }

  async function perguntar(pergunta: string) {
    mudarBusca(pergunta);
    const meu = pedido.current;
    setResposta({ fase: "lendo" });
    const lida = await perguntarAoKontrol(pergunta).catch(() => null);
    if (meu !== pedido.current) return;
    setResposta(
      lida?.ok
        ? { fase: "pronta", resposta: lida.resposta }
        : { fase: "erro", message: lida?.message ?? "A pergunta não chegou ao Kontrol. Tente de novo." },
    );
  }

  /** Enter pergunta quando a frase termina em "?" ou quando não há tela achada à vista. */
  function aoTeclar(e: React.KeyboardEvent<HTMLElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !comPerguntas || !busca.trim() || resposta?.fase === "lendo") return;
    if (!(e.target instanceof HTMLInputElement)) return;
    const achou = !resposta && e.currentTarget.querySelector("[cmdk-item]");
    if (achou && !busca.trim().endsWith("?")) return;
    e.preventDefault();
    void perguntar(busca);
  }

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    function onOpenCommand() {
      setOpen(true);
    }

    window.addEventListener("kontrol:open-command-palette", onOpenCommand);
    return () => window.removeEventListener("kontrol:open-command-palette", onOpenCommand);
  }, []);

  function ir(href: string) {
    mudarAberta(false);
    router.push(href);
  }

  const quickActions = React.useMemo<QuickAction[]>(
    () => [
      {
        id: "refresh",
        label: "Atualizar dados da página",
        desc: "Recarrega os Server Components da rota atual",
        icon: RefreshCw,
        run: () => {
          setOpen(false);
          router.refresh();
        },
      },
      {
        id: "back",
        label: "Voltar",
        desc: "Retorna para a página anterior do histórico",
        icon: ArrowLeft,
        run: () => {
          setOpen(false);
          window.history.back();
        },
      },
      {
        id: "print",
        label: "Imprimir página atual",
        desc: "Abre a impressão do navegador",
        icon: Printer,
        run: () => {
          setOpen(false);
          window.print();
        },
      },
    ],
    [router],
  );

  return (
    <Dialog.Root open={open} onOpenChange={mudarAberta}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed inset-x-0 top-[12vh] z-50 mx-auto w-[92%] max-w-2xl overflow-hidden rounded-xl border border-popover-border/80 bg-popover text-popover-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <Dialog.Title className="sr-only">Buscar e navegar</Dialog.Title>
          <Dialog.Description className="sr-only">
            Pesquise páginas e ações; use as setas e Enter.
          </Dialog.Description>
          <Command onKeyDownCapture={aoTeclar}>
            <div className="flex items-center border-b border-border pr-3">
              <div className="min-w-0 flex-1">
                <CommandInput value={busca} onValueChange={mudarBusca} placeholder={comPerguntas ? "Buscar ou perguntar..." : "Buscar páginas e ações..."} />
              </div>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground sm:inline-flex">
                Esc
              </kbd>
            </div>
            {resposta && <RespostaKontrol estado={resposta} abrir={ir} />}
            <CommandList className={resposta ? "hidden" : "max-h-[60vh]"}>
              <CommandEmpty>Nada encontrado.</CommandEmpty>
              <CommandGroup heading="Ações rápidas">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <CommandItem
                      key={action.id}
                      value={`${action.label} ${action.desc}`}
                      onSelect={action.run}
                      className="items-start"
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{action.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {action.desc}
                        </span>
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              {groups.map((g) => (
                <CommandGroup key={g.title} heading={g.title}>
                  {g.links.map((l) => (
                    <CommandItem
                      key={l.href}
                      value={`${g.title} ${l.label} ${(l.desc ?? "").replaceAll("**", "")}`}
                      onSelect={() => ir(l.href)}
                      className="items-start"
                    >
                      <Search className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{l.label}</span>
                        {l.desc && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {l.desc.replaceAll("**", "")}
                          </span>
                        )}
                      </span>
                      {l.shortcut && (
                        <kbd className="mt-0.5 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          {l.shortcut}
                        </kbd>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
            {comPerguntas && !resposta && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-3 py-2 text-xs text-muted-foreground">
                {busca.trim() ? (
                  <button type="button" className="flex min-w-0 items-center gap-1.5 text-left font-medium text-primary hover:underline" onClick={() => perguntar(busca)}>
                    <IconeIa className="size-4 shrink-0" />
                    <span className="break-words">Perguntar ao Kontrol: “{busca.trim()}”</span>
                  </button>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5">
                      <IconeIa className="size-4 shrink-0" />
                      Pergunte:
                    </span>
                    {EXEMPLOS.map((exemplo) => (
                      <button key={exemplo} type="button" className="font-medium text-primary hover:underline" onClick={() => perguntar(exemplo)}>
                        {exemplo}
                      </button>
                    ))}
                  </>
                )}
                <span className="basis-full">Só a pergunta vai para o provedor de inteligência artificial.</span>
              </div>
            )}
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
