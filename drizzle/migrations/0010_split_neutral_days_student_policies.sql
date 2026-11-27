DROP POLICY neutral_days_owner ON public.registro_neutral_days;
CREATE POLICY neutral_days_student_select ON public.registro_neutral_days FOR SELECT TO authenticated
USING (student_id = auth.uid());
CREATE POLICY neutral_days_student_insert ON public.registro_neutral_days FOR INSERT TO authenticated
WITH CHECK (student_id = auth.uid() AND created_by = auth.uid() AND log_date >= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 7));
CREATE POLICY neutral_days_student_update ON public.registro_neutral_days FOR UPDATE TO authenticated
USING (student_id = auth.uid() AND created_by = auth.uid() AND log_date >= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 7))
WITH CHECK (student_id = auth.uid() AND created_by = auth.uid() AND log_date >= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 7));