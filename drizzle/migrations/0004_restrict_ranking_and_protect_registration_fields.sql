REVOKE EXECUTE ON FUNCTION public.get_leaderboard(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_trainer_leaderboard(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_trainer_leaderboard(uuid, text) TO service_role;

DROP POLICY IF EXISTS streaks_student_manage_own ON public.streaks;
CREATE POLICY streaks_student_read_own ON public.streaks FOR SELECT TO authenticated USING (student_id = auth.uid());

REVOKE INSERT, UPDATE ON public.daily_logs FROM authenticated;
GRANT UPDATE (water_ml, trained, rest_day) ON public.daily_logs TO authenticated;
GRANT ALL ON public.daily_logs TO service_role;
GRANT ALL ON public.streaks TO service_role;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, phone, avatar_url, last_banner_seen_at) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER POLICY "Users update own profile" ON public.profiles USING (auth.uid() = id) WITH CHECK (auth.uid() = id);