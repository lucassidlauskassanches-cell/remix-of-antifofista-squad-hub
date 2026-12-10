CREATE POLICY push_subscriptions_update_own ON public.push_subscriptions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
GRANT UPDATE ON public.push_subscriptions TO authenticated;

CREATE TABLE public.cron_runs (
  id bigserial PRIMARY KEY,
  job_name text NOT NULL,
  status_code integer NOT NULL,
  detail jsonb,
  ran_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cron_runs_job_ran_idx ON public.cron_runs (job_name, ran_at DESC);
ALTER TABLE public.cron_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cron_runs FROM anon, authenticated;
GRANT ALL ON public.cron_runs TO service_role;
GRANT USAGE ON SEQUENCE public.cron_runs_id_seq TO service_role;