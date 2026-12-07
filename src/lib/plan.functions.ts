import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chunkIds, crmAssertStudent, fetchAll } from "@/lib/crm-data";
import {
  canApplyExpiration,
  classifyMatch,
  nameKey,
  parsePlanCsv,
  parsePlanDate,
  phoneKey,
  selectLatestByStudent,
} from "@/lib/plan-match";
import { todayInBrasilia } from "@/lib/tz";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Apenas administradores podem gerenciar importações.");
}

export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("my_plan").select("plano,vencimento").maybeSingle();
    if (error) throw new Error(error.message);
    return { plan: data ?? null, today: todayInBrasilia() };
  });

export const getStudentPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ studentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { isAdmin } = await crmAssertStudent(context, data.studentId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: plan, error } = await supabaseAdmin
      .from("student_plans")
      .select("student_id,plano,data_compra,vencimento,origem,updated_at")
      .eq("student_id", data.studentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { plan: plan ?? null, today: todayInBrasilia(), isAdmin };
  });

export const updateStudentPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      studentId: z.string().uuid(),
      plano: z.string().trim().max(120).nullable(),
      data_compra: z.string().max(10).nullable(),
      vencimento: z.string().length(10),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await crmAssertStudent(context, data.studentId);
    const vencimento = parsePlanDate(data.vencimento);
    const dataCompra = data.data_compra ? parsePlanDate(data.data_compra) : null;
    if (!vencimento) throw new Error("Vencimento inválido.");
    if (data.data_compra && !dataCompra) throw new Error("Data da compra inválida.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("student_plans").upsert({
      student_id: data.studentId,
      plano: data.plano?.trim() || null,
      data_compra: dataCompra,
      vencimento,
      origem: "manual",
      import_row_id: null,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "student_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const previewPlanImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ arquivo: z.string().trim().min(1).max(255), csv: z.string().min(1).max(5_000_000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const parsed = parsePlanCsv(data.csv);
    if (!parsed.rows.length) throw new Error(parsed.errors[0]?.message ?? "A planilha não tem linhas válidas.");
    if (parsed.rows.length > 5000) throw new Error("A planilha excede o limite de 5.000 linhas válidas.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [roles, profiles] = await Promise.all([
      fetchAll("id", () => supabaseAdmin.from("user_roles").select("user_id").eq("role", "aluno")),
      fetchAll("id", () => supabaseAdmin.from("profiles").select("id,full_name,phone,trainer_id")),
    ]);
    const studentIds = new Set(roles.map((role: any) => role.user_id));
    const students = profiles
      .filter((profile: any) => studentIds.has(profile.id))
      .map((profile: any) => ({ id: profile.id, nome: profile.full_name || "", telefone: profile.phone }));
    const matched = parsed.rows.map((row) => {
      const match = classifyMatch(row, students);
      return { ...row, studentId: match.studentId, match };
    });
    const latest = selectLatestByStudent(
      matched.flatMap((row) => row.studentId ? [row as typeof row & { studentId: string }] : []),
    );
    const historyLines = new Set(latest.flatMap((group) => group.history.map((row) => row.line)));
    const counts = { ALTA: 0, MEDIA: 0, REVISAR: 0, SEM_MATCH: 0 };
    for (const row of matched) counts[row.match.confidence]++;

    const { data: batch, error: batchError } = await supabaseAdmin
      .from("plan_import_batches")
      .insert({
        arquivo: data.arquivo,
        criado_por: context.userId,
        totais: {
          ...counts,
          validas: parsed.rows.length,
          erros: parsed.errors.map((error) => ({ line: error.line, message: error.message })),
        },
      })
      .select("id")
      .single();
    if (batchError || !batch) throw new Error(batchError?.message ?? "Não foi possível criar o lote.");

    const payloads = matched.map((row) => ({
      batch_id: batch.id,
      linha: row.line,
      nome_planilha: row.nome,
      telefone_planilha: row.telefone || null,
      chave_telefone: phoneKey(row.telefone),
      chave_nome: nameKey(row.nome),
      plano: row.plano_atual || null,
      data_compra: row.data_compra,
      vencimento: row.vencimento,
      aluno_sugerido_id: row.studentId,
      confianca: row.match.confidence,
      motivo: historyLines.has(row.line)
        ? `${row.match.reason} HISTÓRICO: outra linha desta planilha tem vencimento mais recente para o mesmo aluno.`
        : row.match.reason,
      status: "pendente" as const,
    }));

    for (let start = 0; start < payloads.length; start += 500) {
      const chunk = payloads.slice(start, start + 500);
      const { error } = await supabaseAdmin.from("plan_import_rows").insert(chunk);
      if (error) {
        await supabaseAdmin.from("plan_import_batches").delete().eq("id", batch.id);
        throw new Error(error.message);
      }
    }
    return { batchId: batch.id as string, validas: parsed.rows.length, erros: parsed.errors.length, totais: counts };
  });

export const getPlanImportBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ batchId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: batch, error: batchError } = await supabaseAdmin
      .from("plan_import_batches")
      .select("id,arquivo,criado_em,totais")
      .eq("id", data.batchId)
      .maybeSingle();
    if (batchError) throw new Error(batchError.message);
    if (!batch) throw new Error("Importação não encontrada.");
    const rows = await fetchAll("id", () =>
      supabaseAdmin.from("plan_import_rows").select("*").eq("batch_id", data.batchId).order("linha"),
    );
    const profiles = await profilesForRows(supabaseAdmin, rows.map((row: any) => row.aluno_sugerido_id).filter(Boolean));
    const trainerNames = await trainerNamesForProfiles(supabaseAdmin, profiles);
    return {
      batch,
      erros: ((batch.totais as any)?.erros ?? []).map((error: any) => ({ linha: error.line, erro: error.message })),
      rows: rows.map((row: any) => {
        const profile = profiles.get(row.aluno_sugerido_id);
        return {
          ...row,
          historico: String(row.motivo).includes("HISTÓRICO:"),
          sugerido: profile
            ? {
                id: profile.id,
                full_name: profile.full_name || "(sem nome)",
                phone: profile.phone,
                trainer_name: profile.trainer_id ? (trainerNames.get(profile.trainer_id) ?? null) : null,
              }
            : null,
        };
      }),
    };
  });

async function profilesForRows(supabaseAdmin: any, ids: string[]) {
  const unique = [...new Set(ids)];
  const profiles = new Map<string, any>();
  for (const chunk of chunkIds(unique, 80)) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id,full_name,phone,trainer_id").in("id", chunk);
    if (error) throw new Error(error.message);
    for (const profile of data ?? []) profiles.set(profile.id, profile);
  }
  return profiles;
}

async function trainerNamesForProfiles(supabaseAdmin: any, profiles: Map<string, any>) {
  const ids = [...new Set([...profiles.values()].map((profile) => profile.trainer_id).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  for (const chunk of chunkIds(ids, 80)) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id,full_name,email").in("id", chunk);
    if (error) throw new Error(error.message);
    for (const trainer of data ?? []) names.set(trainer.id, trainer.full_name || trainer.email);
  }
  return names;
}

async function loadRowsByIds(supabaseAdmin: any, batchId: string, rowIds: string[]) {
  const rows: any[] = [];
  for (const chunk of chunkIds(rowIds, 80)) {
    const page = await fetchAll("id", () =>
      supabaseAdmin.from("plan_import_rows").select("*").eq("batch_id", batchId).in("id", chunk),
    );
    rows.push(...page);
  }
  return rows;
}

async function loadCurrentPlans(supabaseAdmin: any, studentIds: string[]) {
  const current = new Map<string, any>();
  for (const chunk of chunkIds([...new Set(studentIds)], 80)) {
    const { data, error } = await supabaseAdmin.from("student_plans").select("student_id,vencimento").in("student_id", chunk);
    if (error) throw new Error(error.message);
    for (const plan of data ?? []) current.set(plan.student_id, plan);
  }
  return current;
}

async function markImportRow(supabaseAdmin: any, rowId: string, status: "aplicado" | "ignorado", motivo?: string, studentId?: string) {
  const payload: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (motivo) payload["motivo"] = motivo;
  if (studentId) payload["aluno_sugerido_id"] = studentId;
  const { error } = await supabaseAdmin.from("plan_import_rows").update(payload).eq("id", rowId);
  if (error) throw new Error(error.message);
}

export const applyPlanImportRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ batchId: z.string().uuid(), rowIds: z.array(z.string().uuid()).min(1).max(5000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const rows = await loadRowsByIds(supabaseAdmin, data.batchId, [...new Set(data.rowIds)]);
    const eligible = rows.filter((row) =>
      row.status === "pendente" && row.confianca === "ALTA" && row.aluno_sugerido_id && !String(row.motivo).includes("HISTÓRICO:"),
    );
    const current = await loadCurrentPlans(supabaseAdmin, eligible.map((row) => row.aluno_sugerido_id));
    const toApply: any[] = [];
    const preservedIds: string[] = [];
    const now = new Date().toISOString();

    for (const row of eligible.sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)))) {
      const existing = current.get(row.aluno_sugerido_id);
      if (!canApplyExpiration(existing?.vencimento ?? null, row.vencimento)) {
        preservedIds.push(row.id);
        continue;
      }
      toApply.push({
        student_id: row.aluno_sugerido_id,
        plano: row.plano,
        data_compra: row.data_compra,
        vencimento: row.vencimento,
        origem: "importacao",
        import_row_id: row.id,
        updated_by: context.userId,
        updated_at: now,
      });
      current.set(row.aluno_sugerido_id, { student_id: row.aluno_sugerido_id, vencimento: row.vencimento });
    }

    for (let start = 0; start < toApply.length; start += 500) {
      const { error } = await supabaseAdmin.from("student_plans").upsert(toApply.slice(start, start + 500), { onConflict: "student_id" });
      if (error) throw new Error(error.message);
    }
    const appliedIds = toApply.map((row) => row.import_row_id as string);
    for (const ids of chunkIds(appliedIds, 100)) {
      const { error } = await supabaseAdmin.from("plan_import_rows").update({ status: "aplicado", updated_at: now }).in("id", ids);
      if (error) throw new Error(error.message);
    }
    for (const ids of chunkIds(preservedIds, 100)) {
      const { error } = await supabaseAdmin.from("plan_import_rows").update({
        status: "ignorado",
        motivo: "Já tem data igual ou mais recente; o vencimento cadastrado foi preservado.",
        updated_at: now,
      }).in("id", ids);
      if (error) throw new Error(error.message);
    }
    return { aplicados: toApply.length, preservados: preservedIds.length, ignorados: rows.length - eligible.length };
  });

export const reviewPlanImportRow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      rowId: z.string().uuid(),
      action: z.enum(["aplicar", "ignorar"]),
      studentId: z.string().uuid().optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("plan_import_rows").select("*").eq("id", data.rowId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!row || row.status !== "pendente") throw new Error("Esta linha já foi processada.");
    if (String(row.motivo).includes("HISTÓRICO:")) throw new Error("Esta é uma renovação antiga; aplique a linha mais recente.");

    if (data.action === "ignorar") {
      await markImportRow(supabaseAdmin, row.id, "ignorado", `${row.motivo} Ignorado manualmente.`);
      return { ok: true, message: "Linha ignorada." };
    }
    if (!data.studentId || !["MEDIA", "REVISAR"].includes(row.confianca)) {
      throw new Error("Escolha um aluno para confirmar esta associação manual.");
    }
    const { data: role, error: roleError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.studentId)
      .eq("role", "aluno")
      .maybeSingle();
    if (roleError) throw new Error(roleError.message);
    if (!role) throw new Error("A conta escolhida não é um aluno.");

    const current = await loadCurrentPlans(supabaseAdmin, [data.studentId]);
    const existing = current.get(data.studentId);
    if (!canApplyExpiration(existing?.vencimento ?? null, row.vencimento)) {
      await markImportRow(supabaseAdmin, row.id, "ignorado", `${row.motivo} Já tem data igual ou mais recente.`, data.studentId);
      return { ok: true, message: "O aluno já tem uma data igual ou mais recente; nada foi sobrescrito." };
    }
    const { error: saveError } = await supabaseAdmin.from("student_plans").upsert({
      student_id: data.studentId,
      plano: row.plano,
      data_compra: row.data_compra,
      vencimento: row.vencimento,
      origem: "importacao",
      import_row_id: row.id,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "student_id" });
    if (saveError) throw new Error(saveError.message);
    await markImportRow(supabaseAdmin, row.id, "aplicado", row.motivo, data.studentId);
    return { ok: true, message: "Vencimento aplicado ao aluno confirmado." };
  });

export const searchPlanStudents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ search: z.string().trim().min(2).max(120) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const sanitized = data.search.replace(/[,()*.\\"']/g, " ").trim();
    if (!sanitized) return { rows: [] };
    const term = `%${sanitized}%`;
    const { data: profiles, error } = await supabaseAdmin
      .from("profiles")
      .select("id,full_name,email,phone,trainer_id")
      .or(`full_name.ilike.${term},email.ilike.${term}`)
      .order("full_name")
      .limit(50);
    if (error) throw new Error(error.message);
    const ids = (profiles ?? []).map((profile) => profile.id);
    const { data: roles, error: roleError } = ids.length
      ? await supabaseAdmin.from("user_roles").select("user_id").eq("role", "aluno").in("user_id", ids)
      : { data: [], error: null };
    if (roleError) throw new Error(roleError.message);
    const studentIds = new Set((roles ?? []).map((role) => role.user_id));
    const selected = (profiles ?? []).filter((profile) => studentIds.has(profile.id)).slice(0, 12);
    const profileMap = new Map(selected.map((profile) => [profile.id, profile]));
    const trainerNames = await trainerNamesForProfiles(supabaseAdmin, profileMap);
    return {
      rows: selected.map((profile) => ({
        id: profile.id,
        full_name: profile.full_name || "(sem nome)",
        phone: profile.phone,
        trainer_name: profile.trainer_id ? (trainerNames.get(profile.trainer_id) ?? null) : null,
      })),
    };
  });
