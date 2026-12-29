import type ExcelJS from "exceljs";

/** Resposta de download de uma pasta de trabalho do Excel. */
export async function respostaXlsx(workbook: ExcelJS.Workbook, nome: string): Promise<Response> {
  const conteudo = await workbook.xlsx.writeBuffer();
  return new Response(conteudo, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
