ALTER TABLE public.logbook_entries ADD COLUMN block_key text GENERATED ALWAYS AS (coalesce(block_label, '')) STORED NOT NULL;
CREATE UNIQUE INDEX logbook_entries_student_exercise_week_set_block_key ON public.logbook_entries (student_id, exercise, week_number, set_index, block_key);
DROP INDEX IF EXISTS public.logbook_entries_student_exercise_week_set_key;

ALTER TABLE public.profiles ADD COLUMN training_week_idx integer, ADD COLUMN training_block_idx integer;
GRANT UPDATE (training_week_idx, training_block_idx) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.get_last_real_activity(_student_ids uuid[])
RETURNS TABLE(student_id uuid, last_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.sid, max(d.dt)
  FROM unnest(_student_ids) AS s(sid)
  JOIN (
    SELECT dl.student_id AS sid, dl.log_date AS dt FROM public.daily_logs dl
    WHERE dl.water_ml > 0 OR dl.trained OR dl.rest_day
      OR EXISTS (SELECT 1 FROM public.meal_checks mc WHERE mc.daily_log_id = dl.id AND mc.done)
    UNION ALL
    SELECT we.student_id, we.entry_date FROM public.weight_entries we
  ) d ON d.sid = s.sid
  GROUP BY s.sid
$$;
REVOKE ALL ON FUNCTION public.get_last_real_activity(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_last_real_activity(uuid[]) TO service_role;