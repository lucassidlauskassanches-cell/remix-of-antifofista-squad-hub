import { describe, expect, it } from "vitest";
import {
  canApplyExpiration,
  classifyMatch,
  daysUntilPlanExpiration,
  nameKey,
  namesCompatible,
  parsePlanCsv,
  parsePlanDate,
  phoneKey,
  planStatus,
  selectLatestByStudent,
} from "./plan-match";

describe("phoneKey", () => {
  it.each(["+55 (11) 98765-4321", "11987654321", "1187654321", "5511987654321", "551187654321"])(
    "gera a mesma chave para %s",
    (phone) => expect(phoneKey(phone)).toBe("1187654321"),
  );
  it.each([
    ["+351 912 345 678", "INTL:351912345678"],
    ["351912345678", "INTL:351912345678"],
    ["+1 212 555 1234", "INTL:12125551234"],
    ["+81 90 1234 5678", "INTL:819012345678"],
  ])("preserva número internacional %s", (phone, expected) => expect(phoneKey(phone)).toBe(expected));
  it.each(["", "123", "999999999", null, undefined])("rejeita vazio ou curto: %s", (phone) => expect(phoneKey(phone)).toBeNull());
  it("não confunde DDD 55 com prefixo do Brasil", () => expect(phoneKey("55987654321")).toBe("5587654321"));
});

describe("nomes", () => {
  it("normaliza marcações, acentos, partículas e espaços", () => {
    expect(nameKey(" JOÃO dos Santos e da Silva (renovação) (Kit) ")).toBe("joao santos silva");
  });
  it.each([
    ["Pedro Henrique Souza", "Pedro Henrique Baptista de Souza", true],
    ["Pedro Henrique Baptista Souza", "Pedro Henrique Oliveira Souza", false],
    ["João Pedro Silva", "João Pedro Lima", false],
    ["Ana Souza", "Souza Ana", false],
  ])("%s × %s", (a, b, expected) => {
    expect(namesCompatible(a, b)).toBe(expected);
    expect(namesCompatible(b, a)).toBe(expected);
  });
});

describe("classificação", () => {
  const ana = { id: "a", nome: "Ana Souza", telefone: "11987654321" };
  const pedro = { id: "p", nome: "Pedro Henrique Souza", telefone: "21987654321" };

  it("ALTA exige telefone de exatamente um aluno e nome compatível", () => {
    expect(classifyMatch({ nome: "Ana de Souza (Kit)", telefone: "+55 11 8765-4321" }, [ana, pedro])).toMatchObject({
      confidence: "ALTA", studentId: "a",
    });
  });
  it("telefone igual com nome diferente vai para REVISAR, nunca ALTA", () => {
    expect(classifyMatch({ nome: "Bruno Lima", telefone: ana.telefone }, [ana])).toMatchObject({
      confidence: "REVISAR", studentId: "a",
    });
  });
  it("telefone compartilhado exige revisão mesmo com nome exato", () => {
    expect(classifyMatch(ana, [ana, { ...pedro, telefone: ana.telefone }]).confidence).toBe("REVISAR");
  });
  it.each([undefined, "31987654321"])("MÉDIA por nome completo único com telefone %s", (telefone) => {
    expect(classifyMatch({ nome: ana.nome, telefone }, [ana])).toMatchObject({ confidence: "MEDIA", studentId: "a" });
  });
  it("dois alunos com o mesmo nome vão para REVISAR", () => {
    expect(classifyMatch({ nome: ana.nome }, [ana, { ...ana, id: "b" }])).toMatchObject({ confidence: "REVISAR", studentId: null });
  });
  it.each([undefined, "11987654321"])("só o primeiro nome vai para REVISAR (%s)", (telefone) => {
    expect(classifyMatch({ nome: "Ana", telefone }, [ana]).confidence).toBe("REVISAR");
  });
  it("nome compatível, mas não idêntico e sem telefone, exige revisão", () => {
    expect(classifyMatch({ nome: "Pedro Henrique Baptista Souza" }, [pedro]).confidence).toBe("REVISAR");
  });
  it("retorna SEM MATCH quando ninguém é encontrado", () => {
    expect(classifyMatch({ nome: "Maria Lima" }, [ana])).toMatchObject({ confidence: "SEM_MATCH", studentId: null });
  });
});

describe("situação do plano", () => {
  it.each([
    ["2026-03-09", "VENCIDO"],
    ["2026-03-10", "VENCE_EM_BREVE"],
    ["2026-03-17", "VENCE_EM_BREVE"],
    ["2026-03-18", "ATIVO"],
    [null, "SEM_DATA"],
  ] as const)("%s", (date, expected) => expect(planStatus(date, "2026-03-10")).toBe(expected));
  it("calcula os dias sem relógio ou fuso implícito", () => {
    expect(daysUntilPlanExpiration("2027-01-03", "2026-12-27")).toBe(7);
    expect(planStatus("2024-03-01", "2024-02-23")).toBe("VENCE_EM_BREVE");
  });
  it("nunca sobrescreve vencimento igual ou mais recente", () => {
    expect(canApplyExpiration(null, "2026-03-10")).toBe(true);
    expect(canApplyExpiration("2026-03-09", "2026-03-10")).toBe(true);
    expect(canApplyExpiration("2026-03-10", "2026-03-10")).toBe(false);
    expect(canApplyExpiration("2026-03-11", "2026-03-10")).toBe(false);
  });
  it.each(["2025-02-29", "31/04/2026", "2026-13-01", "10/3/2026"])("rejeita data inválida %s", (date) => {
    expect(parsePlanDate(date)).toBeNull();
    expect(() => planStatus(date, "2026-03-10")).toThrow(RangeError);
  });
});

describe("renovações", () => {
  it("usa o vencimento mais recente e preserva os demais como histórico", () => {
    const older = { studentId: "a", vencimento: "2025-12-31" };
    const newer = { studentId: "a", vencimento: "2026-03-10" };
    expect(selectLatestByStudent([older, newer])).toEqual([{ studentId: "a", latest: newer, history: [older] }]);
  });
  it("desempata pela primeira linha", () => {
    const a = { studentId: "a", vencimento: "2026-03-10", plano: "A" };
    const b = { ...a, plano: "B" };
    expect(selectLatestByStudent([a, b])[0]).toEqual({ studentId: "a", latest: a, history: [b] });
  });
});

describe("CSV", () => {
  const header = "nome;telefone;plano_atual;data_compra;vencimento";
  it("aceita BOM, UTF-8, datas brasileiras e compra vazia", () => {
    expect(parsePlanCsv(`\uFEFF${header}\r\nJoão;11987654321;Anual;01/03/2026;2027-03-01\r\nAna;;Mensal;;10/04/2026`)).toEqual({
      errors: [],
      rows: [
        { line: 2, nome: "João", telefone: "11987654321", plano_atual: "Anual", data_compra: "2026-03-01", vencimento: "2027-03-01" },
        { line: 3, nome: "Ana", telefone: "", plano_atual: "Mensal", data_compra: null, vencimento: "2026-04-10" },
      ],
    });
  });
  it("aceita aspas, separador e quebra dentro do campo", () => {
    const parsed = parsePlanCsv(`${header}\n"Ana ""Bia""";;"Anual;\nKit";;2026-04-10`);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({ nome: 'Ana "Bia"', plano_atual: "Anual;\nKit" });
  });
  it.each(["", "nome;telefone;vencimento", `${header};nome`])("rejeita cabeçalho inválido", (csv) => {
    expect(parsePlanCsv(csv).errors).toHaveLength(1);
    expect(parsePlanCsv(csv).rows).toEqual([]);
  });
  it("mostra erro por linha sem descartar as válidas", () => {
    const parsed = parsePlanCsv([header, "Ana;;Mensal;;31/02/2026", "Pedro;123", ";;Mensal;;2026-04-10", "João;;Mensal;;2026-06-10"].join("\n"));
    expect(parsed.errors.map((error) => error.line)).toEqual([2, 3, 4]);
    expect(parsed.rows.map((row) => row.nome)).toEqual(["João"]);
  });
});
