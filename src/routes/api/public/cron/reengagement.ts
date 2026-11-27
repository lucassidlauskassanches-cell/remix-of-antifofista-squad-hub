import { createFileRoute } from "@tanstack/react-router";

const MIN_DAYS = 3;
const COOLDOWN_DAYS = 3;

export const Route = createFileRoute("/api/public/cron/reengagement")({
  server: {
    handlers: {
      GET: async ({ request }) => authed(request),
      POST: async ({ request }) => authed(request),
    },
  },
});

function authed(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided =
    request.headers.get("x-cron-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || provided !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }
  return runResponse();
}

function diffDays(fromISO: string, toISO: string) {
  const a = new Date(fromISO + "T00:00:00Z").getTime();
  const b = new Date(toISO + "T00:00:00Z").getTime();
  return Math.floor((b - a) / (24 * 60 * 60 * 1000));
}

async function runResponse() {
  const { getActiveSubscribedStudents, sendOncePerDay, todayInSaoPaulo } = await import(
    "@/lib/push-notify.server"
  );
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const today = todayInSaoPaulo();
  const students = await getActiveSubscribedStudents();
  const ids = students.map((s) => s.id);
  const results = { total: students.length, sent: 0, skipped: 0, notEligible: 0 };
  if (ids.length === 0) return json(results);

  // Última atividade real (água, treino, descanso, refeição marcada ou peso), calculada no banco.
  const { data: lastRows, error: lastErr } = await supabaseAdmin.rpc("get_last_real_activity", { _student_ids: ids });
  if (lastErr) throw new Error(lastErr.message);
  const lastByUser = new Map<string, string>();
  (lastRows ?? []).forEach((r: { student_id: string; last_date: string | null }) => {
    if (r.last_date) lastByUser.set(r.student_id, r.last_date);
  });

  const cooldownStart = todayInSaoPaulo(-COOLDOWN_DAYS);
  const { data: recentLog } = await supabaseAdmin
    .from("notification_log")
    .select("user_id, sent_date")
    .eq("type", "reengagement")
    .gte("sent_date", cooldownStart)
    .in("user_id", ids);
  const recentSet = new Set((recentLog ?? []).map((r) => r.user_id));

  await Promise.all(
    students.map(async (s) => {
      try {
        if (recentSet.has(s.id)) {
          results.notEligible++;
          return;
        }
        const last = lastByUser.get(s.id);
        if (!last) {
          results.notEligible++;
          return;
        }
        const n = diffDays(last, today);
        if (n < MIN_DAYS) {
          results.notEligible++;
          return;
        }
        const r = await sendOncePerDay(
          s.id,
          "reengagement",
          {
            title: "ANTIFOFISTA SQUAD",
            body: `Sumiu? Tá tudo bem? Não vemos você há ${n} dias 🥹`,
            url: "/app/registro",
          },
          today,
        );
        if (r.skipped) results.skipped++;
        else if (r.sent > 0) results.sent++;
      } catch (err) {
        console.error("[cron reengagement] user failed", s.id, err);
      }
    }),
  );
  return json(results);
}

function json(v: unknown) {
  return new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
}
