import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/cron/morning-water")({
  server: {
    handlers: {
      GET: async ({ request }) => authed(request),
      POST: async ({ request }) => authed(request),
    },
  },
});

async function authed(request: Request) {
  const { checkCronRequest } = await import("@/lib/cron-request-auth.server");
  const { runCronJob } = await import("@/lib/cron-request-auth.server");
  return runCronJob("morning-water", request, runResponse, checkCronRequest);
}

async function runResponse() {
  const {
    getActiveSubscribedStudents,
    getLatestWeightsKg,
    sendOncePerDay,
    todayInSaoPaulo,
  } = await import("@/lib/push-notify.server");
  const today = todayInSaoPaulo();
  const students = await getActiveSubscribedStudents();
  const { waterGoalMl } = await import("@/lib/registro-rules");
  const results = { total: students.length, sent: 0, skipped: 0, noGoal: 0 };
  const weights = await getLatestWeightsKg(students.map((s) => s.id));
  await Promise.all(
    students.map(async (s) => {
      try {
        const goalMl = waterGoalMl(s.initial_weight_kg, weights.get(s.id) ?? null, s.water_ml_per_kg);
        if (!goalMl) {
          results.noGoal++;
          return;
        }
        const litres = Math.round(goalMl / 100) / 10;
        const r = await sendOncePerDay(
          s.id,
          "morning_water",
          {
            title: "ANTIFOFISTA SQUAD",
            body: `Bom dia, Antifofista. Meta de água de hoje: ${litres.toString().replace(".", ",")} L. Bora.`,
            url: "/app/registro",
          },
          today,
        );
        if (r.skipped) results.skipped++;
        else if (r.sent > 0) results.sent++;
      } catch (err) {
        console.error("[cron morning-water] user failed", s.id, err);
      }
    }),
  );
  return new Response(JSON.stringify(results), {
    headers: { "content-type": "application/json" },
  });
}
