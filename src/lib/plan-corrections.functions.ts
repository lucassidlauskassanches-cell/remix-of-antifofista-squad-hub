import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  decideCorrection,
  isActionable,
  parseCorrectionsCsv,
  type CorrectionDecision,
  type CorrectionRow,
  type CurrentPlan,
} from "@/lib/plan-corrections";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles").select("role").eq("user_id", ctx.userId).eq("role", "admin").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Apenas administradores podem aplicar correções.");
}

type Planned = CorrectionRow & CorrectionDecision & { nome_banco: string | null };

async function plan(csv: string) {
  const all = parseCorrectionsCsv(csv);
  const rows = all.filter((r) => isActionable(r.acao));
  const ids = [...new Set(rows.map((r) => r.aluno_id).filter((id) => UUID.test(id)))];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const profiles = new Map<string, string>();
  const plans = new Map<string, { vencimento: string; plano: string | null }>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [p, s] = await Promise.all([
      supabaseAdmin.from("profiles").select("id,full_name").in("id", chunk),
      supabaseAdmin.from("student_plans").select("student_id,vencimento,plano").in("student_id", chunk),
    ]);
    if (p.error) throw new Error(p.error.message);
    if (s.error) throw new Error(s.error.message);
    p.data?.forEach((r) => profiles.set(r.id, r.full_name));
    s.data?.forEach((r) => plans.set(r.student_id, { vencimento: r.vencimento, plano: r.plano }));
  }
  const planned: Planned[] = rows.map((r) => {
    const name = profiles.get(r.aluno_id);
    const current: CurrentPlan | null = name === undefined ? null : {
      full_name: name, vencimento: plans.get(r.aluno_id)?.vencimento ?? null, plano: plans.get(r.aluno_id)?.plano ?? null,
    };
    return { ...r, ...decideCorrection(r, current), nome_banco: name ?? null };
  });
  const count = (f: (p: Planned) => boolean) => planned.filter(f).length;
  const summary = {
    total_linhas: all.length,
    ignoradas: all.length - rows.length,
    aplicar: count((p) => p.status === "aplicar" && p.acao === "aplicar data"),
    trocar: count((p) => p.status === "aplicar" && p.acao === "trocar data"),
    remover: count((p) => p.status === "aplicar" && p.acao === "remover data"),
    ja_certo: count((p) => p.status === "já estava certo"),
    nome_nao_confere: count((p) => p.status === "nome não confere"),
    nao_encontrado: count((p) => p.status === "aluno não encontrado"),
    data_invalida: count((p) => p.status === "data inválida"),
  };
  return { planned, summary };
}

const input = (d: unknown) => z.object({ csv: z.string().min(1).max(5_000_000) }).parse(d);

export const previewPlanCorrections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { planned, summary } = await plan(data.csv);
    return { summary, rows: planned };
  });

export const applyPlanCorrections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { planned, summary } = await plan(data.csv);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const runId = crypto.randomUUID();
    const now = new Date().toISOString();
    const logs = [];
    let erros = 0;
    for (const p of planned) {
      let status: string = p.status;
      let depois: string | null = p.valor_antes;
      if (p.status === "aplicar") {
        try {
          // Each row is one atomic statement guarded by the value read in the preview, so
          // concurrent edits are detected and one failing row never affects others.
          if (p.write === "delete") {
            const { data: del, error } = await supabaseAdmin.from("student_plans").delete()
              .eq("student_id", p.aluno_id).eq("vencimento", p.valor_antes!).select("student_id");
            if (error) throw error;
            if (!del?.length) throw new Error("valor mudou durante a aplicação");
            depois = null;
          } else if (p.valor_antes === null) {
            const { error } = await supabaseAdmin.from("student_plans").insert({
              student_id: p.aluno_id, vencimento: p.valor_correto!, plano: p.plano_depois,
              origem: "manual", updated_by: context.userId, updated_at: now,
            });
            if (error) throw error;
            depois = p.valor_correto;
          } else {
            const { data: up, error } = await supabaseAdmin.from("student_plans")
              .update({ vencimento: p.valor_correto!, plano: p.plano_depois, updated_by: context.userId, updated_at: now })
              .eq("student_id", p.aluno_id).eq("vencimento", p.valor_antes).select("student_id");
            if (error) throw error;
            if (!up?.length) throw new Error("valor mudou durante a aplicação");
            depois = p.valor_correto;
          }
          status = "aplicado";
        } catch (e) {
          erros++;
          status = `erro: ${e instanceof Error ? e.message : "desconhecido"}`;
        }
      }
      logs.push({
        run_id: runId, aluno_id: p.aluno_id, nome: p.nome_app, treinador: p.treinador, acao: p.acao,
        valor_antes: p.valor_antes, valor_correto: p.valor_correto, valor_depois: depois,
        plano_antes: p.plano_antes, plano_depois: status === "aplicado" ? p.plano_depois : p.plano_antes,
        status, aplicado_por: context.userId, aplicado_em: now,
      });
    }
    if (logs.length) {
      const { error } = await supabaseAdmin.from("plan_correction_log").insert(logs);
      if (error) throw new Error(`Correções gravadas, mas o log falhou: ${error.message}`);
    }
    return { runId, summary, erros, log: logs };
  });
