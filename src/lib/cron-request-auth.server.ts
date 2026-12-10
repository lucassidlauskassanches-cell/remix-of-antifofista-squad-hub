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
