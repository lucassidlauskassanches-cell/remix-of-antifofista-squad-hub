import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase
    .from("user_roles").select("role").eq("user_id", ctx.userId).eq("role", "admin").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Apenas administradores.");
}

export const sendTestPushToMe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { sendPushToUser } = await import("@/lib/push-notify.server");
    const r = await sendPushToUser(context.userId, {
      title: "ANTIFOFISTA SQUAD",
      body: "Notificação de teste. Se você está vendo isso, está funcionando.",
      url: "/app",
    });
    return { sent: r.sent, failed: r.failed + r.removed };
  });

const JOBS = [
  { name: "morning-water", label: "Água de manhã", schedule: "08:00" },
  { name: "reengagement", label: "Resgate (sumidos)", schedule: "18:00" },
  { name: "water-gap", label: "Água à noite", schedule: "20:00" },
];

export const getCronLastRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return Promise.all(
      JOBS.map(async (j) => {
        const { data } = await supabaseAdmin
          .from("cron_runs").select("status_code, ran_at")
          .eq("job_name", j.name).order("ran_at", { ascending: false }).limit(1).maybeSingle();
        return { ...j, ranAt: data?.ran_at ?? null, status: data?.status_code ?? null };
      }),
    );
  });
