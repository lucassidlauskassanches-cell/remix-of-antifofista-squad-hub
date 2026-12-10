import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { sendTestPushToMe, getCronLastRuns } from "@/lib/push-admin.functions";

export function AdminPushStatus() {
  const send = useServerFn(sendTestPushToMe);
  const runs = useServerFn(getCronLastRuns);
  const q = useQuery({ queryKey: ["admin", "cron-runs"], queryFn: () => runs() });
  const m = useMutation({
    mutationFn: () => send(),
    onSuccess: (r) => toast.success(`Enviadas: ${r.sent} · Falharam: ${r.failed}`),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao enviar"),
  });
  return (
    <Card className="p-4 space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="tactical-heading text-sm flex items-center gap-2 min-w-0"><Bell className="w-4 h-4 shrink-0" /> NOTIFICAÇÕES</h2>
        <button type="button" onClick={() => m.mutate()} disabled={m.isPending}
          className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider bg-primary text-primary-foreground disabled:opacity-60">
          {m.isPending ? "Enviando..." : "Enviar notificação de teste para mim"}
        </button>
      </div>
      {m.data && <p className="text-xs text-muted-foreground">Último teste: {m.data.sent} enviada(s), {m.data.failed} falha(s).</p>}
      <ul className="text-xs space-y-1">
        {(q.data ?? []).map((j) => (
          <li key={j.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <span className="min-w-0 truncate">{j.label} <span className="text-muted-foreground">({j.schedule})</span></span>
            <span className={j.status == null ? "text-muted-foreground" : j.status === 200 ? "text-primary" : "text-destructive"}>
              {j.ranAt ? `${new Date(j.ranAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · HTTP ${j.status}` : "Ainda não executou"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
