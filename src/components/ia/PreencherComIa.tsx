"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { preencherCampos, type RespostaIa } from "@/lib/ia/preencher";

const emLista = (nomes: string[]) => new Intl.ListFormat("pt-BR", { type: "conjunction" }).format(new Set(nomes));

type Resultado = { erro: string } | { preenchidos: string[]; vazios: string[]; mantidos: string[]; avisos: string[] };

/**
 * Botão de IA dentro de um formulário: consulta, preenche os campos em volta e
 * mostra o que conferir. Não salva nada: a pessoa confere e usa o botão de sempre.
 */
export function PreencherComIa<T extends string>({
  rotulos,
  grupos,
  iniciais,
  consultar,
  botao,
  lendo: textoLendo = "Lendo…",
  nota,
  nome,
  children,
  depois,
}: {
  /** nome de cada campo do formulário como aparece nas mensagens, em minúsculas */
  rotulos: Record<T, string>;
  /** campos preenchidos ou mantidos juntos */
  grupos?: NoInfer<T>[][];
  /** o que a tela já sugere nos campos: pode ser trocado pela leitura */
  iniciais?: Partial<Record<NoInfer<T>, string>>;
  /** devolve null quando não há o que consultar (o navegador já mostrou o motivo) */
  consultar: (form: HTMLFormElement) => Promise<RespostaIa<NoInfer<T>>> | null;
  botao: string;
  lendo?: string;
  /** o que sai do Kontrol, em uma frase */
  nota: string;
  /** identifica o quadro do resultado nos testes */
  nome: string;
  /** campos próprios da IA (foto, descrição): sem `name`, não vão com o formulário */
  children?: ReactNode;
  /** aparece depois de uma leitura que deu certo */
  depois?: ReactNode;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const sugeridos = useRef(iniciais);
  const anteriores = useRef<Partial<Record<T, string>>>(iniciais ?? {});
  const [consultando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  // formulário salvo: os campos limpam e o aviso da leitura sai junto
  useEffect(() => {
    const form = raiz.current?.closest("form");
    const limpar = (evento: Event) => {
      if (evento.defaultPrevented) return;
      anteriores.current = sugeridos.current ?? {};
      setResultado(null);
    };
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);

  function ler() {
    const form = raiz.current?.closest("form");
    const consulta = form ? consultar(form) : null;
    if (!form || !consulta) return;
    setResultado(null);
    iniciar(async () => {
      const resposta = await consulta.catch(() => null);
      if (!resposta?.ok) {
        setResultado({ erro: resposta?.message ?? "A consulta não terminou. Tente de novo ou preencha à mão." });
        return;
      }
      const { campos, avisos } = resposta;
      const { mantidos, escritos } = preencherCampos<T>(form, campos, { anteriores: anteriores.current, iniciais, grupos });
      anteriores.current = { ...anteriores.current, ...escritos };
      const nomes = (Object.keys(campos) as T[]).filter((campo) => !mantidos.includes(campo));
      const preenchidos = nomes.filter((campo) => campos[campo]).map((campo) => rotulos[campo]);
      setResultado({
        preenchidos,
        vazios: nomes.map((campo) => rotulos[campo]).filter((rotulo) => !preenchidos.includes(rotulo)),
        mantidos: mantidos.map((campo) => rotulos[campo]),
        avisos,
      });
    });
  }

  return (
    <div ref={raiz} className="grid gap-2 sm:col-span-2">
      {children}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button type="button" size="sm" variant="outline" onClick={ler} disabled={consultando}>
          {consultando ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {consultando ? textoLendo : botao}
        </Button>
        <p className="text-xs text-muted-foreground">{nota}</p>
      </div>
      <div aria-live="polite" className="text-xs empty:hidden" data-testid={`ia-${nome}`}>
        {resultado && "erro" in resultado && <p className="font-medium text-danger-strong">{resultado.erro}</p>}
        {resultado && "avisos" in resultado && (
          <div className="grid gap-1 rounded-md bg-muted/50 px-3 py-2">
            <p className="font-medium">
              {resultado.preenchidos.length
                ? `Preenchi ${emLista(resultado.preenchidos)}. Confira antes de salvar.`
                : resultado.vazios.length
                  ? "Não achei os dados. Preencha à mão."
                  : "Nada mudou: os campos já estavam preenchidos."}
            </p>
            {resultado.preenchidos.length > 0 && resultado.vazios.length > 0 && <p>Não achei: {emLista(resultado.vazios)}.</p>}
            {resultado.mantidos.length > 0 && <p>Mantive o que já estava escrito em: {emLista(resultado.mantidos)}.</p>}
            {resultado.avisos.length > 0 && (
              <ul className="grid list-disc gap-0.5 pl-4 text-warning-strong">
                {resultado.avisos.map((aviso) => (
                  <li key={aviso}>{aviso}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {resultado && "avisos" in resultado && depois}
      </div>
    </div>
  );
}
