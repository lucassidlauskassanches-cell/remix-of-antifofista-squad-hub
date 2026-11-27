import { createFileRoute } from "@tanstack/react-router";

const GAP_MAX_ML = 750;

export const Route = createFileRoute("/api/public/cron/water-gap")({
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

async function runResponse() {
  const {
    getActiveSubscribedStudents,
    getLatestWeightsKg,
    sendOncePerDay,
    todayInSaoPaulo,
  } = await import("@/lib/push-notify.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const today = todayInSaoPaulo();
  const students = await getActiveSubscribedStudents();
  const { waterGoalMl } = await import("@/lib/registro-rules");
  const ids = students.map((s) => s.id);
  const results = { total: students.length, sent: 0, skipped: 0, notEligible: 0 };
  if (ids.length === 0) return json(results);

  const { data: logs } = await supabaseAdmin
    .from("daily_logs")
    .select("student_id, water_ml")
    .eq("log_date", today)
    .in("student_id", ids);
  const logsByUser = new Map<string, number>();
  (logs ?? []).forEach((l) => logsByUser.set(l.student_id, l.water_ml ?? 0));

  const weights = await getLatestWeightsKg(students.map((s) => s.id));
  await Promise.all(
    students.map(async (s) => {
      try {
        const drunk = logsByUser.get(s.id);
        if (!drunk || drunk <= 0) {
          results.notEligible++;
          return;
        }
        const goalMl = waterGoalMl(s.initial_weight_kg, weights.get(s.id) ?? null, s.water_ml_per_kg);
        if (!goalMl) {
          results.notEligible++;
          return;
        }
        const remaining = goalMl - drunk;
        if (remaining <= 0 || remaining > GAP_MAX_ML) {
          results.notEligible++;
          return;
        }
        const body =
          remaining >= 1000
            ? `Falta ${(Math.round(remaining / 100) / 10).toString().replace(".", ",")} L pra bater sua meta de água.`
            : `Faltam ${remaining}ml pra bater sua meta de água.`;
        const r = await sendOncePerDay(
          s.id,
          "water_gap",
          { title: "ANTIFOFISTA SQUAD", body, url: "/app/registro" },
          today,
        );
        if (r.skipped) results.skipped++;
        else if (r.sent > 0) results.sent++;
      } catch (err) {
        console.error("[cron water-gap] user failed", s.id, err);
      }
    }),
  );
  return json(results);
}

function json(v: unknown) {
  return new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
}
