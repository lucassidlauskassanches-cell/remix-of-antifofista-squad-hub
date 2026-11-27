DROP POLICY IF EXISTS "All auth can view gallery" ON public.exercise_gallery;
CREATE POLICY "Members can view gallery" ON public.exercise_gallery FOR SELECT TO authenticated
USING (app_private.has_role(auth.uid(), 'aluno'::app_role) OR app_private.has_role(auth.uid(), 'treinador'::app_role) OR app_private.has_role(auth.uid(), 'admin'::app_role));