CREATE TABLE public.plan_correction_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  aluno_id text NOT NULL,
  nome text,
  treinador text,
  acao text NOT NULL,
  valor_antes date,
  valor_correto date,
  valor_depois date,
  plano_antes text,
  plano_depois text,
  status text NOT NULL,
  aplicado_por uuid,
  aplicado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plan_correction_log_run_idx ON public.plan_correction_log(run_id);
GRANT SELECT ON public.plan_correction_log TO authenticated;
GRANT ALL ON public.plan_correction_log TO service_role;
ALTER TABLE public.plan_correction_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read correction log" ON public.plan_correction_log FOR SELECT TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::public.app_role));