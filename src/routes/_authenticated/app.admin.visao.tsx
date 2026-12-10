import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminOverview } from "@/lib/squad.functions";
import { getInactivityCounts } from "@/lib/crm.functions";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Users, ShieldCheck } from "lucide-react";
import { AdminPushStatus } from "@/components/AdminPushStatus";

export const Route = createFileRoute("/_authenticated/app/admin/visao")({
  head: () => ({ meta: [
    { title: "Visão Geral — Antifofista Squad" },
    { name: "description", content: "Visão geral de alunos e treinadores do Antifofista Squad." },
    { property: "og:title", content: "Visão Geral — Antifofista Squad" },
    { property: "og:description", content: "Visão geral de alunos e treinadores do Antifofista Squad." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: VisaoGeral,
  errorComponent: ({ error }: { error: unknown }) => (
    <p className="text-destructive">{(error as Error).message}</p>
  ),
});

function summarizePlans(students: any[]) {
  return {
    vencidos: students.filter((student) => student.vencimento_status === "VENCIDO").length,
    emBreve: students.filter((student) => student.vencimento_status === "VENCE_EM_BREVE").length,
    semData: students.filter((student) => student.vencimento_status === "SEM_DATA").length,
  };
}

function VisaoGeral() {
  const fetchOverview = useServerFn(getAdminOverview);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => fetchOverview(),
  });
  const fetchCounts = useServerFn(getInactivityCounts);
  const { data: inact } = useQuery({
    queryKey: ["inactivity-counts"],
    queryFn: () => fetchCounts(),
  });
  const [filtro, setFiltro] = useState<"todos" | "inativos">("todos");
  const fmtData = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
  const allInativos = data
    ? [...data.trainers.flatMap(({ trainer, students }) =>
        students.filter((s: any) => s.inativo).map((s: any) => ({ ...s, trainerName: trainer.full_name || trainer.email }))),
       ...data.unassigned.filter((s: any) => s.inativo).map((s: any) => ({ ...s, trainerName: "Sem treinador" }))]
    : [];
  const countBy = new Map((inact?.byTrainer ?? []).map((c) => [c.trainer_id, c]));
  const allStudents = data ? [...data.trainers.flatMap((group) => group.students), ...data.unassigned] : [];
  const planTotals = summarizePlans(allStudents);

  return (
    <div className="space-y-5">
      <div>
        <p className="tactical-heading text-xs text-primary tracking-widest">
          PAINEL DO ADMIN
        </p>
        <h1 className="tactical-heading text-2xl flex items-center gap-2">
          <Users className="w-6 h-6" /> VISÃO GERAL
        </h1>
        {data && (
          <p className="text-xs text-muted-foreground mt-1">
            {data.totalStudents} aluno(s) no total
            {inact ? ` · ${inact.totalInativos} inativo(s)` : ""}
          </p>
        )}
      </div>
      <AdminPushStatus />

      {isLoading && <p className="text-muted-foreground">Carregando...</p>}

      {data && (
        <div className="flex gap-2">
          {(["todos", "inativos"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFiltro(k)}
              className={`tactical-heading text-xs px-3 py-1.5 rounded border ${filtro === k ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
            >
              {k === "todos" ? "Todos os alunos" : `Só inativos (${allInativos.length})`}
            </button>
          ))}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-3 gap-2">
          <Card className="p-3">
            <p className="text-[10px] tracking-wider text-muted-foreground">PLANOS VENCIDOS</p>
            <p className="text-2xl tactical-heading text-destructive">{planTotals.vencidos}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[10px] tracking-wider text-muted-foreground">VENCE EM 7 DIAS</p>
            <p className="text-2xl tactical-heading text-primary">{planTotals.emBreve}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[10px] tracking-wider text-muted-foreground">SEM DATA</p>
            <p className="text-2xl tactical-heading text-foreground">{planTotals.semData}</p>
          </Card>
        </div>
      )}

      {data && filtro === "inativos" && (
        <Card className="p-4 space-y-2">
          <p className="tactical-heading text-sm text-primary">
            TODOS OS INATIVOS ({allInativos.length})
          </p>
          {allInativos.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum aluno inativo.</p>
          ) : (
            <ul className="space-y-1">
              {allInativos.map((s: any) => (
                <li key={s.id}>
                  <Link to="/app/admin/alunos/$id" params={{ id: s.id }} className="block text-sm py-1 hover:text-primary">
                    <span>{s.full_name || s.email}</span>
                    <span className="block text-xs text-muted-foreground">
                      {s.trainerName} · desde {fmtData(s.inativo_desde)}{s.inativo_motivo ? ` · ${s.inativo_motivo}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {data?.trainers.map(({ trainer, students: allStudents }) => {
        const students = filtro === "inativos" ? allStudents.filter((s: any) => s.inativo) : allStudents;
        const plans = summarizePlans(allStudents);
        return (
        <Card key={trainer.id} className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <div className="flex-1">
              <p className="tactical-heading text-sm">
                {trainer.full_name || "(sem nome)"}
              </p>
              <p className="text-xs text-muted-foreground">{trainer.email}</p>
            </div>
            <span className="tactical-heading text-xs text-primary text-right">
              {(() => {
                const c = countBy.get(trainer.id);
                return c
                  ? `${c.total} alunos · ${c.inativos} inativos (${c.pct}%)`
                  : `${students.length} alunos · 0 inativos (0%)`;
              })()}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Vencidos {plans.vencidos} · Vence em breve {plans.emBreve} · Sem data {plans.semData}
          </p>
          {students.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {filtro === "inativos" ? "Nenhum aluno inativo." : "Sem alunos vinculados."}
            </p>
          ) : (
            <ul className="space-y-1">
              {students.map((s: any) => (
                <li key={s.id}>
                  <Link
                    to="/app/admin/alunos/$id"
                    params={{ id: s.id }}
                    className="flex items-center justify-between text-sm py-1 hover:text-primary"
                  >
                    <span className="min-w-0">
                      {s.full_name || s.email}
                      {s.inativo && (
                        <span className="block text-xs text-muted-foreground">
                          desde {fmtData(s.inativo_desde)}{s.inativo_motivo ? ` · ${s.inativo_motivo}` : ""}
                        </span>
                      )}
                    </span>
                    {s.inativo && (
                      <span className="text-xs text-destructive tactical-heading shrink-0">INATIVO</span>
                    )}
                    {!s.active && (
                      <span className="text-xs text-muted-foreground tactical-heading">
                        CONTA DESATIVADA
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        );
      })}

      {data && filtro === "todos" && data.unassigned.length > 0 && (
        <Card className="p-4 space-y-2 border-dashed">
          <p className="tactical-heading text-sm text-muted-foreground">
            SEM TREINADOR ({data.unassigned.length})
          </p>
          <ul className="space-y-1">
            {data.unassigned.map((s: any) => (
              <li key={s.id}>
                <Link
                  to="/app/admin/alunos/$id"
                  params={{ id: s.id }}
                  className="text-sm py-1 block hover:text-primary"
                >
                  {s.full_name || s.email}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
