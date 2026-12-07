import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
import { getStudentPlan, updateStudentPlan } from "@/lib/plan.functions";
import { planStatus } from "@/lib/plan-match";
import { formatPlanDate } from "@/components/StudentPlanNotice";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type StudentPlan = {
  student_id: string;
  plano: string | null;
  data_compra: string | null;
  vencimento: string;
  origem: "importacao" | "manual";
  updated_at: string;
};

const statusLabel = {
  VENCIDO: "PLANO VENCIDO",
  VENCE_EM_BREVE: "VENCE EM BREVE",
  ATIVO: "ATIVO",
  SEM_DATA: "SEM DATA",
} as const;

export function StudentPlanCard({ studentId }: { studentId: string }) {
  const fetchPlan = useServerFn(getStudentPlan);
  const { data, isPending } = useQuery({
    queryKey: ["student-plan", studentId],
    queryFn: () => fetchPlan({ data: { studentId } }),
  });

  if (isPending || !data) {
    return <p className="text-sm text-muted-foreground">Carregando vencimento...</p>;
  }

  return (
    <StudentPlanForm
      key={`${studentId}-${data.plan?.updated_at ?? "sem-data"}`}
      studentId={studentId}
      plan={(data.plan as StudentPlan | null) ?? null}
      today={data.today}
      isAdmin={data.isAdmin}
    />
  );
}

function StudentPlanForm({
  studentId,
  plan,
  today,
  isAdmin,
}: {
  studentId: string;
  plan: StudentPlan | null;
  today: string;
  isAdmin: boolean;
}) {
  const save = useServerFn(updateStudentPlan);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(!plan);
  const [plano, setPlano] = useState(plan?.plano ?? "");
  const [dataCompra, setDataCompra] = useState(plan?.data_compra ?? "");
  const [vencimento, setVencimento] = useState(plan?.vencimento ?? "");
  const status = planStatus(plan?.vencimento ?? null, today);

  const mutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          studentId,
          plano: plano.trim() || null,
          data_compra: dataCompra || null,
          vencimento,
        },
      }),
    onSuccess: () => {
      toast.success("Vencimento atualizado");
      setEditing(false);
      void qc.invalidateQueries({ queryKey: ["student-plan", studentId] });
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["trainer-panel"] });
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
    onError: (error: Error) => toast.error(error.message || "Não foi possível salvar o vencimento."),
  });

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="tactical-heading flex items-center gap-2 text-sm tracking-widest">
            <CalendarClock className="h-4 w-4 text-primary" /> VENCIMENTO DO PLANO
          </h3>
          <p className="mt-1 text-sm text-foreground">
            {plan ? `${plan.plano || "Plano não informado"} · vence em ${formatPlanDate(plan.vencimento)}` : "Nenhuma data cadastrada."}
          </p>
          {plan && (
            <p className="mt-1 text-xs text-muted-foreground">
              Compra: {formatPlanDate(plan.data_compra)}
              {isAdmin ? ` · origem: ${plan.origem === "importacao" ? "importação" : "manual"}` : ""}
            </p>
          )}
        </div>
        <span
          className={`shrink-0 rounded border px-2 py-1 text-[10px] tactical-heading ${
            status === "VENCIDO"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : status === "VENCE_EM_BREVE"
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border text-muted-foreground"
          }`}
        >
          {statusLabel[status]}
        </span>
      </div>

      {!editing && (
        <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
          ATUALIZAR VENCIMENTO
        </Button>
      )}

      {editing && (
        <div className="space-y-3 border-t border-border pt-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label className="text-xs">Plano</Label>
              <Input value={plano} onChange={(event) => setPlano(event.target.value)} placeholder="Ex.: Anual" maxLength={120} />
            </div>
            <div>
              <Label className="text-xs">Data da compra</Label>
              <Input type="date" value={dataCompra} onChange={(event) => setDataCompra(event.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Vencimento</Label>
              <Input type="date" required value={vencimento} onChange={(event) => setVencimento(event.target.value)} />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={!vencimento || mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? "SALVANDO..." : "SALVAR VENCIMENTO"}
            </Button>
            {plan && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                CANCELAR
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
