import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock } from "lucide-react";
import { getMyPlan } from "@/lib/plan.functions";
import { planStatus } from "@/lib/plan-match";
import { Card } from "@/components/ui/card";

export function formatPlanDate(value: string | null | undefined) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export function StudentPlanNotice() {
  const fetchPlan = useServerFn(getMyPlan);
  const { data } = useQuery({
    queryKey: ["my-student-plan"],
    queryFn: () => fetchPlan(),
    staleTime: 60_000,
  });
  if (!data?.plan) return null;

  const status = planStatus(data.plan.vencimento, data.today);
  if (status !== "VENCIDO" && status !== "VENCE_EM_BREVE") return null;
  const date = formatPlanDate(data.plan.vencimento);

  return (
    <Card
      className={`mb-4 flex items-start gap-2 p-3 ${
        status === "VENCIDO"
          ? "border-destructive/50 bg-destructive/10"
          : "border-primary/50 bg-primary/10"
      }`}
    >
      <CalendarClock
        className={`mt-0.5 h-4 w-4 shrink-0 ${status === "VENCIDO" ? "text-destructive" : "text-primary"}`}
      />
      <p className="text-xs text-foreground">
        {status === "VENCIDO"
          ? `Seu plano venceu em ${date}. Fale com seu treinador para renovar.`
          : `Seu plano vence em ${date}.`}
      </p>
    </Card>
  );
}
