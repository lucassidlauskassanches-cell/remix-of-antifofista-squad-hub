import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const plansSql = readFileSync("drizzle/migrations/0012_student_plan_expirations_and_imports.sql", "utf8");
const viewSql = readFileSync("drizzle/migrations/0013_student_my_plan_view.sql", "utf8");
const policy = (name: string) => {
  const start = plansSql.indexOf(`CREATE POLICY ${name}`);
  return plansSql.slice(start, plansSql.indexOf(";", start));
};

describe("student plan RLS", () => {
  it("student can select only the own row and has no write policy", () => {
    expect(policy("student_plans_student_select")).toMatch(/FOR SELECT TO authenticated USING \(student_id = auth\.uid\(\)\)/);
    expect(plansSql).not.toMatch(/student_plans_student_(insert|update|delete)/);
  });

  it("trainer access is scoped to assigned students for SELECT and UPDATE", () => {
    for (const action of ["select", "update"]) {
      const sql = policy(`student_plans_trainer_${action}`);
      expect(sql).toContain("app_private.trainer_owns_student(auth.uid(), student_id)");
    }
    expect(plansSql).not.toMatch(/student_plans_trainer_(insert|delete)/);
  });

  it("student and trainer have no import-row policy", () => {
    const policies = [...plansSql.matchAll(/CREATE POLICY (plan_import_rows_[^\s]+)/g)].map((match) => match[1]);
    expect(policies).toEqual([
      "plan_import_rows_admin_select",
      "plan_import_rows_admin_insert",
      "plan_import_rows_admin_update",
      "plan_import_rows_admin_delete",
    ]);
    for (const name of policies) expect(policy(name!)).toContain("has_role(auth.uid(), 'admin'::app_role)");
  });

  it("student view exposes only plan and expiration for auth.uid", () => {
    expect(viewSql).toMatch(/SELECT sp\.plano, sp\.vencimento/);
    expect(viewSql).toMatch(/WHERE sp\.student_id = auth\.uid\(\)/);
    const hardenedView = readFileSync("drizzle/migrations/0015_harden_my_plan_view.sql", "utf8");
    expect(hardenedView).toContain("security_invoker = true");
    expect(viewSql).not.toMatch(/origem|confianca|import_row|updated_by|plan_import_rows/);
    expect(viewSql).toContain("GRANT SELECT ON public.my_plan TO authenticated");
  });
});
