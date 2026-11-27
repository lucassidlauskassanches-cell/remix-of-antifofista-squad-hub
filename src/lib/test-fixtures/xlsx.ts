import * as XLSX from "xlsx";

export function trainingWorkbook() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["ANTIFOFISTA SQUAD"],
    ["Exercício", "Semana 1", "Semana 2", "Observação"],
    ["Treino A - Segunda"],
    ["Agachamento", "3x10", "4x8", "Controle a descida"],
    ["Treino B - Quarta"],
    ["Supino", "3x12", "3x10", ""],
    ["ABD"],
    ["Prancha", "3x30", "3x40", ""],
    ["Cardio"],
    ["Caminhada", "25-35 min", "35 min", ""],
    ["Dicas e Considerações"],
    ["Mantenha a técnica"],
  ]), "Treino");
  return wb;
}

export function dietWorkbook(sheetName = "IMPRESSÃO") {
  const wb = XLSX.utils.book_new();
  // The first sheet must not be read by the diet parser.
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["Não importar"], ["Alimento", "Qtd", "Medida"], ["Pizza", 999, "g"],
  ]), "CÁLCULOS");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["Nome", "Dose", "Horário"],
    ["Creatina", "3 g", "Após almoço"],
    [],
    ["Almoço"],
    ["Alimento", "Qtd", "Medida"],
    ["Arroz", 150, "g"],
    ["Frango", 120, "g"],
    [],
    ["Jantar"],
    ["Alimento", "Qtd", "Medida"],
    ["Batata", 200, "g"],
    [],
    ["Observações", "Manter as porções"],
  ]), sheetName);
  return wb;
}

export function workbookFile(wb: XLSX.WorkBook, bookType: "xlsx" | "xls" = "xlsx") {
  const bytes: ArrayBuffer = XLSX.write(wb, { type: "array", bookType });
  return new File([bytes], `validacao.${bookType}`);
}