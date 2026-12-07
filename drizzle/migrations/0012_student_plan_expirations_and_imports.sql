CREATE TABLE public.plan_import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo text NOT NULL,
  criado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  totais jsonb NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_import_batches TO authenticated;
GRANT ALL ON public.plan_import_batches TO service_role;
ALTER TABLE public.plan_import_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_import_batches_admin_select ON public.plan_import_batches FOR SELECT TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_batches_admin_insert ON public.plan_import_batches FOR INSERT TO authenticated WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_batches_admin_update ON public.plan_import_batches FOR UPDATE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_batches_admin_delete ON public.plan_import_batches FOR DELETE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.plan_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.plan_import_batches(id) ON DELETE CASCADE,
  linha integer NOT NULL,
  nome_planilha text NOT NULL,
  telefone_planilha text,
  chave_telefone text,
  chave_nome text NOT NULL,
  plano text,
  data_compra date,
  vencimento date NOT NULL,
  aluno_sugerido_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  confianca text NOT NULL CHECK (confianca IN ('ALTA', 'MEDIA', 'REVISAR', 'SEM_MATCH')),
  motivo text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aplicado', 'ignorado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plan_import_rows_batch_idx ON public.plan_import_rows(batch_id, linha);
CREATE INDEX plan_import_rows_suggested_idx ON public.plan_import_rows(aluno_sugerido_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_import_rows TO authenticated;
GRANT ALL ON public.plan_import_rows TO service_role;
ALTER TABLE public.plan_import_rows ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_import_rows_admin_select ON public.plan_import_rows FOR SELECT TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_rows_admin_insert ON public.plan_import_rows FOR INSERT TO authenticated WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_rows_admin_update ON public.plan_import_rows FOR UPDATE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY plan_import_rows_admin_delete ON public.plan_import_rows FOR DELETE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.student_plans (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  plano text,
  data_compra date,
  vencimento date NOT NULL,
  origem text NOT NULL CHECK (origem IN ('importacao', 'manual')),
  import_row_id uuid REFERENCES public.plan_import_rows(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (plano, vencimento) ON public.student_plans TO authenticated;
GRANT INSERT, DELETE ON public.student_plans TO authenticated;
GRANT UPDATE (plano, data_compra, vencimento, origem, import_row_id, updated_by, updated_at) ON public.student_plans TO authenticated;
GRANT ALL ON public.student_plans TO service_role;
ALTER TABLE public.student_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY student_plans_student_select ON public.student_plans FOR SELECT TO authenticated USING (student_id = auth.uid());
CREATE POLICY student_plans_trainer_select ON public.student_plans FOR SELECT TO authenticated USING (app_private.trainer_owns_student(auth.uid(), student_id));
CREATE POLICY student_plans_trainer_update ON public.student_plans FOR UPDATE TO authenticated USING (app_private.trainer_owns_student(auth.uid(), student_id)) WITH CHECK (app_private.trainer_owns_student(auth.uid(), student_id));
CREATE POLICY student_plans_admin_select ON public.student_plans FOR SELECT TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY student_plans_admin_insert ON public.student_plans FOR INSERT TO authenticated WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY student_plans_admin_update ON public.student_plans FOR UPDATE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY student_plans_admin_delete ON public.student_plans FOR DELETE TO authenticated USING (app_private.has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER student_plans_updated_at BEFORE UPDATE ON public.student_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER plan_import_rows_updated_at BEFORE UPDATE ON public.plan_import_rows FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();