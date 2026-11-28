import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyInactivity, summarizeInactivity, voltouARegistrar, type PanelRow } from "./crm-data";

const h = vi.hoisted(() => ({ handlers: new Map<string, (a: any) => Promise<any>>(), order: 0 }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (i: unknown): any => i;
    const b: any = {
      middleware: () => b,
      inputValidator: (fn: any) => ((validate = fn), b),
      handler: (fn: any) => {
        const t = () => { throw new Error("use handler"); };
        (t as any).run = (args: any) => fn({ ...args, data: validate(args.data) });
        return t;
      },
    };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const sql = readFileSync("drizzle/migrations/0011_student_inactivity.sql", "utf8");
const policies = sql.match(/CREATE POLICY[\s\S]*?;/g) ?? [];

/** Mini banco que aplica as mesmas regras das policies (treinador dono ou admin; aluno nada). */
type Db = { profiles: { id: string; trainer_id: string | null }[]; roles: Record<string, string[]>; inactivity: any[]; notes: any[] };
function makeCtx(db: Db, userId: string) {
  const isAdmin = () => (db.roles[userId] ?? []).includes("admin");
  const owns = (sid: string) => db.profiles.find((p) => p.id === sid)?.trainer_id === userId;
  const allowed = (sid: string) => isAdmin() || owns(sid);
  const from = (table: string) => {
    const filters: [string, any][] = [];
    const q: any = {
      select: () => q,
      eq: (c: string, v: any) => (filters.push([c, v]), q),
      in: () => q,
      maybeSingle: async () => {
        if (table === "profiles") return { data: db.profiles.find((p) => p.id === filters[0]?.[1]) ?? null, error: null };
        return { data: null, error: null };
      },
      then: (res: any) => {
        if (table === "user_roles") return Promise.resolve({ data: (db.roles[userId] ?? []).map((role) => ({ role })), error: null }).then(res);
        if (table === "student_inactivity") return Promise.resolve({ data: db.inactivity.filter((r) => allowed(r.student_id)), error: null }).then(res);
        return Promise.resolve({ data: [], error: null }).then(res);
      },
      delete: () => ({
        eq: async (_c: string, sid: string) => {
          db.inactivity = db.inactivity.filter((r) => !(r.student_id === sid && allowed(sid)));
          return { error: null };
        },
      }),
      insert: async (row: any) => {
        if (table === "student_inactivity") {
          if (!allowed(row.student_id)) return { error: { message: "new row violates row-level security policy" } };
          db.inactivity.push(row);
        } else if (table === "student_notes") db.notes.push(row);
        return { error: null };
      },
    };
    return q;
  };
  return { supabase: { from }, userId };
}

let db: Db;
beforeEach(() => {
  db = {
    profiles: [
      { id: "11111111-1111-4111-8111-111111111111", trainer_id: "t-a" },
      { id: "22222222-2222-4222-8222-222222222222", trainer_id: "t-b" },
    ],
    roles: { "t-a": ["treinador"], "t-b": ["treinador"], adm: ["admin"], aluno1: ["aluno"] },
    inactivity: [],
    notes: [],
  };
});
const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";

async function setInactive(userId: string, data: any) {
  const { setStudentInactive } = await import("./crm.functions");
  return (setStudentInactive as any).run({ data, context: makeCtx(db, userId) });
}

describe("marcar e reativar aluno", () => {
  it("treinador marca e reativa o próprio aluno, com nota automática", async () => {
    await setInactive("t-a", { studentId: S1, inativo: true, motivo: "Não responde mensagens" });
    expect(db.inactivity).toHaveLength(1);
    expect(db.inactivity[0]).toMatchObject({ student_id: S1, motivo: "Não responde mensagens", marcado_por: "t-a" });
    expect(db.notes[0]).toMatchObject({ categoria: "geral", texto: "Marcado como INATIVO — motivo: Não responde mensagens" });
    await setInactive("t-a", { studentId: S1, inativo: false });
    expect(db.inactivity).toHaveLength(0);
    expect(db.notes[1].texto).toBe("Reativado");
  });

  it("treinador NÃO consegue marcar aluno de outro treinador", async () => {
    await expect(setInactive("t-a", { studentId: S2, inativo: true })).rejects.toThrow(/Forbidden/);
    expect(db.inactivity).toHaveLength(0);
    expect(db.notes).toHaveLength(0);
  });

  it("aluno não consegue chamar a função", async () => {
    await expect(setInactive("aluno1", { studentId: S1, inativo: true })).rejects.toThrow(/Forbidden/);
  });

  it("admin marca qualquer aluno", async () => {
    await setInactive("adm", { studentId: S2, inativo: true });
    expect(db.inactivity.map((r) => r.student_id)).toEqual([S2]);
  });

  it("motivo acima de 500 caracteres é recusado", async () => {
    await expect(setInactive("t-a", { studentId: S1, inativo: true, motivo: "x".repeat(501) })).rejects.toThrow();
  });
});

describe("policies de student_inactivity", () => {
  it("só existem policies de treinador dono e admin; nenhuma para o aluno", () => {
    expect(policies).toHaveLength(6);
    for (const p of policies) {
      expect(p).toMatch(/app_private\.trainer_owns_student\(auth\.uid\(\), student_id\)|app_private\.has_role\(auth\.uid\(\), 'admin'::app_role\)/);
      expect(p).not.toMatch(/student_id = auth\.uid\(\)/);
      expect(p).not.toMatch(/FOR (UPDATE|ALL)/);
    }
  });
  it("aluno logado lê vazio, inclusive a própria linha (RLS)", () => {
    db.inactivity.push({ student_id: "aluno1", inativo_desde: "2026-11-01" });
    let rows: any[] = [];
    makeCtx(db, "aluno1").supabase.from("student_inactivity").select().then((r: any) => (rows = r.data));
    return Promise.resolve().then(() => expect(rows).toEqual([]));
  });
  it("aluno não insere nem apaga linhas", async () => {
    db.inactivity.push({ student_id: S1, inativo_desde: "2026-11-01" });
    const c = makeCtx(db, "aluno1").supabase;
    const ins = await c.from("student_inactivity").insert({ student_id: "aluno1", inativo_desde: "2026-11-01" });
    expect(ins.error).toBeTruthy();
    await c.from("student_inactivity").delete().eq("student_id", S1);
    expect(db.inactivity).toHaveLength(1);
  });
  it("ranking e média por treinador excluem inativos", () => {
    const fns = sql.split("CREATE OR REPLACE FUNCTION app_private.").slice(1);
    expect(fns).toHaveLength(2);
    for (const f of fns) expect(f).toMatch(/NOT EXISTS \(SELECT 1 FROM public\.student_inactivity si WHERE si\.student_id = p\.id\)/);
  });
  it("contagem por treinador só pelo service_role", () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_inactivity_counts\(\) FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/GROUP BY p\.trainer_id/);
  });
});

describe("regras do painel", () => {
  const base = { id: "x", full_name: "X", email: "", status: "ativo", objetivo: null, plano_tipo: null, whatsapp_grupo_url: null,
    lastActivity: "2026-11-20", lastFeedback: null, adesao7: 10, streak: 0, proximoCheckin: null, hasPlan: true,
    alerts: [{ key: "sumido", label: "Sumido", tone: "danger" }], urgencia: 50 } as unknown as PanelRow;

  it("voltouARegistrar só com atividade real depois de inativo_desde", () => {
    expect(voltouARegistrar("2026-11-10", "2026-11-11")).toBe(true);
    expect(voltouARegistrar("2026-11-10", "2026-11-10")).toBe(false);
    expect(voltouARegistrar("2026-11-10", "2026-11-01")).toBe(false);
    expect(voltouARegistrar("2026-11-10", null)).toBe(false);
  });
  it("inativo sai da urgência e dos alertas", () => {
    const r = applyInactivity(base, { inativo_desde: "2026-11-10", motivo: "Pausou" });
    expect(r).toMatchObject({ inativo: true, urgencia: 0, alerts: [], voltouARegistrar: true, motivo: "Pausou" });
    expect(applyInactivity(base, null)).toMatchObject({ inativo: false, urgencia: 50 });
  });
  it("contagem de inativos por treinador", () => {
    const s = summarizeInactivity([
      { trainer_id: "t-a", total_students: 10, inactive_students: 3 },
      { trainer_id: "t-b", total_students: "4", inactive_students: "0" },
    ]);
    expect(s.byTrainer).toEqual([
      { trainer_id: "t-a", total: 10, inativos: 3, pct: 30 },
      { trainer_id: "t-b", total: 4, inativos: 0, pct: 0 },
    ]);
    expect(s.totalInativos).toBe(3);
    expect(s.totalAlunos).toBe(14);
  });
});
