import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { applyPlanCorrections, previewPlanCorrections } from "@/lib/plan-corrections.functions";
import { formatPlanDate } from "@/components/StudentPlanNotice";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/app/admin/alunos/correcoes")({
  head: () => ({ meta: [{ title: "Aplicar correções de vencimento — Antifofista Squad" }] }),
  component: CorrectionsPage,
});

const fmt = (d: string | null | undefined) => (d ? formatPlanDate(d) : "—");

function downloadLog(log: Record<string, unknown>[]) {
  const cols = ["aluno_id", "nome", "treinador", "acao", "valor_antes", "valor_correto", "valor_depois", "status", "aplicado_por", "aplicado_em"];
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "\uFEFF" + [cols.join(";"), ...log.map((r) => cols.map((c) => esc(r[c])).join(";"))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `log-correcoes-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}

function CorrectionsPage() {
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const preview = useServerFn(previewPlanCorrections);
  const apply = useServerFn(applyPlanCorrections);
  const previewM = useMutation({ mutationFn: (text: string) => preview({ data: { csv: text } }), onError: (e) => toast.error(e.message) });
  const applyM = useMutation({
    mutationFn: () => apply({ data: { csv: csv! } }),
    onSuccess: (r) => r.erros ? toast.error(`${r.erros} linha(s) com erro — confira o log.`) : toast.success("Correções aplicadas."),
    onError: (e) => toast.error(e.message),
  });

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setCsv(text); setFileName(f.name); applyM.reset();
    previewM.mutate(text);
  };

  const s = previewM.data?.summary;
  const sample = (previewM.data?.rows ?? []).filter((r) => r.status === "aplicar").slice(0, 10);
  const stats: [string, number | undefined][] = [
    ["Aplicar data", s?.aplicar], ["Trocar data", s?.trocar], ["Remover data", s?.remover],
    ["Já estavam certas", s?.ja_certo], ["Nome não confere", s?.nome_nao_confere],
    ["Aluno não encontrado", s?.nao_encontrado], ["Data inválida", s?.data_invalida], ["Ignoradas (manter/perguntar)", s?.ignoradas],
  ];
  const pending = (s?.aplicar ?? 0) + (s?.trocar ?? 0) + (s?.remover ?? 0);

  return (
    <div className="space-y-4">
      <Link to="/app/admin/alunos" className="text-xs text-muted-foreground inline-flex items-center gap-1"><ArrowLeft className="w-3 h-3" /> Alunos</Link>
      <div>
        <p className="tactical-heading text-xs text-primary tracking-widest">ADMIN</p>
        <h1 className="tactical-heading text-2xl">APLICAR CORREÇÕES DE VENCIMENTO</h1>
        <p className="text-sm text-muted-foreground">Só as ações “aplicar data”, “trocar data” e “remover data” são usadas. Nada é gravado antes de você confirmar.</p>
      </div>
      <Card className="p-4">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" />
          <span className="text-sm underline">{fileName || "Escolher correcoes.csv"}</span>
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {previewM.isPending && <p className="text-sm mt-2">Analisando…</p>}
      </Card>

      {s && (
        <Card className="p-4 space-y-4">
          <h2 className="tactical-heading text-sm">PRÉ-VISUALIZAÇÃO ({s.total_linhas} linhas)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {stats.map(([l, n]) => (
              <div key={l} className="rounded border p-2"><p className="text-xl font-bold">{n ?? 0}</p><p className="text-xs text-muted-foreground">{l}</p></div>
            ))}
          </div>
          {sample.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Aluno</th><th>Ação</th><th>Atual → Novo</th></tr></thead>
                <tbody>{sample.map((r) => (
                  <tr key={r.linha} className="border-t"><td className="py-1">{r.nome_app}</td><td>{r.acao}</td><td>{fmt(r.valor_antes)} → {fmt(r.valor_correto)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {!applyM.data && (
            <Button disabled={!pending || applyM.isPending} onClick={() => applyM.mutate()} className="tactical-heading text-xs">
              {applyM.isPending ? "Aplicando…" : `CONFIRMAR E APLICAR (${pending})`}
            </Button>
          )}
        </Card>
      )}

      {applyM.data && (
        <Card className="p-4 space-y-3">
          <h2 className="tactical-heading text-sm">RESULTADO</h2>
          <p className="text-sm">{applyM.data.log.filter((l) => l.status === "aplicado").length} aplicadas · {applyM.data.erros} com erro · {applyM.data.log.length} registros no log.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1">Aluno</th><th>Antes</th><th>Depois</th><th>Status</th></tr></thead>
              <tbody>{applyM.data.log.map((l, i) => (
                <tr key={i} className="border-t"><td className="py-1">{l.nome}</td><td>{fmt(l.valor_antes)}</td><td>{fmt(l.valor_depois)}</td><td>{l.status}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <Button variant="outline" onClick={() => downloadLog(applyM.data!.log)} className="tactical-heading text-xs"><Download className="w-4 h-4 mr-1" /> BAIXAR LOG CSV</Button>
        </Card>
      )}
    </div>
  );
}
