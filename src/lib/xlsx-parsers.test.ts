import { describe, expect, it } from "vitest";
import { parseTrainingXlsx } from "./training-xlsx-parser";
import { parseDietXlsx } from "./diet-xlsx-parser";
import { dietWorkbook, trainingWorkbook, workbookFile } from "./test-fixtures/xlsx";

describe.each(["xlsx", "xls"] as const)("SheetJS import: %s", (format) => {
  it("preserves workout blocks, weeks, prescriptions, notes, ABD and cardio", async () => {
    const plan = await parseTrainingXlsx(workbookFile(trainingWorkbook(), format));
    expect(plan.weeks).toEqual(["Semana 1", "Semana 2"]);
    expect(plan.blocks).toEqual([
      { name: "Treino A", day: "Segunda", exercises: [{ name: "Agachamento", weeks: ["3x10", "4x8"], note: "Controle a descida" }] },
      { name: "Treino B", day: "Quarta", exercises: [{ name: "Supino", weeks: ["3x12", "3x10"], note: "" }] },
    ]);
    expect(plan.abdomen[0]?.name).toBe("Prancha");
    expect(plan.cardio[0]?.weeks).toEqual(["25-35 min", "35 min"]);
    expect(plan.tips).toEqual(["Mantenha a técnica"]);
  });
  it("reads only IMPRESSÃO and retains food quantities and supplements", async () => {
    const plan = await parseDietXlsx(workbookFile(dietWorkbook(), format));
    expect(plan.suplementos).toEqual([{ nome: "Creatina", dose: "3 g", horario: "Após almoço" }]);
    expect(plan.refeicoes).toEqual([
      { nome: "Almoço", itens: [{ alimento: "Arroz", quantidade: "150", medida: "g" }, { alimento: "Frango", quantidade: "120", medida: "g" }] },
      { nome: "Jantar", itens: [{ alimento: "Batata", quantidade: "200", medida: "g" }] },
    ]);
    expect(plan.observacoes).toBe("Manter as porções");
  });
});

it("rejects a diet without the IMPRESSÃO sheet", async () => {
  await expect(parseDietXlsx(workbookFile(dietWorkbook("OUTRA")))).rejects.toThrow('Aba "IMPRESSÃO" não encontrada');
});