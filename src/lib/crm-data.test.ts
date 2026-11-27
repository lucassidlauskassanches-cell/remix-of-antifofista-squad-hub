import { describe, expect, it } from "vitest";
import { adherence7, fetchAll, isRealActivity } from "./crm-data";
import { fitWithin } from "./plano/compress-photo";

const since7 = "2026-11-21", today = "2026-11-27";
describe("painel do treinador", () => {
  it("1 dia a 100% e 6 dias sem registro dá ~14%, não 100%", () => {
    expect(adherence7([{ log_date: today, daily_score: 100 }], [], since7, today)).toBeCloseTo(100 / 7);
  });
  it("tira dias neutros e de descanso do divisor", () => {
    const logs = [{ log_date: today, daily_score: 100 }, { log_date: "2026-11-26", daily_score: 0, rest_day: true }];
    expect(adherence7(logs, ["2026-11-25"], since7, today)).toBe(100 / 5);
  });
  it("só abrir o app não conta como atividade", () => {
    expect(isRealActivity({ water_ml: 0, trained: false, rest_day: false, meal_checks: [{ done: false }] })).toBe(false);
    expect(isRealActivity({ water_ml: 0, meal_checks: [{ done: true }] })).toBe(true);
    expect(isRealActivity({ water_ml: 250 })).toBe(true);
  });
  it("fetchAll exige chave primária e falha em vez de cortar", async () => {
    const q: any = { order: () => q, range: async () => ({ data: new Array(1000).fill({}), error: null }) };
    await expect(fetchAll("id", () => q, 2)).rejects.toThrow(/cortado/);
    await expect(fetchAll("", () => q)).rejects.toThrow();
  });
});
describe("fotos do plano de ação", () => {
  it("reduz o lado maior para 1600 px", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
