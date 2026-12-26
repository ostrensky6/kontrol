/**
 * Põe no formulário o que a IA leu, sem apagar o que a pessoa digitou.
 */

/** Valores prontos para os campos (vazio = não achou) e o que a pessoa deve conferir. */
export type LeituraIa<T extends string> = { campos: Record<T, string>; avisos: string[] };
export type RespostaIa<T extends string> = ({ ok: true } & LeituraIa<T>) | { ok: false; message: string };

type Campo = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function campoDe(form: HTMLFormElement, nome: string): Campo | null {
  const campo = form.elements.namedItem(nome);
  return campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement || campo instanceof HTMLTextAreaElement ? campo : null;
}

/** Escreve como se a pessoa tivesse digitado: vale também para campo controlado pelo React. */
function escrever(campo: Campo, valor: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), "value")?.set?.call(campo, valor);
  campo.dispatchEvent(new Event(campo instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * `anteriores` é o que estava nos campos sem a pessoa digitar (sugestão da tela
 * ou leitura passada): só isso pode ser trocado. O que não foi achado volta à
 * sugestão da tela (`iniciais`), para nada do documento anterior sobrar.
 * Campos de um grupo (fornecedor da lista ou escrito) mudam ou ficam juntos.
 */
export function preencherCampos<T extends string>(
  form: HTMLFormElement,
  valores: Record<T, string>,
  {
    anteriores,
    iniciais = {},
    grupos = [],
  }: { anteriores: Partial<Record<T, string>>; iniciais?: Partial<Record<T, string>>; grupos?: T[][] },
): { mantidos: T[]; escritos: Partial<Record<T, string>> } {
  const nomes = Object.keys(valores) as T[];
  const doGrupo = (nome: T) => grupos.find((grupo) => grupo.includes(nome)) ?? [nome];
  const digitados = nomes.filter((nome) => {
    const atual = campoDe(form, nome)?.value ?? "";
    return atual !== "" && atual !== (anteriores[nome] ?? "");
  });
  const mantidos = new Set(digitados.flatMap(doGrupo));
  const escritos: Partial<Record<T, string>> = {};
  for (const nome of nomes) {
    const campo = campoDe(form, nome);
    if (!campo || mantidos.has(nome)) continue;
    const achado = doGrupo(nome).some((outro) => valores[outro] !== "");
    const valor = achado ? valores[nome] : (iniciais[nome] ?? "");
    if (campo.value !== valor) escrever(campo, valor);
    escritos[nome] = valor;
  }
  return { mantidos: [...mantidos], escritos };
}
