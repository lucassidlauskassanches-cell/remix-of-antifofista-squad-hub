CREATE VIEW public.my_plan WITH (security_barrier = true) AS
SELECT sp.plano, sp.vencimento
FROM public.student_plans sp
WHERE sp.student_id = auth.uid();
GRANT SELECT ON public.my_plan TO authenticated;
GRANT SELECT ON public.my_plan TO service_role;