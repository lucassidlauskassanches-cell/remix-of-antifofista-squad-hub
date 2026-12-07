import { describe, expect, it } from "vitest";
import { decideCorrection, isActionable, parseCorrectionsCsv, type CorrectionRow } from "./plan-corrections";

const row = (p: Partial<CorrectionRow>): CorrectionRow => ({
  linha: 2, aluno_id: "x", nome_app: "Ana Souza", treinador: "T", acao: "aplicar data",
  vencimento_correto: "10/01/2027", plano: "", motivo: "", ...p,
});

describe("plan corrections", () => {
  it("only aplicar/trocar/remover are actionable", () => {
    expect(isActionable("aplicar data")).toBe(true);
    expect(isActionable("trocar data")).toBe(true);
    expect(isActionable("remover data")).toBe(true);
    expect(isActionable("manter")).toBe(false);
    expect(isActionable("perguntar ao treinador")).toBe(false);
  });
  it("skips unknown student", () => {
    expect(decideCorrection(row({}), null).status).toBe("aluno não encontrado");
  });
  it("skips when name differs and writes nothing", () => {
    const d = decideCorrection(row({ nome_app: "Bruno" }), { full_name: "Ana Souza", vencimento: null, plano: null });
    expect(d).toMatchObject({ status: "nome não confere", write: "none" });
  });
  it("applies converted date and keeps before value", () => {
    const d = decideCorrection(row({}), { full_name: "ana souza", vencimento: "2026-05-01", plano: "Anual" });
    expect(d).toMatchObject({ status: "aplicar", write: "set", valor_antes: "2026-05-01", valor_correto: "2027-01-10", plano_depois: "Anual" });
  });
  it("is idempotent when date already equal", () => {
    const d = decideCorrection(row({}), { full_name: "Ana Souza", vencimento: "2027-01-10", plano: null });
    expect(d).toMatchObject({ status: "já estava certo", write: "none" });
  });
  it("changes plan only when filled and different", () => {
    const d = decideCorrection(row({ plano: "Semestral" }), { full_name: "Ana Souza", vencimento: "2027-01-10", plano: "Anual" });
    expect(d).toMatchObject({ status: "aplicar", plano_depois: "Semestral" });
  });
  it("remove clears date, already-null is right", () => {
    expect(decideCorrection(row({ acao: "remover data" }), { full_name: "Ana Souza", vencimento: "2027-01-10", plano: null }).write).toBe("delete");
    expect(decideCorrection(row({ acao: "remover data" }), { full_name: "Ana Souza", vencimento: null, plano: null }).status).toBe("já estava certo");
  });
  it("parses csv with BOM", () => {
    const rows = parseCorrectionsCsv("\uFEFFaluno_id;nome_app;treinador;acao;vencimento_correto;plano;motivo\na;Ana;T;Aplicar data;10/01/2027;;ok\n");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ acao: "aplicar data", linha: 2 });
  });
});
