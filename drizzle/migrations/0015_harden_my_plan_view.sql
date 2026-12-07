CREATE OR REPLACE VIEW public.my_plan WITH (security_invoker = true, security_barrier = true) AS
SELECT sp.plano, sp.vencimento
FROM public.student_plans sp
WHERE sp.student_id = auth.uid();
GRANT SELECT (student_id) ON public.student_plans TO authenticated;
GRANT SELECT ON public.my_plan TO authenticated;
CREATE INDEX IF NOT EXISTS plan_import_batches_criado_por_idx ON public.plan_import_batches(criado_por);
CREATE INDEX IF NOT EXISTS student_plans_import_row_id_idx ON public.student_plans(import_row_id);
CREATE INDEX IF NOT EXISTS student_plans_updated_by_idx ON public.student_plans(updated_by);