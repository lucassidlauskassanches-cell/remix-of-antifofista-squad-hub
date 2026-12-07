import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, FileSpreadsheet, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  applyPlanImportRows,
  getPlanImportBatch,
  previewPlanImport,
  reviewPlanImportRow,
  searchPlanStudents,
} from "@/lib/plan.functions";
import { formatPlanDate } from "@/components/StudentPlanNotice";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/app/admin/alunos/importar")({
  head: () => ({
    meta: [
      { title: "Importar Vencimentos — Antifofista Squad" },
      { name: "description", content: "Importação revisável e segura dos vencimentos dos alunos." },
      { property: "og:title", content: "Importar Vencimentos — Antifofista Squad" },
      { property: "og:description", content: "Importação revisável e segura dos vencimentos dos alunos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ImportPlansPage,
});

type Confidence = "ALTA" | "MEDIA" | "REVISAR" | "SEM_MATCH";
type ImportRow = {
  id: string;
  linha: number;
  nome_planilha: string;
  telefone_planilha: string | null;
  plano: string | null;
  data_compra: string | null;
  vencimento: string;
  aluno_sugerido_id: string | null;
  confianca: Confidence;
  motivo: string;
  status: "pendente" | "aplicado" | "ignorado";
  historico: boolean;
  sugerido: { id: string; full_name: string; phone: string | null; trainer_name: string | null } | null;
};

const tabs: { key: Confidence; label: string }[] = [
  { key: "ALTA", label: "ALTA" },
  { key: "MEDIA", label: "MÉDIA" },
  { key: "REVISAR", label: "REVISAR" },
  { key: "SEM_MATCH", label: "SEM MATCH" },
];

function ImportPlansPage() {
  const qc = useQueryClient();
  const preview = useServerFn(previewPlanImport);
  const fetchBatch = useServerFn(getPlanImportBatch);
  const applyRows = useServerFn(applyPlanImportRows);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [selectedHigh, setSelectedHigh] = useState<Set<string> | null>(null);

  const batchQuery = useQuery({
    queryKey: ["plan-import", batchId],
    queryFn: () => fetchBatch({ data: { batchId: batchId! } }),
    enabled: Boolean(batchId),
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => preview({ data: { arquivo: file.name, csv: await file.text() } }),
    onSuccess: (result) => {
      setSelectedHigh(null);
      setBatchId(result.batchId);
      toast.success(`${result.validas} linhas cruzadas. Revise antes de aplicar.`);
    },
    onError: (error: Error) => toast.error(error.message || "Não foi possível ler a planilha."),
  });

  const rows = (batchQuery.data?.rows ?? []) as ImportRow[];
  const highEligible = useMemo(
    () => rows.filter((row) => row.confianca === "ALTA" && row.status === "pendente" && !row.historico && row.aluno_sugerido_id),
    [rows],
  );

  const selectedHighIds = useMemo(
    () => selectedHigh ?? new Set(highEligible.map((row) => row.id)),
    [selectedHigh, highEligible],
  );

  const applyMutation = useMutation({
    mutationFn: () => applyRows({ data: { batchId: batchId!, rowIds: [...selectedHighIds] } }),
    onSuccess: (result) => {
      toast.success(`${result.aplicados} vencimento(s) aplicado(s); ${result.preservados} data(s) mais recente(s) preservada(s).`);
      void qc.invalidateQueries({ queryKey: ["plan-import", batchId] });
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
    onError: (error: Error) => toast.error(error.message || "Não foi possível aplicar os vencimentos."),
  });

  function toggleHigh(id: string) {
    setSelectedHigh((current) => {
      const next = new Set(current ?? highEligible.map((row) => row.id));
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const errors = (batchQuery.data?.erros ?? []) as { linha: number; erro: string }[];

  return (
    <div className="space-y-4">
      <Link to="/app/admin/alunos" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="mr-1 h-4 w-4" /> Voltar para alunos
      </Link>
      <div>
        <p className="tactical-heading text-xs tracking-widest text-primary">ADMIN · ALUNOS</p>
        <h1 className="tactical-heading text-2xl">IMPORTAR VENCIMENTOS</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O cruzamento é conservador: qualquer dúvida fica para revisão manual.
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-border p-4 hover:border-primary">
          <FileSpreadsheet className="h-6 w-6 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Planilha CSV separada por ponto e vírgula</span>
            <span className="block text-xs text-muted-foreground">nome;telefone;plano_atual;data_compra;vencimento</span>
          </span>
          <Upload className="h-4 w-4" />
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={uploadMutation.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadMutation.mutate(file);
              event.target.value = "";
            }}
          />
        </label>
        {uploadMutation.isPending && <p className="text-sm text-muted-foreground">Lendo e cruzando as linhas...</p>}
      </Card>

      {errors.length > 0 && (
        <Card className="space-y-2 border-destructive/40 p-4">
          <p className="tactical-heading text-xs text-destructive">LINHAS COM ERRO ({errors.length})</p>
          {errors.map((error) => (
            <p key={error.linha} className="text-xs text-muted-foreground">Linha {error.linha}: {error.erro}</p>
          ))}
        </Card>
      )}

      {batchQuery.data && (
        <Tabs defaultValue="ALTA">
          <TabsList className="grid h-auto w-full grid-cols-4">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key} className="px-1 text-[10px] sm:text-xs">
                {tab.label} ({rows.filter((row) => row.confianca === tab.key).length})
              </TabsTrigger>
            ))}
          </TabsList>

          {tabs.map((tab) => (
            <TabsContent key={tab.key} value={tab.key} className="space-y-3">
              {tab.key === "ALTA" && highEligible.length > 0 && (
                <Card className="flex items-center justify-between gap-3 p-3">
                  <p className="text-xs text-muted-foreground">{selectedHighIds.size} de {highEligible.length} selecionada(s)</p>
                  <Button
                    size="sm"
                    disabled={!selectedHighIds.size || applyMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Aplicar ${selectedHighIds.size} vencimento(s) de alta confiança?`)) applyMutation.mutate();
                    }}
                  >
                    {applyMutation.isPending ? "APLICANDO..." : "APLICAR TODOS DE ALTA CONFIANÇA"}
                  </Button>
                </Card>
              )}
              {tab.key === "SEM_MATCH" && rows.some((row) => row.confianca === "SEM_MATCH") && (
                <Button size="sm" variant="outline" onClick={() => exportSemMatch(rows.filter((row) => row.confianca === "SEM_MATCH"))}>
                  <Download className="mr-1 h-4 w-4" /> EXPORTAR SEM MATCH
                </Button>
              )}
              <div className="space-y-2">
                {rows.filter((row) => row.confianca === tab.key).map((row) => (
                  <ImportRowCard
                    key={row.id}
                    row={row}
                    selectable={tab.key === "ALTA" && row.status === "pendente" && !row.historico}
                    selected={selectedHighIds.has(row.id)}
                    onToggle={() => toggleHigh(row.id)}
                    onChanged={() => void qc.invalidateQueries({ queryKey: ["plan-import", batchId] })}
                  />
                ))}
                {!rows.some((row) => row.confianca === tab.key) && (
                  <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma linha neste grupo.</p>
                )}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}

function ImportRowCard({
  row,
  selectable,
  selected,
  onToggle,
  onChanged,
}: {
  row: ImportRow;
  selectable: boolean;
  selected: boolean;
  onToggle: () => void;
  onChanged: () => void;
}) {
  const review = useServerFn(reviewPlanImportRow);
  const [student, setStudent] = useState(row.sugerido);
  const [searching, setSearching] = useState(false);
  const mutation = useMutation({
    mutationFn: (input: { action: "aplicar" | "ignorar"; studentId?: string }) =>
      review({ data: { rowId: row.id, action: input.action, ...(input.studentId ? { studentId: input.studentId } : {}) } }),
    onSuccess: (result) => {
      toast.success(result.message);
      onChanged();
    },
    onError: (error: Error) => toast.error(error.message || "Não foi possível atualizar a linha."),
  });
  const pending = row.status === "pendente";
  const canReview = pending && (row.confianca === "MEDIA" || row.confianca === "REVISAR") && !row.historico;

  return (
    <Card className="space-y-3 p-3">
      <div className="flex items-start gap-3">
        {selectable && <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={`Selecionar linha ${row.linha}`} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold">{row.nome_planilha}</p>
            <span className="text-[10px] text-muted-foreground">LINHA {row.linha}</span>
            {row.historico && <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">HISTÓRICO</span>}
            {row.status !== "pendente" && <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">{row.status}</span>}
          </div>
          <p className="text-xs text-muted-foreground">{row.telefone_planilha || "Sem telefone"}</p>
          <p className="mt-1 text-xs text-foreground">
            {row.plano || "Plano não informado"} · compra {formatPlanDate(row.data_compra)} · vencimento {formatPlanDate(row.vencimento)}
          </p>
          <p className="mt-1 text-xs text-primary/90">{row.motivo}</p>
        </div>
      </div>

      <div className="rounded-md border border-border bg-secondary/20 p-2">
        <p className="text-[10px] tracking-wider text-muted-foreground">ALUNO SUGERIDO</p>
        {student ? (
          <p className="mt-1 text-xs text-foreground">
            {student.full_name} · {student.phone || "sem telefone"}
            <span className="block text-muted-foreground">Treinador: {student.trainer_name || "sem treinador"}</span>
          </p>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">Nenhum aluno sugerido.</p>
        )}
      </div>

      {canReview && (
        <div className="space-y-2">
          {searching ? (
            <StudentSearch
              onPick={(picked) => {
                setStudent(picked);
                setSearching(false);
              }}
            />
          ) : (
            <Button type="button" size="sm" variant="ghost" onClick={() => setSearching(true)}>
              <Search className="mr-1 h-4 w-4" /> TROCAR ALUNO
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={!student || mutation.isPending}
              onClick={() => student && mutation.mutate({ action: "aplicar", studentId: student.id })}
            >
              APLICAR NESTE ALUNO
            </Button>
            <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ action: "ignorar" })}>
              IGNORAR
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function StudentSearch({ onPick }: { onPick: (student: NonNullable<ImportRow["sugerido"]>) => void }) {
  const search = useServerFn(searchPlanStudents);
  const [term, setTerm] = useState("");
  const { data, isFetching } = useQuery({
    queryKey: ["plan-student-search", term],
    queryFn: () => search({ data: { search: term } }),
    enabled: term.trim().length >= 2,
  });
  return (
    <div className="space-y-2 rounded-md border border-border p-2">
      <Input autoFocus value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Buscar por nome ou e-mail" />
      {isFetching && <p className="text-xs text-muted-foreground">Buscando...</p>}
      {(data?.rows ?? []).map((student) => (
        <button key={student.id} type="button" className="block w-full rounded p-2 text-left hover:bg-secondary" onClick={() => onPick(student)}>
          <span className="block text-xs font-medium">{student.full_name}</span>
          <span className="block text-[11px] text-muted-foreground">{student.phone || "sem telefone"} · {student.trainer_name || "sem treinador"}</span>
        </button>
      ))}
    </div>
  );
}

function exportSemMatch(rows: ImportRow[]) {
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const lines = [
    ["nome", "telefone", "plano_atual", "data_compra", "vencimento", "motivo"].join(";"),
    ...rows.map((row) => [row.nome_planilha, row.telefone_planilha, row.plano, row.data_compra, row.vencimento, row.motivo].map(escape).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "alunos-sem-match.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
