import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  rows: {} as Record<string, any[]>,
  writes: [] as { table: string; admin: boolean; payload: any }[],
  rpcCalls: [] as { name: string; args: any; admin: boolean }[],
  authWrites: [] as any[],
  calls: 0,
  handlers: new WeakMap<Function, (args: any) => Promise<any>>(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (input: unknown): any => input;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => { validate = fn; return builder; },
      handler: (fn: any) => {
        const transport = () => { throw new Error("Unit tests must invoke the internal handler, not server transport"); };
        db.handlers.set(transport, (args: any) => fn({ ...args, data: validate(args.data) }));
        return transport;
      },
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

function client(admin: boolean, userId: string) {
  return {
    auth: { admin: { updateUserById: async (id: string, payload: any) => {
      db.authWrites.push({ id, payload }); return { error: null };
    } } },
    rpc: async (name: string, args: any) => {
      db.calls++;
      db.rpcCalls.push({ name, args, admin });
      if (name === "add_registro_water") {
        const row = db.rows["daily_logs"]?.find(r => r.id === args.p_log_id && r.student_id === userId);
        if (!row) return { error: { message: "Registro não encontrado" } };
        row.water_ml += args.p_delta;
        return { error: null };
      }
      if (name === "registro_day_snapshot") {
        const t = (n: string) => db.rows[n] ?? [];
        const log = t("daily_logs").find(r => r.student_id === args._student && r.log_date === args._date) ?? null;
        const weights = t("weight_entries").filter(r => r.student_id === args._student)
          .sort((a, b) => String(b.entry_date).localeCompare(String(a.entry_date)));
        return { data: {
          profile: t("profiles").find(r => r.id === args._student) ?? null,
          latest_weight: weights[0] ?? null,
          diet: t("diet_prescriptions").find(r => r.student_id === args._student)?.data ?? null,
          proximo_checkin: t("student_crm").find(r => r.student_id === args._student)?.proximo_checkin ?? null,
          log: log ? { ...log } : null,
          checks: log ? t("meal_checks").filter(r => r.daily_log_id === log.id).map(r => ({ ...r })) : [],
          neutral_days: t("registro_neutral_days").filter(r => r.student_id === args._student && r.enabled).map(r => ({ log_date: r.log_date })),
          streak: t("streaks").find(r => r.student_id === args._student) ?? null,
        }, error: null };
      }
      return { data: [{ student_id: args._caller, is_self: true }], error: null };
    },
    from: (table: string) => {
      db.calls++;
      let mode = "select", payload: any, options: any;
      const filters: ((row: any) => boolean)[] = [];
      const run = () => {
        const rows = db.rows[table] ?? (db.rows[table] = []);
        const found = rows.filter(r => filters.every(f => f(r)));
        if (mode !== "select") {
          db.writes.push({ table, admin, payload });
          if (!admin && ((table === "streaks") ||
            (table === "daily_logs" && (mode === "upsert" || "daily_score" in payload)) ||
            (table === "profiles" && ("initial_weight_kg" in payload || "trainer_id" in payload)))) {
            throw new Error("Protected write attempted with authenticated client");
          }
          if (mode === "update") found.forEach(r => Object.assign(r, payload));
          if (mode === "upsert") {
            const keys = String(options?.onConflict ?? "id").split(",");
            const affected: any[] = [];
            for (const item of Array.isArray(payload) ? payload : [payload]) {
              const existing = rows.find(r => keys.every(k => r[k] === item[k]));
              if (existing) { if (!options?.ignoreDuplicates) Object.assign(existing, item); affected.push(existing); }
              else { const row = { id: `row-${rows.length}`, water_ml: 0, trained: false,
                rest_day: false, daily_score: 0, done: false, rating: 0, ...item }; rows.push(row); affected.push(row); }
            }
            return { data: affected, error: null };
          }
        }
        return { data: found, error: null };
      };
      const query: any = {
        select: () => query,
        eq: (key: string, value: any) => { filters.push(r => r[key] === value); return query; },
        in: (key: string, values: any[]) => { filters.push(r => values.includes(r[key])); return query; },
        lte: (key: string, value: any) => { filters.push(r => r[key] <= value); return query; },
        order: () => query, limit: () => query, range: () => query,
        update: (value: any) => { mode = "update"; payload = value; return query; },
        upsert: (value: any, opts: any) => { mode = "upsert"; payload = value; options = opts; return query; },
        single: async () => { const result = run(); return { ...result, data: result.data[0] ?? null }; },
        maybeSingle: async () => { const result = run(); return { ...result, data: result.data[0] ?? null }; },
        then: (resolve: any, reject: any) => Promise.resolve().then(run).then(resolve, reject),
      };
      return query;
    },
  };
}

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: client(true, "service") }));

import { ackMilestone, addWater, getMyDayRegistro, saveStudentAnamnese, setNeutralDays, setTrained, upsertMealCheck } from "./registro.functions";
import { addRegistroDays } from "./registro-rules";
import { assignStudentTrainer, updateStudentProfile } from "./squad.functions";
import { getLeaderboard, getTrainerLeaderboard } from "./leaderboard.functions";

const studentId = "11111111-1111-4111-8111-111111111111";
const trainerId = "22222222-2222-4222-8222-222222222222";
const adminId = "33333333-3333-4333-8333-333333333333";
const mealId = "44444444-4444-4444-8444-444444444444";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const context = (id: string) => ({ userId: id, supabase: client(false, id) });
// Capture the handler registered with the builder and preserve its input validator.
// Calling a server-function transport here is deliberately an error.
const invoke = (fn: Function, id: string, data: any = {}) => {
  const handler = db.handlers.get(fn);
  if (!handler) throw new Error("Internal handler was not registered");
  return handler({ context: context(id), data });
};

beforeEach(() => {
  db.rows = {
    profiles: [{ id: studentId, trainer_id: trainerId, email: "student@example.test", initial_weight_kg: 60, water_ml_per_kg: 50 }],
    user_roles: [{ user_id: studentId, role: "aluno" }, { user_id: trainerId, role: "treinador" }, { user_id: adminId, role: "admin" }],
    diet_prescriptions: [{ student_id: studentId, data: { refeicoes: [{ nome: "Almoço" }] } }],
    daily_logs: [], meal_checks: [], streaks: [], registro_neutral_days: [], weight_entries: [], student_crm: [],
  };
  db.writes = []; db.rpcCalls = []; db.authWrites = [];
});

describe("registration speed", () => {
  it("a tap that does not cross 80% uses at most 4 database calls", async () => {
    await invoke(addWater, studentId, { date: today, deltaMl: 250 });
    db.calls = 0;
    await invoke(addWater, studentId, { date: today, deltaMl: 250 });
    expect(db.calls).toBeLessThanOrEqual(4);
    db.calls = 0;
    await invoke(setTrained, studentId, { date: today, trained: true });
    expect(db.calls).toBeLessThanOrEqual(4);
  });
});

describe("registration security server boundaries", () => {
  it("allows a student to mark exactly seven days back, but rejects eight before writing", async () => {
    const sevenDaysBack = addRegistroDays(today, -7);
    await invoke(setNeutralDays, studentId, { startDate: sevenDaysBack, endDate: sevenDaysBack, enabled: true });
    expect(db.rows["registro_neutral_days"]?.[0]?.log_date).toBe(sevenDaysBack);
    db.writes = [];
    const eightDaysBack = addRegistroDays(today, -8);
    await expect(invoke(setNeutralDays, studentId, { startDate: eightDaysBack, endDate: eightDaysBack, enabled: true })).rejects.toThrow("7 dias");
    expect(db.writes).toHaveLength(0);
  });
  it("keeps assigned trainer and admin access to older neutral days", async () => {
    for (const staffId of [trainerId, adminId]) {
      await invoke(setNeutralDays, staffId, { studentId, startDate: "2025-01-01", endDate: "2025-01-01", enabled: true });
      expect(db.rows["registro_neutral_days"]?.[0]?.log_date).toBe("2025-01-01");
      expect(db.rows["registro_neutral_days"]?.[0]?.created_by).toBe(staffId);
    }
  });
  it("opening the day writes nothing and lists prescribed meals as unchecked", async () => {
    const day = await invoke(getMyDayRegistro, studentId, { date: today });
    expect(db.writes).toHaveLength(0);
    expect(db.rows["daily_logs"]).toHaveLength(0);
    expect(day.meals).toEqual([{ id: "0:Almoço", meal_name: "Almoço", order_index: 0, done: false, rating: 0 }]);
  });
  it("first real action creates the JWT student's log; water, training and meal save score and streak", async () => {
    await invoke(addWater, studentId, { date: today, deltaMl: 3000, studentId: trainerId });
    await invoke(setTrained, studentId, { date: today, trained: true });
    const result = await invoke(upsertMealCheck, studentId, { date: today, mealName: "Almoço", rating: 5, done: true });
    expect(db.rows["daily_logs"]).toHaveLength(1);
    expect(db.rows["daily_logs"]?.[0]?.student_id).toBe(studentId);
    expect(result.score).toBe(100);
    expect(result.day.streak.current_streak).toBe(1);
    expect(db.rows["meal_checks"]).toHaveLength(1);
    const reopened = await invoke(getMyDayRegistro, studentId, { date: today });
    expect(reopened.log.daily_score).toBe(100);
    expect(reopened.meals[0]?.done).toBe(true);
    expect(reopened.meals[0]?.rating).toBe(5);
  });
  it("rejects meals that are not in the student's diet", async () => {
    await expect(invoke(upsertMealCheck, studentId, { date: today, mealName: "Pizza", done: true })).rejects.toThrow("não encontrada");
    expect(db.rows["daily_logs"]).toHaveLength(0);
  });
  it("rejects dates outside today plus the preceding seven days before privileged creation", async () => {
    await expect(invoke(addWater, studentId, { date: "2000-01-01", deltaMl: 250 })).rejects.toThrow("sete dias anteriores");
    expect(db.writes).toHaveLength(0);
  });
  it("acknowledges milestones only on the JWT student's streak", async () => {
    db.rows["streaks"] = [{ student_id: studentId, last_milestone: 0 }, { student_id: trainerId, last_milestone: 0 }];
    await invoke(ackMilestone, studentId, { milestone: 7, studentId: trainerId });
    expect(db.rows["streaks"]?.[0]?.last_milestone).toBe(7);
    expect(db.rows["streaks"]?.[1]?.last_milestone).toBe(0);
    expect(db.writes[0]?.admin).toBe(true);
  });
  it("allows assigned trainers to save anamnese through admin after the ownership guard", async () => {
    await invoke(saveStudentAnamnese, trainerId, { studentId, initial_weight_kg: 70, water_ml_per_kg: 40 });
    expect(db.rows["profiles"]?.[0]?.initial_weight_kg).toBe(70);
    expect(db.rows["profiles"]?.[0]?.water_ml_per_kg).toBe(40);
    expect(db.writes[0]?.admin).toBe(true);
  });
  it("denies student anamnese edits before any privileged write", async () => {
    await expect(invoke(saveStudentAnamnese, studentId, { studentId, initial_weight_kg: 70 })).rejects.toThrow();
    expect(db.writes).toHaveLength(0);
  });
  it("keeps trainer reassignment admin-only after restricting profile column grants", async () => {
    await expect(invoke(assignStudentTrainer, trainerId, { studentId, trainerId: null })).rejects.toThrow();
    expect(db.writes).toHaveLength(0);
    await invoke(assignStudentTrainer, adminId, { studentId, trainerId: null });
    expect(db.rows["profiles"]?.[0]?.trainer_id).toBeNull();
    expect(db.writes[0]?.admin).toBe(true);
  });
});

describe("login and leaderboard security", () => {
  it("rejects trainer login email changes with the requested error before any writes", async () => {
    await expect(invoke(updateStudentProfile, trainerId, { studentId, full_name: "Aluno", email: "changed@example.test" }))
      .rejects.toThrow("Apenas o admin pode alterar o e-mail de login.");
    expect(db.authWrites).toHaveLength(0);
    expect(db.writes).toHaveLength(0);
  });
  it("keeps ordinary trainer name and phone edits without touching login", async () => {
    await invoke(updateStudentProfile, trainerId, { studentId, full_name: "Aluno", phone: "11999999999", email: "student@example.test" });
    expect(db.rows["profiles"]?.[0]?.phone).toBe("11999999999");
    expect(db.authWrites).toHaveLength(0);
  });
  it("allows admins to change the student's login email", async () => {
    await invoke(updateStudentProfile, adminId, { studentId, full_name: "Aluno", email: "changed@example.test" });
    expect(db.authWrites).toEqual([{ id: studentId, payload: { email: "changed@example.test", email_confirm: true } }]);
    expect(db.rows["profiles"]?.[0]?.email).toBe("changed@example.test");
  });
  it("ignores spoofed leaderboard callers and sends only the JWT identity through the service client", async () => {
    await invoke(getLeaderboard, studentId, { period: "weekly", _caller: adminId });
    expect(db.rpcCalls).toEqual([{ name: "get_leaderboard", args: { _caller: studentId, _period: "weekly" }, admin: true }]);
  });
  it("denies trainer ranking to students before calling the privileged RPC", async () => {
    await expect(invoke(getTrainerLeaderboard, studentId, { period: "monthly" })).rejects.toThrow("Apenas administradores.");
    expect(db.rpcCalls).toHaveLength(0);
  });
});