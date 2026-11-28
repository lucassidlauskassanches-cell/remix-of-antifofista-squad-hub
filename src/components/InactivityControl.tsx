import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { setStudentInactive } from "@/lib/crm.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UserX, UserCheck } from "lucide-react";

const ATALHOS = [
  "Não responde mensagens",
  "Pausou a consultoria",
  "Sem registros há semanas",
  "Outro",
];

function fmt(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function InactivityControl({
  studentId,
  inatividade,
  onSaved,
}: {
  studentId: string;
  inatividade: { inativo_desde: string; motivo: string | null } | null;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const save = useServerFn(setStudentInactive);
  const [open, setOpen] = useState(false);
  const [motivo, setMotivo] = useState("");

  const mut = useMutation({
    mutationFn: (v: { inativo: boolean; motivo?: string }) =>
      save({ data: { studentId, ...v } }),
    onSuccess: (r) => {
      toast.success(r.inativo ? "Aluno marcado como inativo" : "Aluno reativado");
      setOpen(false);
      setMotivo("");
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["inactivity-counts"] });
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (inatividade) {
    return (
      <Card className="p-3 border-destructive/40 bg-destructive/5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="text-sm min-w-0">
          <span className="tactical-heading text-destructive">INATIVO</span> desde{" "}
          {fmt(inatividade.inativo_desde)}
          {inatividade.motivo ? ` · ${inatividade.motivo}` : ""}
        </p>
        <Button
          size="sm"
          variant="outline"
          className="tactical-heading text-xs shrink-0"
          disabled={mut.isPending}
          onClick={() => mut.mutate({ inativo: false })}
        >
          <UserCheck className="w-4 h-4 mr-1" /> REATIVAR
        </Button>
      </Card>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        className="tactical-heading text-xs w-full border-destructive/40 text-destructive"
        onClick={() => setOpen(true)}
      >
        <UserX className="w-4 h-4 mr-1" /> MARCAR COMO INATIVO
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="tactical-heading">MARCAR COMO INATIVO</DialogTitle>
            <DialogDescription>
              O aluno sai da lista principal e do ranking. Ele não vê essa marcação e continua usando o app normalmente.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {ATALHOS.map((a) => (
              <Button
                key={a}
                type="button"
                size="sm"
                variant={motivo === a ? "default" : "outline"}
                className="text-xs"
                onClick={() => setMotivo(a === "Outro" ? "" : a)}
              >
                {a}
              </Button>
            ))}
          </div>
          <Textarea
            placeholder="Motivo (opcional)"
            maxLength={500}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="tactical-heading"
              disabled={mut.isPending}
              onClick={() => mut.mutate({ inativo: true, motivo: motivo.trim() || undefined })}
            >
              CONFIRMAR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
