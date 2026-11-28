CREATE TABLE public.student_inactivity (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  inativo_desde date NOT NULL,
  motivo text CHECK (char_length(motivo) <= 500),
  marcado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.student_inactivity TO authenticated;
GRANT ALL ON public.student_inactivity TO service_role;
ALTER TABLE public.student_inactivity ENABLE ROW LEVEL SECURITY;

CREATE POLICY inactivity_trainer_select ON public.student_inactivity FOR SELECT TO authenticated
  USING (app_private.trainer_owns_student(auth.uid(), student_id));
CREATE POLICY inactivity_trainer_insert ON public.student_inactivity FOR INSERT TO authenticated
  WITH CHECK (app_private.trainer_owns_student(auth.uid(), student_id));
CREATE POLICY inactivity_trainer_delete ON public.student_inactivity FOR DELETE TO authenticated
  USING (app_private.trainer_owns_student(auth.uid(), student_id));
CREATE POLICY inactivity_admin_select ON public.student_inactivity FOR SELECT TO authenticated
  USING (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY inactivity_admin_insert ON public.student_inactivity FOR INSERT TO authenticated
  WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY inactivity_admin_delete ON public.student_inactivity FOR DELETE TO authenticated
  USING (app_private.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.get_inactivity_counts()
RETURNS TABLE(trainer_id uuid, total_students bigint, inactive_students bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.trainer_id, COUNT(*)::bigint, COUNT(si.student_id)::bigint
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'aluno'::app_role
  LEFT JOIN public.student_inactivity si ON si.student_id = p.id
  WHERE p.trainer_id IS NOT NULL
  GROUP BY p.trainer_id
$$;
REVOKE ALL ON FUNCTION public.get_inactivity_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_inactivity_counts() TO service_role;

CREATE OR REPLACE FUNCTION app_private.get_trainer_leaderboard(_caller uuid, _period text DEFAULT 'monthly'::text)
 RETURNS TABLE(trainer_id uuid, trainer_name text, active_students integer, avg_points numeric, avg_streak numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_admin boolean;
  start_date date;
  today_sp date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF _caller IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  is_admin := app_private.has_role(_caller, 'admin'::app_role);
  IF NOT is_admin THEN RAISE EXCEPTION 'forbidden'; END IF;

  IF _period = 'weekly' THEN
    start_date := today_sp - ((EXTRACT(ISODOW FROM today_sp)::int) - 1);
  ELSIF _period = 'quarterly' THEN
    start_date := date_trunc('quarter', today_sp)::date;
  ELSE
    start_date := date_trunc('month', today_sp)::date;
  END IF;

  RETURN QUERY
  WITH per_student AS (
    SELECT
      p.id AS s_id,
      p.trainer_id AS t_id,
      COALESCE(SUM(dl.daily_score), 0)::numeric AS pts,
      COALESCE(MAX(s.current_streak), 0)::int AS streak
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'aluno'::app_role
    LEFT JOIN public.daily_logs dl ON dl.student_id = p.id AND dl.log_date >= start_date
    LEFT JOIN public.streaks s ON s.student_id = p.id
    WHERE p.active AND p.trainer_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.student_inactivity si WHERE si.student_id = p.id)
    GROUP BY p.id, p.trainer_id
  )
  SELECT
    t.id, t.full_name,
    COUNT(ps.s_id)::int,
    COALESCE(AVG(ps.pts), 0)::numeric,
    COALESCE(AVG(ps.streak), 0)::numeric
  FROM public.profiles t
  JOIN public.user_roles ur ON ur.user_id = t.id AND ur.role = 'treinador'::app_role
  LEFT JOIN per_student ps ON ps.t_id = t.id
  GROUP BY t.id, t.full_name
  ORDER BY 4 DESC, t.full_name ASC;
END;
$function$;

CREATE OR REPLACE FUNCTION app_private.get_leaderboard(_caller uuid, _period text)
 RETURNS TABLE(student_id uuid, full_name text, trainer_id uuid, trainer_name text, points numeric, current_streak integer, rank_position integer, total_participants integer, points_above numeric, is_self boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_admin boolean;
  is_trainer boolean;
  start_date date;
  today_sp date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF _caller IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  IF _period = 'weekly' THEN
    start_date := today_sp - ((EXTRACT(ISODOW FROM today_sp)::int) - 1);
  ELSIF _period = 'monthly' THEN
    start_date := date_trunc('month', today_sp)::date;
  ELSIF _period = 'quarterly' THEN
    start_date := date_trunc('quarter', today_sp)::date;
  ELSE
    RAISE EXCEPTION 'invalid period';
  END IF;

  is_admin := app_private.has_role(_caller, 'admin'::app_role);
  is_trainer := app_private.has_role(_caller, 'treinador'::app_role);

  RETURN QUERY
  WITH student_pts AS (
    SELECT
      p.id AS s_id,
      p.full_name AS s_name,
      p.trainer_id AS t_id,
      tp.full_name AS t_name,
      COALESCE(SUM(dl.daily_score), 0)::numeric AS pts,
      COALESCE(MAX(s.current_streak), 0)::int AS streak
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'aluno'::app_role
    LEFT JOIN public.profiles tp ON tp.id = p.trainer_id
    LEFT JOIN public.daily_logs dl ON dl.student_id = p.id AND dl.log_date >= start_date
    LEFT JOIN public.streaks s ON s.student_id = p.id
    WHERE p.active AND NOT EXISTS (SELECT 1 FROM public.student_inactivity si WHERE si.student_id = p.id)
    GROUP BY p.id, p.full_name, p.trainer_id, tp.full_name
  ),
  ranked AS (
    SELECT
      sp.*,
      RANK() OVER (ORDER BY sp.pts DESC, sp.streak DESC, sp.s_name ASC) AS pos,
      COUNT(*) FILTER (WHERE sp.pts > 0) OVER () AS total,
      LAG(sp.pts) OVER (ORDER BY sp.pts DESC, sp.streak DESC, sp.s_name ASC) AS pts_above
    FROM student_pts sp
  )
  SELECT
    r.s_id, r.s_name, r.t_id, r.t_name,
    r.pts, r.streak, r.pos::int, r.total::int, r.pts_above,
    (r.s_id = _caller)
  FROM ranked r
  WHERE
    is_admin
    OR (is_trainer AND r.t_id = _caller)
    OR ((NOT is_admin) AND (NOT is_trainer) AND r.s_id = _caller)
  ORDER BY r.pos ASC, r.s_name ASC;
END;
$function$;