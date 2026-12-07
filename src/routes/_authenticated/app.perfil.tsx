import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyContext } from "@/lib/access.functions";
import { getMyPlan } from "@/lib/plan.functions";
import { formatPlanDate } from "@/components/StudentPlanNotice";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/app/perfil")({
  head: () => ({
    meta: [
      { title: "Meu Perfil — Antifofista Squad" },
      { name: "description", content: "Seus dados e o vencimento do seu plano no Antifofista Squad." },
      { property: "og:title", content: "Meu Perfil — Antifofista Squad" },
      { property: "og:description", content: "Seus dados e o vencimento do seu plano no Antifofista Squad." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const fetchContext = useServerFn(getMyContext);
  const fetchPlan = useServerFn(getMyPlan);
  const contextQuery = useQuery({ queryKey: ["my-context"], queryFn: () => fetchContext() });
  const planQuery = useQuery({ queryKey: ["my-student-plan"], queryFn: () => fetchPlan() });

  if (!contextQuery.data || !planQuery.data) {
    return <p className="text-sm text-muted-foreground">Carregando perfil...</p>;
  }

  const profile = contextQuery.data.profile;
  const plan = planQuery.data.plan;

  return (
    <div className="space-y-4">
      <div>
        <p className="tactical-heading text-xs tracking-widest text-primary">MINHA CONTA</p>
        <h1 className="tactical-heading text-2xl">PERFIL</h1>
      </div>
      <Card className="space-y-2 p-4">
        <p className="font-medium text-foreground">{profile?.full_name || "Aluno"}</p>
        <p className="text-sm text-muted-foreground">{profile?.email}</p>
      </Card>
      <Card className="p-4">
        <p className="tactical-heading text-xs tracking-widest text-muted-foreground">MEU PLANO</p>
        <p className="mt-2 text-sm text-foreground">
          {plan
            ? `Plano: ${plan.plano || "não informado"} · vence em ${formatPlanDate(plan.vencimento)}`
            : "Plano: vencimento ainda não informado pelo treinador."}
        </p>
      </Card>
    </div>
  );
}
