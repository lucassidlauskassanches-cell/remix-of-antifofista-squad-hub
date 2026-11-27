ALTER POLICY neutral_days_owner ON public.registro_neutral_days
USING (student_id = auth.uid() AND created_by = auth.uid() AND log_date >= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 7))
WITH CHECK (student_id = auth.uid() AND created_by = auth.uid() AND log_date >= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 7));

CREATE OR REPLACE FUNCTION public.get_latest_weights_kg(_student_ids uuid[])
RETURNS TABLE(student_id uuid, weight_kg numeric)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT DISTINCT ON (w.student_id) w.student_id, w.weight_kg
  FROM public.weight_entries w
  WHERE w.student_id = ANY(_student_ids)
  ORDER BY w.student_id, w.entry_date DESC, w.created_at DESC, w.id DESC;
$$;
REVOKE ALL ON FUNCTION public.get_latest_weights_kg(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_latest_weights_kg(uuid[]) TO service_role;