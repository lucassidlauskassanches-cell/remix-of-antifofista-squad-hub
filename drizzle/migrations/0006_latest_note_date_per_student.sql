CREATE OR REPLACE FUNCTION public.get_latest_note_dates()
RETURNS TABLE(student_id uuid, last_date date)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT n.student_id, max(n.data) FROM public.student_notes n GROUP BY n.student_id
$$;
REVOKE ALL ON FUNCTION public.get_latest_note_dates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_latest_note_dates() TO authenticated, service_role;