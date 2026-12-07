// Helpers puros do Manual de Bordo (sem createServerFn, sem imports server-only).
import { computeAlerts, urgencia, type StudentAlert } from "@/lib/crm-alerts";

type Ctx = { supabase: any; userId: string };

export async function crmRoles(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId);
  if (error) throw new Error(`Não foi possível validar o acesso ao painel: ${error.message}`);
  const roles = (data ?? [])
    .map((r: any) => r.role)
    .filter((role: string) => role === "treinador" || role === "admin");
  if (!roles.length) throw new Error("Forbidden: treinador required");
  return { isAdmin: roles.includes("admin"), isTrainer: roles.includes("treinador") };
}

export async function crmAssertStudent(ctx: Ctx, studentId: string) {
  const { isAdmin } = await crmRoles(ctx);
  if (isAdmin) return { isAdmin: true };
  const { data, error } = await ctx.supabase
    .from("profiles")
    .select("trainer_id")
    .eq("id", studentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.trainer_id !== ctx.userId) {
    throw new Error("Forbidden: aluno não atribuído a este treinador");
  }
  return { isAdmin: false };
}

/**
 * Busca todas as linhas paginando (PostgREST limita a 1000 por chamada).
 * Exige a ordem pela chave primária (estável entre páginas) e falha em vez de
 * cortar em silêncio quando atinge o limite de páginas.
 */
export async function fetchAll(
  primaryKey: string | string[],
  build: () => any,
  maxPages = 50,
) {
  const keys = Array.isArray(primaryKey) ? primaryKey : [primaryKey];
  if (!keys.length || keys.some((k) => !k)) throw new Error("fetchAll exige a chave primária para ordenar.");
  const out: any[] = [];
  const size = 1000;
  for (let page = 0; page < maxPages; page++) {
    const from = page * size;
    let q = build();
    for (const k of keys) q = q.order(k, { ascending: true });
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
  }
  throw new Error(`Consulta excedeu ${maxPages * size} linhas; resultado seria cortado.`);
}

/**
 * Aderência de 7 dias: soma dos scores dividida pelos dias contáveis
 * (7 − neutros − descanso). Dias sem registro contam como 0.
 */
export function adherence7(
  logs: { log_date: string; daily_score: number | string | null; rest_day?: boolean | null }[],
  neutralDates: string[],
  since7: string,
  today: string,
): number | null {
  const neutral = new Set(neutralDates.filter((d) => d >= since7 && d <= today));
  const inWindow = logs.filter((l) => l.log_date >= since7 && l.log_date <= today);
  const rest = new Set(inWindow.filter((l) => l.rest_day && !neutral.has(l.log_date)).map((l) => l.log_date));
  const denom = 7 - neutral.size - rest.size;
  if (denom <= 0) return null;
  const sum = inWindow
    .filter((l) => !neutral.has(l.log_date) && !rest.has(l.log_date))
    .reduce((acc, l) => acc + (Number(l.daily_score ?? 0) || 0), 0);
  return sum / denom;
}

/** Dia com registro real: água, treino, descanso ou alguma refeição marcada. */
export function isRealActivity(l: {
  water_ml?: number | null; trained?: boolean | null; rest_day?: boolean | null;
  meal_checks?: { done: boolean | null }[] | null;
}) {
  return (l.water_ml ?? 0) > 0 || Boolean(l.trained) || Boolean(l.rest_day) ||
    (l.meal_checks ?? []).some((m) => m.done);
}

export function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/** Divide uma lista em blocos (evita URLs gigantes no filtro .in()). */
export function chunkIds(ids: string[], size = 80): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

export function maxIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

export type PanelRow = {
  id: string;
  full_name: string;
  email: string;
  trainer_id?: string | null;
  trainer_name?: string | null;
  status: string;

  objetivo: string | null;
  plano_tipo: string | null;
  whatsapp_grupo_url: string | null;
  lastActivity: string | null;
  lastFeedback: string | null;
  adesao7: number | null;
  streak: number;
  proximoCheckin: string | null;
  hasPlan: boolean;
  plano?: string | null;
  vencimento?: string | null;
  vencimento_status?: "VENCIDO" | "VENCE_EM_BREVE" | "ATIVO" | "SEM_DATA";
  dias_para_vencer?: number | null;
  alerts: StudentAlert[];
  urgencia: number;
};

export function buildPanelRow(
  base: { id: string; full_name: string; email: string },
  info: {
    crm: any | null;
    lastActivity: string | null;
    lastFeedback: string | null;
    adesao7: number | null;
    streak: number;
    hasPlan: boolean;
  },
  today: string,
): PanelRow {
  const proximoCheckin = (info.crm?.proximo_checkin as string | null) ?? null;
  const alerts = computeAlerts(
    {
      lastActivity: info.lastActivity,
      lastFeedback: info.lastFeedback,
      adesao7: info.adesao7,
      proximoCheckin,
      hasPlan: info.hasPlan,
    },
    today,
  );
  return {
    id: base.id,
    full_name: base.full_name,
    email: base.email,
    status: info.crm?.status ?? "ativo",
    objetivo: info.crm?.objetivo ?? null,
    plano_tipo: info.crm?.plano_tipo ?? null,
    whatsapp_grupo_url: info.crm?.whatsapp_grupo_url ?? null,
    lastActivity: info.lastActivity,
    lastFeedback: info.lastFeedback,
    adesao7: info.adesao7,
    streak: info.streak,
    proximoCheckin,
    hasPlan: info.hasPlan,
    alerts,
    urgencia: urgencia(alerts),
  };
}

// ===== Inatividade (marcação interna do treinador; nunca exposta ao aluno) =====
export type Inactivity = { inativo_desde: string; motivo: string | null };

/** Aluno inativo voltou a registrar quando há atividade real DEPOIS de inativo_desde. */
export function voltouARegistrar(inativoDesde: string | null, lastActivity: string | null): boolean {
  return Boolean(inativoDesde && lastActivity && lastActivity > inativoDesde);
}

/** Aplica a inatividade a uma linha do painel: sem urgência nem alertas automáticos. */
export function applyInactivity<T extends PanelRow>(row: T, inact: Inactivity | null) {
  if (!inact) return { ...row, inativo: false, inativo_desde: null, motivo: null, voltouARegistrar: false };
  return {
    ...row,
    alerts: [],
    urgencia: 0,
    inativo: true,
    inativo_desde: inact.inativo_desde,
    motivo: inact.motivo,
    voltouARegistrar: voltouARegistrar(inact.inativo_desde, row.lastActivity),
  };
}

export type InactivityCount = { trainer_id: string; total: number; inativos: number; pct: number };

export function summarizeInactivity(
  rows: { trainer_id: string | null; total_students: number | string; inactive_students: number | string }[],
): { byTrainer: InactivityCount[]; totalInativos: number; totalAlunos: number } {
  const byTrainer = rows
    .filter((r) => r.trainer_id)
    .map((r) => {
      const total = Number(r.total_students) || 0;
      const inativos = Number(r.inactive_students) || 0;
      return { trainer_id: r.trainer_id as string, total, inativos, pct: total ? Math.round((inativos / total) * 100) : 0 };
    });
  return {
    byTrainer,
    totalInativos: byTrainer.reduce((s, r) => s + r.inativos, 0),
    totalAlunos: byTrainer.reduce((s, r) => s + r.total, 0),
  };
}
