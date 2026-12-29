import { describe, expect, it } from "vitest";

import {
  doFormulario,
  emPartes,
  fraseDosLotes,
  lerProcessos,
  paraFormulario,
  periodoDoResumo,
  problemaDoPeriodo,
  processosDoPeriodo,
  quantosSaem,
  resumirProcessos,
  rotuloDoPeriodo,
  type ProcessoCompra,
} from "./historico";

function processo(campos: Partial<ProcessoCompra> & { chave: string }): ProcessoCompra {
  return { data: "2026-10-10", encerrado: true, pedidos: [], compras: [], solicitante: null, projeto: null, documentos: 0, lotes: 0, ...campos };
}
const outubro = processo({ chave: "pedido-1", pedidos: [{ id: 1, titulo: "Luvas", status: "compra_concluida" }], compras: [{ id: 11, status: "recebido", fornecedor: "A" }], lotes: 2, documentos: 3 });
const novembro = processo({ chave: "pedido-2", data: "2026-11-05", pedidos: [{ id: 2, titulo: "Tubos", status: "cancelado" }] });
const aberto = processo({ chave: "pedido-3", data: "2026-11-30", encerrado: false, pedidos: [{ id: 3, titulo: "Filtro", status: "aguardando_area" }] });
const semData = processo({ chave: "compra-9", data: null, compras: [{ id: 9, status: "cancelado", fornecedor: null }] });
const todos = [aberto, novembro, outubro, semData];

describe("apagar o histórico de compras", () => {
  it("tudo pega todos; o período inclui os dois dias das pontas e aceita só uma data", () => {
    const chaves = (de: string, ate: string, tudo = false) => processosDoPeriodo(todos, { tudo, de, ate }).map((p) => p.chave);
    expect(chaves("", "", true)).toEqual(todos.map((p) => p.chave));
    expect(chaves("2026-10-10", "2026-11-05")).toEqual(["pedido-2", "pedido-1"]);
    expect(chaves("2026-11-05", "")).toEqual(["pedido-3", "pedido-2"]);
    expect(chaves("", "2026-10-10")).toEqual(["pedido-1"]);
  });

  it("período vazio ou invertido não escolhe nada e diz o que falta", () => {
    expect(processosDoPeriodo(todos, { tudo: false, de: "", ate: "" })).toEqual([]);
    expect(problemaDoPeriodo({ tudo: false, de: "", ate: "" })).toMatch(/^Escolha a data/);
    expect(processosDoPeriodo(todos, { tudo: false, de: "2026-12-01", ate: "2026-11-01" })).toEqual([]);
    expect(problemaDoPeriodo({ tudo: false, de: "2026-12-01", ate: "2026-11-01" })).toBe("A data final vem antes da inicial.");
    expect(problemaDoPeriodo({ tudo: true, de: "", ate: "" })).toBeNull();
  });

  it("o resumo conta pedidos, compras, andamento e lotes, com as datas do que sai", () => {
    const resumo = resumirProcessos(todos);
    expect(resumo).toEqual({ processos: 4, pedidos: 3, compras: 2, emAndamento: 1, documentos: 3, lotes: 2, de: "2026-10-10", ate: "2026-11-30" });
    expect(quantosSaem(resumo)).toBe("3 pedidos e 2 compras");
    expect(periodoDoResumo(resumo)).toBe("de 10/10 a 30/11/2026");
    expect(quantosSaem({ pedidos: 1, compras: 0 })).toBe("1 pedido");
    expect(quantosSaem(resumirProcessos([]))).toBe("nada");
    expect(periodoDoResumo(resumirProcessos([novembro]))).toBe("de 05/11/2026");
    expect(periodoDoResumo(resumirProcessos([semData]))).toBe("");
    expect(fraseDosLotes(0)).toBe("Nada disso entrou no estoque.");
    expect(fraseDosLotes(1)).toContain("continua no estoque");
    expect(fraseDosLotes(2)).toContain("2 lotes");
  });

  it("vai e volta pelo formulário sem perder nem misturar processos", () => {
    expect(doFormulario(paraFormulario(todos))).toEqual([
      { pedidos: [3], compras: [] },
      { pedidos: [2], compras: [] },
      { pedidos: [1], compras: [11] },
      { pedidos: [], compras: [9] },
    ]);
    for (const ruim of [null, "", "x", "{}", "[[1]]", "[[[],[]]]", '[[["1"],[]]]', "[[[0],[]]]", "[[[1.5],[]]]"]) {
      expect(doFormulario(ruim), String(ruim)).toBeNull();
    }
  });

  it("divide em partes de processos inteiros", () => {
    const muitos = Array.from({ length: 5 }, (_, i) => ({ pedidos: [i + 1], compras: [100 + i] }));
    expect(emPartes(muitos, 2)).toEqual([
      { pedidos: [1, 2], compras: [100, 101] },
      { pedidos: [3, 4], compras: [102, 103] },
      { pedidos: [5], compras: [104] },
    ]);
    expect(emPartes([])).toEqual([]);
  });

  it("lê a resposta do banco e escreve o período de cada limpeza", () => {
    expect(lerProcessos([{ chave: "pedido-1", data: "2026-10-10", encerrado: true, pedidos: [{ id: 1, titulo: "Luvas", status: "cancelado" }], compras: [], solicitante: "a@b", projeto: null, documentos: 0, lotes: 0 }])).toEqual([
      processo({ chave: "pedido-1", pedidos: [{ id: 1, titulo: "Luvas", status: "cancelado" }], solicitante: "a@b" }),
    ]);
    expect(lerProcessos(null)).toEqual([]);
    expect(rotuloDoPeriodo(null, null)).toBe("Todo o período");
    expect(rotuloDoPeriodo("2026-08-01", null)).toBe("Desde 01/08/2026");
    expect(rotuloDoPeriodo(null, "2026-09-30")).toBe("Até 30/09/2026");
    expect(rotuloDoPeriodo("2026-08-01", "2026-09-30")).toBe("01/08 a 30/09/2026");
  });
});
