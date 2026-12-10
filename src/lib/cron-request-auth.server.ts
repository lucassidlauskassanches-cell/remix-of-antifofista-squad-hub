import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Accepts either the managed scheduler bearer token or the app's x-cron-secret header. */
export async function checkCronRequest(request: Request): Promise<Response | null> {
  const legacy = process.env.CRON_SECRET;
  const header = request.headers.get("x-cron-secret");
  if (legacy && header && header === legacy) return null;
  if (request.headers.get("authorization") && process.env.LOVABLE_CRON_SECRET) {
    const r = await authenticateCronRequest(request);
    if (!r) return null;
  }
  return new Response("Unauthorized", { status: 401 });
}

/** Authenticates, runs and records each cron call so admins can see the last run. */
export async function runCronJob(
  job: string,
  request: Request,
  run: () => Promise<Response>,
  check: (r: Request) => Promise<Response | null> = checkCronRequest,
): Promise<Response> {
  const denied = await check(request);
  let res: Response;
  if (denied) res = denied;
  else {
    try {
      res = await run();
    } catch (err) {
      console.error(`[cron ${job}] failed`, err);
      res = new Response("Internal error", { status: 500 });
    }
  }
  await recordCronRun(job, res);
  return res;
}

async function recordCronRun(job: string, res: Response) {
  try {
    let detail: unknown = null;
    if (res.ok) detail = await res.clone().json().catch(() => null);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("cron_runs").insert({ job_name: job, status_code: res.status, detail: detail as never });
  } catch (err) {
    console.error("[cron] could not record run", job, err);
  }
}
