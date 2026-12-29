import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { montarPlanilhaDaCopia } from "./copia-planilha";

describe("planilha da cópia de uma limpeza do histórico de compras", () => {
  it("traz uma aba por tipo de registro, com nomes no lugar dos códigos e nada do que estava preenchido de fora", async () => {
    const workbook = montarPlanilhaDaCopia(
      {
        pedidos_internos: [
          { id: 7, titulo: "=1+1", status: "compra_concluida", projeto_id: 3, criado_em: "2026-11-05T13:00:00+00:00", pedido_compra_id: 9, rubrica: "Consumo", protocolo_externo: null, operacao_id: "x" },
        ],
        pedidos_internos_itens: [],
        pedidos_compra: [{ id: 9, status: "recebido", fornecedor_id: 71, projeto_id: 3, data_solicitacao: "2026-11-06" }],
        eventos_status: [{ id: 1, entidade: "pedido_compra", entidade_id: 9, de_status: "enviado", para_status: "recebido" }],
        nomes: { projetos: { "3": "Projeto A" }, fornecedores: { "71": "Fornecedor B" }, insumos: {} },
      },
      [["Apagado por", "admin@example.com"]],
    );
    const lido = new ExcelJS.Workbook();
    await lido.xlsx.load((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
    expect(lido.worksheets.map((s) => s.name)).toEqual(["Resumo", "Pedidos", "Compras", "Mudanças de situação"]);
    expect(lido.getWorksheet("Resumo")!.getCell("B1").value).toBe("admin@example.com");

    const linhaPorTitulo = (nome: string) => {
      const sheet = lido.getWorksheet(nome)!;
      const titulos = (sheet.getRow(1).values as string[]).slice(1);
      return Object.fromEntries(titulos.map((titulo, i) => [titulo, sheet.getRow(2).getCell(i + 1).value]));
    };
    const pedido = linhaPorTitulo("Pedidos");
    // texto que parece fórmula continua texto
    expect(pedido).toMatchObject({ "Pedido nº": 7, "Título": "=1+1", "Situação": "Compra concluída", "Projeto": "Projeto A", "Rubrica": "Consumo" });
    expect(String(pedido["Aberto em"])).toContain("05/11/2026");
    expect(Object.keys(pedido)).not.toContain("Operacao id");
    expect(Object.keys(pedido)).not.toContain("Protocolo externo");
    expect(linhaPorTitulo("Compras")).toMatchObject({ "Fornecedor": "Fornecedor B", "Solicitada em": new Date("2026-11-06T00:00:00Z") });
    expect(linhaPorTitulo("Mudanças de situação")).toMatchObject({ "Registro": "Compra", "De": "Enviado", "Para": "Recebido" });
  });
});
