import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  adherence7,
  buildPanelRow,
  groupBy,
  isRealActivity,
  crmAssertStudent,
  crmRoles,
  fetchAll,
  maxIso,
  applyInactivity,
  summarizeInactivity,
} from "@/lib/crm-data";
import { computeAlerts } from "@/lib/crm-alerts";
import { addDaysIso, todayInBrasilia } from "@/lib/tz";
import { daysUntilPlanExpiration, planStatus } from "@/lib/plan-match";

export const getTrainerPanel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { isAdmin } = await crmRoles(context);
    const today = todayInBrasilia();
    const since30 = addDaysIso(today, -29);
    const since7 = addDaysIso(today, -6);

    let staffIds: string[] = [];
    if (isAdmin) {
      const staffRoles = await fetchAll("id", () =>
        supabase
          .from("user_roles")
          .select("user_id")
          .in("role", ["treinador", "admin"]),
      );
      staffIds = Array.from(new Set(staffRoles.map((r: any) => r.user_id as string)));
    }
    const students = await fetchAll("id", () => {
      let q = supabase
        .from("profiles")
        .select("id,full_name,email,trainer_id");
      if (!isAdmin) {
        q = q.eq("trainer_id", userId);
      } else if (staffIds.length) {
        q = q.not("id", "in", `("${staffIds.join('","')}")`);
      }
      return q;
    });
    const ids = (students ?? []).map((s: any) => s.id);

    const trainerNames = new Map<string, string>();
    if (isAdmin) {
      const trainerIds = Array.from(
        new Set(
          (students ?? [])
            .map((s: any) => s.trainer_id as string | null)
            .filter((v: string | null): v is string => Boolean(v)),
        ),
      );
      if (trainerIds.length) {
        const { data: trainerProfiles } = await supabase
          .from("profiles")
          .select("id,full_name,email")
          .in("id", trainerIds);
        for (const t of (trainerProfiles ?? []) as any[]) {
          trainerNames.set(t.id, t.full_name || t.email || "(sem nome)");
        }
      }
    }
    const trainersList: { id: string; full_name: string }[] = Array.from(
      trainerNames.entries(),
    )
      .map(([id, full_name]) => ({ id, full_name }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    if (!ids.length)
      return { rows: [] as ReturnType<typeof applyInactivity>[], today, isAdmin: Boolean(isAdmin), trainers: trainersList };


    const [logs, weights, crms, noteDates, streaks, structured, trainingPlans, diets, neutrals, inactivity, managedPlans] =
      await Promise.all([
        fetchAll("id", () =>
          supabase
            .from("daily_logs")
            .select("id,student_id,log_date,daily_score,water_ml,trained,rest_day,meal_checks(done)")
            .gte("log_date", since30),
        ),
        fetchAll("id", () =>
          supabase
            .from("weight_entries")
            .select("id,student_id,entry_date")
            .gte("entry_date", since30),
        ),
        fetchAll("student_id", () => supabase.from("student_crm").select("*")),
        supabase.rpc("get_latest_note_dates").then(({ data, error }: any) => {
          if (error) throw new Error(error.message);
          return (data ?? []) as { student_id: string; last_date: string | null }[];
        }),
        fetchAll("student_id", () =>
          supabase.from("streaks").select("student_id,current_streak"),
        ),
        fetchAll("student_id", () =>
          supabase.from("structured_training_plans").select("student_id"),
        ),
        fetchAll("id", () =>
          supabase.from("training_plans").select("id,student_id").eq("active", true),
        ),
        fetchAll("student_id", () =>
          supabase.from("diet_prescriptions").select("student_id"),
        ),
        fetchAll(["student_id", "log_date"], () =>
          supabase
            .from("registro_neutral_days")
            .select("student_id,log_date")
            .eq("enabled", true)
            .gte("log_date", since7),
        ),
        fetchAll("student_id", () =>
          supabase.from("student_inactivity").select("student_id,inativo_desde,motivo"),
        ),
        fetchAll("student_id", () => supabase.rpc("get_managed_student_plans")),
      ]);
    const managedPlanBy = new Map(managedPlans.map((plan: any) => [plan.student_id, plan]));
    const inactBy = new Map((inactivity as any[]).map((i) => [i.student_id as string, i]));

    const logsBy = groupBy(logs as any[], (l) => l.student_id);
    const neutralBy = groupBy(neutrals as any[], (n) => n.student_id);
    const lastWeightBy = new Map<string, string | null>();
    for (const w of weights as any[]) lastWeightBy.set(w.student_id, maxIso(lastWeightBy.get(w.student_id) ?? null, w.entry_date));
    const crmBy = new Map((crms as any[]).map((c) => [c.student_id as string, c]));
    const noteBy = new Map(noteDates.map((n) => [n.student_id, n.last_date]));
    const streakBy = new Map((streaks as any[]).map((st) => [st.student_id as string, Number(st.current_streak ?? 0) || 0]));
    const planSet = new Set<string>([
      ...(structured as any[]).map((p) => p.student_id),
      ...(trainingPlans as any[]).map((p) => p.student_id),
      ...(diets as any[]).map((p) => p.student_id),
    ]);

    const rows = (students ?? []).map((s: any) => {
      const myLogs = logsBy.get(s.id) ?? [];
      const lastLog = myLogs
        .filter(isRealActivity)
        .reduce<string | null>((acc, l) => maxIso(acc, l.log_date), null);
      const adesao7 = adherence7(
        myLogs,
        (neutralBy.get(s.id) ?? []).map((n: any) => n.log_date),
        since7,
        today,
      );
      const managedPlan: any = managedPlanBy.get(s.id);
      const row = {
        ...buildPanelRow(
          { id: s.id, full_name: s.full_name, email: s.email },
          {
            crm: crmBy.get(s.id) ?? null,
            lastActivity: maxIso(lastLog, lastWeightBy.get(s.id) ?? null),
            lastFeedback: noteBy.get(s.id) ?? null,
            adesao7,
            streak: streakBy.get(s.id) ?? 0,
            hasPlan: planSet.has(s.id),
          },
          today,
        ),
        trainer_id: (s.trainer_id as string | null) ?? null,
        trainer_name: s.trainer_id ? (trainerNames.get(s.trainer_id) ?? null) : null,
        plano: managedPlan?.plano ?? null,
        vencimento: managedPlan?.vencimento ?? null,
        vencimento_status: planStatus(managedPlan?.vencimento ?? null, today),
        dias_para_vencer: managedPlan?.vencimento ? daysUntilPlanExpiration(managedPlan.vencimento, today) : null,
      };
      return applyInactivity(row, inactBy.get(s.id) ?? null);
    });

    rows.sort((a, b) => b.urgencia - a.urgencia || a.full_name.localeCompare(b.full_name));
    return {
      rows,
      today,
      isAdmin,
      trainers: isAdmin
        ? Array.from(trainerNames.entries())
            .map(([id, full_name]) => ({ id, full_name }))
            .sort((a, b) => a.full_name.localeCompare(b.full_name))
        : [],
    };
  });


export const getStudentBordo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ studentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const { supabase } = context;
    const studentId = data.studentId;
    const today = todayInBrasilia();
    const since7 = addDaysIso(today, -6);
    const since30 = addDaysIso(today, -29);

    const [
      { data: crm },
      { data: notes },
      { data: logs },
      { data: neutralRows },
      { data: weight },
      { data: streak },
      { data: structured },
      { data: trainingPlan },
      { data: diet },
      { data: inactivity },
    ] = await Promise.all([
      supabase.from("student_crm").select("*").eq("student_id", studentId).maybeSingle(),
      supabase
        .from("student_notes")
        .select("*")
        .eq("student_id", studentId)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(300),
      supabase
        .from("daily_logs")
        .select("log_date,daily_score,water_ml,trained,rest_day,meal_checks(done)")
        .eq("student_id", studentId)
        .gte("log_date", since30)
        .order("log_date", { ascending: false }),
      supabase
        .from("registro_neutral_days")
        .select("log_date")
        .eq("student_id", studentId)
        .eq("enabled", true)
        .gte("log_date", since30),
      supabase
        .from("weight_entries")
        .select("weight_kg,entry_date")
        .eq("student_id", studentId)
        .order("entry_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("streaks")
        .select("current_streak,longest_streak,shields")
        .eq("student_id", studentId)
        .maybeSingle(),
      supabase
        .from("structured_training_plans")
        .select("student_id")
        .eq("student_id", studentId)
        .maybeSingle(),
      supabase
        .from("training_plans")
        .select("id")
        .eq("student_id", studentId)
        .eq("active", true)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("diet_prescriptions")
        .select("student_id")
        .eq("student_id", studentId)
        .maybeSingle(),
      supabase
        .from("student_inactivity")
        .select("inativo_desde,motivo")
        .eq("student_id", studentId)
        .maybeSingle(),
    ]);

    const allLogs = (logs ?? []) as any[];
    const neutralDates = ((neutralRows ?? []) as any[]).map((n) => n.log_date as string);
    // Mesmos critérios do painel: dias sem registro contam 0; neutros e descanso saem da conta.
    const adesao7 = adherence7(allLogs, neutralDates, since7, today);
    const neutral30 = new Set(neutralDates);
    const rest30 = new Set(allLogs.filter((l) => l.rest_day && !neutral30.has(l.log_date)).map((l) => l.log_date));
    const denom30 = 30 - neutral30.size - rest30.size;
    const adesao30 = denom30 > 0
      ? allLogs
          .filter((l) => !neutral30.has(l.log_date) && !rest30.has(l.log_date))
          .reduce((sum: number, l) => sum + (Number(l.daily_score ?? 0) || 0), 0) / denom30
      : null;
    const lastActivity = maxIso(
      allLogs.find(isRealActivity)?.log_date ?? null,
      weight?.entry_date ?? null,
    );
    const lastNote = (notes ?? [])[0]?.data ?? null;
    const hasPlan = Boolean(structured || trainingPlan || diet);

    const alerts = computeAlerts(
      {
        lastActivity,
        lastFeedback: lastNote,
        adesao7,
        proximoCheckin: (crm as any)?.proximo_checkin ?? null,
        hasPlan,
      },
      today,
    );

    return {
      today,
      crm: crm ?? null,
      notes: notes ?? [],
      inatividade: (inactivity as { inativo_desde: string; motivo: string | null } | null) ?? null,
      alerts: inactivity ? [] : alerts,
      resumo: {
        streak: Number(streak?.current_streak ?? 0) || 0,
        longest: Number(streak?.longest_streak ?? 0) || 0,
        shields: Number(streak?.shields ?? 0) || 0,
        adesao7,
        adesao30,
        lastWeight: weight ? Number(weight.weight_kg) : null,
        lastWeightDate: weight?.entry_date ?? null,
        lastActivity,
        hasPlan,
      },
    };
  });

export const saveStudentCrm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: z.string().uuid(),
        objetivo: z.string().max(2000).nullable().optional(),
        restricoes: z.string().max(2000).nullable().optional(),
        plano_tipo: z.enum(["mensal", "trimestral", "semestral"]).nullable().optional(),
        data_inicio: z.string().max(10).nullable().optional(),
        proximo_checkin: z.string().max(10).nullable().optional(),
        status: z
          .enum([
            "ativo",
            "aguardando_checkin",
            "aguardando_resposta",
            "plano_a_montar",
          ])
          .optional(),
        whatsapp_grupo_url: z.string().trim().max(500).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const url = data.whatsapp_grupo_url?.trim() || null;
    if (url && !/^https?:\/\//i.test(url)) {
      throw new Error("O link do grupo deve começar com https://");
    }
    const { studentId, ...rest } = data;
    const payload: Record<string, unknown> = { student_id: studentId };
    for (const [k, v] of Object.entries(rest)) {
      if (v !== undefined) payload[k] = v === "" ? null : v;
    }
    if (url !== undefined) payload["whatsapp_grupo_url"] = url;
    const { error } = await context.supabase
      .from("student_crm")
      .upsert(payload as any, { onConflict: "student_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addStudentNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: z.string().uuid(),
        categoria: z
          .enum(["dieta", "treino", "saude", "sono", "feedback", "ajuste", "geral"])
          .default("geral"),
        texto: z.string().trim().min(1).max(4000),
        data: z.string().max(10).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const { error } = await context.supabase.from("student_notes").insert({
      student_id: data.studentId,
      trainer_id: context.userId,
      categoria: data.categoria,
      texto: data.texto,
      ...(data.data ? { data: data.data } : {}),
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteStudentNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ studentId: z.string().uuid(), id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const { error } = await context.supabase
      .from("student_notes")
      .delete()
      .eq("id", data.id)
      .eq("student_id", data.studentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setStudentInactive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: z.string().uuid(),
        inativo: z.boolean(),
        motivo: z.string().trim().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const { supabase, userId } = context;
    const today = todayInBrasilia();
    const motivo = data.motivo?.trim() || null;
    if (data.inativo) {
      // Sem UPDATE na tabela: remarcar = apagar e inserir de novo.
      const { error: delErr } = await supabase
        .from("student_inactivity")
        .delete()
        .eq("student_id", data.studentId);
      if (delErr) throw new Error(delErr.message);
      const { error } = await supabase.from("student_inactivity").insert({
        student_id: data.studentId,
        inativo_desde: today,
        motivo,
        marcado_por: userId,
      });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("student_inactivity")
        .delete()
        .eq("student_id", data.studentId);
      if (error) throw new Error(error.message);
    }
    const texto = data.inativo
      ? `Marcado como INATIVO — motivo: ${motivo ?? "não informado"}`
      : "Reativado";
    const { error: noteErr } = await supabase.from("student_notes").insert({
      student_id: data.studentId,
      trainer_id: userId,
      categoria: "geral",
      texto,
      data: today,
    } as any);
    if (noteErr) throw new Error(noteErr.message);
    return { ok: true, inativo: data.inativo, inativo_desde: data.inativo ? today : null };
  });

/** Contagem de inativos por treinador, feita no banco (COUNT ... GROUP BY). Só admin. */
export const getInactivityCounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { isAdmin } = await crmRoles(context);
    if (!isAdmin) throw new Error("Apenas administradores.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("get_inactivity_counts" as never);
    if (error) throw new Error(error.message);
    return summarizeInactivity((data ?? []) as any[]);
  });
