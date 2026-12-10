import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn(async () => ({ error: null }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert }) } }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (opts: unknown) => opts }));

const runner = vi.fn(async () => new Response(JSON.stringify({ total: 0 }), { status: 200 }));
const { runCronJob } = await import("./cron-request-auth.server");

const routes = ["morning-water", "reengagement", "water-gap"] as const;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = "test-cron-secret";
  process.env.LOVABLE_CRON_SECRET = "managed-secret";
});

describe("cron routes", () => {
  for (const job of routes) {
    it(`${job}: 401 without secret, run not executed`, async () => {
      const res = await runCronJob(job, new Request("https://x/api", { method: "POST" }), runner);
      expect(res.status).toBe(401);
      expect(runner).not.toHaveBeenCalled();
    });
    it(`${job}: 401 with wrong secret`, async () => {
      const res = await runCronJob(job, new Request("https://x", { method: "POST", headers: { "x-cron-secret": "nope", authorization: "Bearer nope" } }), runner);
      expect(res.status).toBe(401);
    });
    it(`${job}: 200 with x-cron-secret`, async () => {
      const res = await runCronJob(job, new Request("https://x", { method: "POST", headers: { "x-cron-secret": "test-cron-secret" } }), runner);
      expect(res.status).toBe(200);
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ job_name: job, status_code: 200 }));
    });
    it(`${job}: 200 with managed scheduler bearer`, async () => {
      const res = await runCronJob(job, new Request("https://x", { method: "POST", headers: { authorization: "Bearer managed-secret" } }), runner);
      expect(res.status).toBe(200);
    });
  }

  it("each route file uses the shared authenticated runner", async () => {
    const { readFileSync } = await import("node:fs");
    for (const job of routes) {
      const src = readFileSync(`src/routes/api/public/cron/${job}.ts`, "utf8");
      expect(src).toContain(`runCronJob("${job}"`);
      expect(src).not.toContain("process.env.CRON_SECRET");
    }
  });
});
