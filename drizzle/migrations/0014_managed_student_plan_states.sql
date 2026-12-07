CREATE OR REPLACE FUNCTION public.get_managed_student_plans()
RETURNS TABLE(student_id uuid, plano text, vencimento date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH caller_access AS (
    SELECT
      app_private.has_role(auth.uid(), 'admin'::app_role) AS is_admin,
      app_private.has_role(auth.uid(), 'treinador'::app_role) AS is_trainer
  )
  SELECT p.id, sp.plano, sp.vencimento
  FROM public.profiles p
  JOIN public.user_roles student_role
    ON student_role.user_id = p.id AND student_role.role = 'aluno'::app_role
  CROSS JOIN caller_access access
  LEFT JOIN public.student_plans sp ON sp.student_id = p.id
  WHERE (access.is_admin OR access.is_trainer)
    AND (access.is_admin OR p.trainer_id = auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.user_roles staff
      WHERE staff.user_id = p.id AND staff.role IN ('treinador'::app_role, 'admin'::app_role)
    );
$$;
REVOKE ALL ON FUNCTION public.get_managed_student_plans() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_managed_student_plans() TO authenticated, service_role;