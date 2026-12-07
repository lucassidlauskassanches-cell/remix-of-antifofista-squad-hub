import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ handlers: new Map<string, (a: any) => Promise<any>>() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (i: unknown): any => i;
    const b: any = {
      middleware: () => b,
      inputValidator: (fn: any) => ((validate = fn), b),
      handler: (fn: any) => {
        const t = () => {
          throw new Error("use handler");
        };
        (t as any).run = (args: any) => fn({ ...args, data: validate(args.data) });
        return t;
      },
    };
    return b;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

type Student = {
  id: string;
  full_name: string;
  email: string;
  trainer_id: string | null;
};
type Db = {
  profiles: Student[];
  roles: Record<string, string[]>;
  inactivity: { student_id: string; inativo_desde: string }[];
  plans: { student_id: string; plano: string; vencimento: string }[];
};

/** Mini banco: aplica escopo (busca, treinador dono, exclusão da equipe) e o join de inatividade. */
function makeCtx(db: Db, userId: string) {
  const hasInact = (id: string) => db.inactivity.some((r) => r.student_id === id);
  const parseIds = (v: string) =>
    String(v)
      .replace(/[()"]/g, "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const from = (table: string) => {
    const f: [string, string, any][] = [];
    let cols = "";
    let head = false;
    const q: any = {
      select: (c: string, opts?: any) => ((cols = c), (head = Boolean(opts?.head)), q),
      eq: (c: string, v: any) => (f.push(["eq", c, v]), q),
      in: (c: string, v: any) => (f.push(["in", c, v]), q),
      or: (e: string) => (f.push(["or", "", e]), q),
      not: (c: string, _op: string, v: any) => (f.push(["notin", c, v]), q),
      is: (c: string, v: any) => (f.push(["is", c, v]), q),
      order: () => q,
      range: (a: number, b: number) => (f.push(["range", String(a), b]), q),
      maybeSingle: async () => ({ data: null, error: null }),
      then: (res: any) => Promise.resolve(run()).then(res),
    };

    const run = async () => {
      if (table === "user_roles") {
        let rows = Object.entries(db.roles).flatMap(([uid, roles]) =>
          roles.map((role) => ({ user_id: uid, role })),
        );
        for (const [kind, col, val] of f) {
          if (kind === "eq") rows = rows.filter((r) => r[col as "role" | "user_id"] === val);
          if (kind === "in") {
            const list = Array.isArray(val) ? val : parseIds(String(val));
            rows = rows.filter((r) => list.includes(r[col as "role" | "user_id"]));
          }
        }
        return { data: rows.map((r) => (cols.includes("role") ? { role: r.role } : { user_id: r.user_id })), error: null };
      }

      if (table === "student_inactivity") {
        return { data: db.inactivity.map((row) => ({ ...row })), error: null };
      }

      // profiles
      const inner = cols.includes("!inner(");
      let rows = db.profiles.map((p) => ({ ...p }));
      for (const [kind, col, val] of f) {
        if (kind === "eq") rows = rows.filter((p) => (p as any)[col] === val);
        if (kind === "notin") {
          const ids = parseIds(String(val));
          rows = rows.filter((p) => !ids.includes((p as any)[col]));
        }
        if (kind === "or") {
          const term = /ilike\.%(.+?)%/.exec(String(val))?.[1] ?? "";
          const q2 = term.toLowerCase();
          rows = rows.filter((p) => `${p.full_name} ${p.email}`.toLowerCase().includes(q2));
        }
        if (kind === "is") rows = rows.filter((p) => (val === null ? !hasInact(p.id) : hasInact(p.id)));
      }
      if (inner) rows = rows.filter((p) => hasInact(p.id));

      const count = rows.length;
      if (head) return { data: null, count, error: null };
      const r = f.find((x) => x[0] === "range");
      const page = r ? rows.slice(Number(r[1]), Number(r[2]) + 1) : rows;
      return {
        data: page.map((p) => {
          const inact = db.inactivity.find((i) => i.student_id === p.id);
          return { ...p, student_inactivity: inact ? { inativo_desde: inact.inativo_desde } : null };
        }),
        count,
        error: null,
      };
    };

    return q;
  };
  const rpc = (name: string) => {
    const run = () => {
      if (name !== "get_managed_student_plans") return { data: null, error: { message: "RPC desconhecida" } };
      const isAdmin = db.roles[userId]?.includes("admin");
      const isTrainer = db.roles[userId]?.includes("treinador");
      if (!isAdmin && !isTrainer) return { data: null, error: { message: "Forbidden" } };
      const rows = db.profiles
        .filter((profile) => !db.roles[profile.id]?.some((role) => role === "admin" || role === "treinador"))
        .filter((profile) => isAdmin || profile.trainer_id === userId)
        .map((profile) => {
          const plan = db.plans.find((row) => row.student_id === profile.id);
          return { student_id: profile.id, plano: plan?.plano ?? null, vencimento: plan?.vencimento ?? null };
        });
      return { data: rows, error: null };
    };
    const query: any = {
      order: () => query,
      range: async () => run(),
      then: (resolve: any) => Promise.resolve(run()).then(resolve),
    };
    return query;
  };
  return { supabase: { from, rpc }, userId };
}

let db: Db;
beforeEach(() => {
  db = {
    profiles: [
      { id: "s1", full_name: "Ana Silva", email: "ana@x.com", trainer_id: "t-a" },
      { id: "s2", full_name: "Bruno Costa", email: "bruno@x.com", trainer_id: "t-a" },
      { id: "s3", full_name: "Carla Dias", email: "carla@x.com", trainer_id: "t-a" },
      { id: "s4", full_name: "Ana Paula", email: "anapaula@x.com", trainer_id: "t-b" },
      { id: "s5", full_name: "Diego Luz", email: "diego@x.com", trainer_id: null },
      { id: "t-a", full_name: "Treinador A", email: "ta@x.com", trainer_id: null },
      { id: "t-b", full_name: "Treinador B", email: "tb@x.com", trainer_id: null },
      { id: "adm", full_name: "Admin", email: "adm@x.com", trainer_id: null },
    ],
    roles: { "t-a": ["treinador"], "t-b": ["treinador"], adm: ["admin"] },
    inactivity: [
      { student_id: "s1", inativo_desde: "2026-11-01" },
      { student_id: "s4", inativo_desde: "2026-11-02" },
      { student_id: "s5", inativo_desde: "2026-11-03" },
    ],
    plans: [
      { student_id: "s1", plano: "Mensal", vencimento: "2000-01-01" },
      { student_id: "s2", plano: "Anual", vencimento: "2999-01-01" },
    ],
  };
});

async function list(userId: string, data: any) {
  const { listStudents } = await import("./squad.functions");
  return (listStudents as any).run({ data, context: makeCtx(db, userId) });
}

describe("contagem de inativos na lista de alunos", () => {
  it("treinador conta só os próprios alunos", async () => {
    const r = await list("t-a", { page: 1, pageSize: 25 });
    expect(r).toMatchObject({ inativos: 1, ativos: 2, total: 3 });
    expect(r.rows.map((s: any) => s.id)).toEqual(["s1", "s2", "s3"]);
  });

  it("admin conta todos os alunos e ignora a equipe", async () => {
    const r = await list("adm", { page: 1, pageSize: 25 });
    expect(r).toMatchObject({ inativos: 3, ativos: 2, total: 5 });
  });

  it("busca reduz as duas contagens", async () => {
    const r = await list("adm", { page: 1, pageSize: 25, search: "Ana" });
    expect(r).toMatchObject({ inativos: 2, ativos: 0 });
    const t = await list("t-a", { page: 1, pageSize: 25, search: "ana" });
    expect(t).toMatchObject({ inativos: 1, ativos: 0 });
  });

  it("contagem não muda ao trocar de aba", async () => {
    const a = await list("t-a", { page: 1, pageSize: 25, inatividade: "inativos" });
    const b = await list("t-a", { page: 1, pageSize: 25, inatividade: "ativos" });
    expect(a).toMatchObject({ inativos: 1, ativos: 2 });
    expect(b).toMatchObject({ inativos: 1, ativos: 2 });
    expect(a.rows.map((s: any) => s.id)).toEqual(["s1"]);
    expect(b.rows.map((s: any) => s.id)).toEqual(["s2", "s3"]);
  });

  it("filtra vencimento antes de paginar e mantém o escopo do treinador", async () => {
    const admin = await list("adm", { page: 1, pageSize: 1, vencimento: "VENCIDO" });
    expect(admin.total).toBe(1);
    expect(admin.rows.map((s: any) => s.id)).toEqual(["s1"]);
    const trainer = await list("t-b", { page: 1, pageSize: 25, vencimento: "VENCIDO" });
    expect(trainer.total).toBe(0);
    const semData = await list("t-a", { page: 1, pageSize: 25, vencimento: "SEM_DATA" });
    expect(semData.rows.map((s: any) => s.id)).toEqual(["s3"]);
  });

  it("aluno não consegue abrir a lista", async () => {
    await expect(list("s1", { page: 1, pageSize: 25 })).rejects.toThrow(/Forbidden/);
  });
});
