import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listStudents } from "@/lib/squad.functions";
import { getMyContext } from "@/lib/access.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus, Video, ChevronLeft, ChevronRight, CalendarClock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/admin/alunos/")({
  head: () => ({ meta: [
    { title: "Alunos — Antifofista Squad" },
    { name: "description", content: "Alunos e acompanhamento da equipe Antifofista Squad." },
    { property: "og:title", content: "Alunos — Antifofista Squad" },
    { property: "og:description", content: "Alunos e acompanhamento da equipe Antifofista Squad." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AlunosList,
});

type PlanFilter = "todos" | "VENCIDO" | "VENCE_EM_BREVE" | "ATIVO" | "SEM_DATA";
const planFilters: { key: PlanFilter; label: string }[] = [
  { key: "todos", label: "Todas as datas" },
  { key: "VENCIDO", label: "Vencidos" },
  { key: "VENCE_EM_BREVE", label: "Vence em breve" },
  { key: "ATIVO", label: "Ativos" },
  { key: "SEM_DATA", label: "Sem data" },
];

function formatDate(value: string | null) {
  if (!value) return "Sem data";
  return value.split("-").reverse().join("/");
}

function AlunosList() {
  const fetch = useServerFn(listStudents);
  const fetchContext = useServerFn(getMyContext);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [inatividade, setInatividade] = useState<"todos" | "ativos" | "inativos">("todos");
  const [vencimento, setVencimento] = useState<PlanFilter>("todos");
  const pageSize = 25;
  const { data: context } = useQuery({ queryKey: ["my-context"], queryFn: () => fetchContext() });

  const { data, isLoading } = useQuery({
    queryKey: ["students", search, page, inatividade, vencimento],
    queryFn: () => fetch({ data: { search, page, pageSize, inatividade, vencimento } }),
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="tactical-heading text-xs text-primary tracking-widest">PAINEL DO TREINADOR</p>
          <h1 className="tactical-heading text-2xl">ALUNOS</h1>
        </div>
        <div className="flex gap-2 flex-wrap">
          {context?.isAdmin && (
            <Button asChild variant="outline" className="tactical-heading text-xs">
              <Link to="/app/admin/alunos/importar">
                <CalendarClock className="w-4 h-4 mr-1" /> IMPORTAR VENCIMENTOS
              </Link>
            </Button>
          )}
          {context?.isAdmin && (
            <Button asChild variant="outline" className="tactical-heading text-xs">
              <Link to="/app/admin/alunos/correcoes">
                <CalendarClock className="w-4 h-4 mr-1" /> CORREÇÕES DE VENCIMENTO
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="tactical-heading text-xs">
            <Link to="/app/admin/galeria"><Video className="w-4 h-4 mr-1" /> GALERIA</Link>
          </Button>
          <Button asChild className="tactical-heading text-xs bg-primary text-primary-foreground">
            <Link to="/app/admin/alunos/novo"><Plus className="w-4 h-4 mr-1" /> NOVO</Link>
          </Button>
        </div>
      </div>

      <Input
        placeholder="Buscar por nome ou e-mail..."
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
      />

      <div className="flex gap-1 flex-wrap">
        {([
          ["todos", "Todos", (data?.inativos ?? 0) + (data?.ativos ?? 0)],
          ["ativos", "Ativos", data?.ativos ?? 0],
          ["inativos", "Inativos", data?.inativos ?? 0],
        ] as const).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setInatividade(key);
              setPage(1);
            }}
            className={`rounded-md border px-2 py-1 text-xs transition-colors ${
              inatividade === key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}{" "}
            <span className={key === "inativos" && count > 0 ? "text-destructive font-semibold" : "text-muted-foreground"}>
              ({count})
            </span>
          </button>
        ))}
      </div>

      <div className="flex gap-1 flex-wrap">
        {planFilters.map((filter) => (
          <button
            key={filter.key}
            type="button"
            onClick={() => {
              setVencimento(filter.key);
              setPage(1);
            }}
            className={`rounded-md border px-2 py-1 text-xs transition-colors ${
              vencimento === filter.key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {isLoading && <p className="text-muted-foreground">Carregando...</p>}
        {data?.rows.map((student) => (
          <Link key={student.id} to="/app/admin/alunos/$id" params={{ id: student.id }} className="block">
            <Card className="p-3 hover:border-primary transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{student.full_name || "(sem nome)"}</p>
                  <p className="text-xs text-muted-foreground truncate">{student.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {student.plano ? `${student.plano} · ` : ""}Vencimento: {formatDate(student.vencimento)}
                  </p>
                </div>
                <div className="flex gap-1 shrink-0 flex-wrap justify-end">
                  <PlanBadge status={student.vencimento_status} days={student.dias_para_vencer} />
                  {student.inativo && <span className="text-xs text-destructive tactical-heading">INATIVO</span>}
                  {!student.active && <span className="text-xs text-muted-foreground tactical-heading">CONTA DESATIVADA</span>}
                </div>
              </div>
            </Card>
          </Link>
        ))}
        {data && data.rows.length === 0 && <p className="text-center text-muted-foreground py-8">Nenhum aluno encontrado.</p>}
      </div>

      {data && data.total > pageSize && (
        <div className="flex items-center justify-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-sm">{page} / {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function PlanBadge({ status, days }: { status: string; days: number | null }) {
  const label = status === "VENCIDO"
    ? "VENCIDO"
    : status === "VENCE_EM_BREVE"
      ? `VENCE EM ${days} DIA${days === 1 ? "" : "S"}`
      : status === "ATIVO"
        ? "ATIVO"
        : "SEM DATA";
  return (
    <span className={`rounded border px-1.5 py-0.5 text-[10px] tactical-heading ${
      status === "VENCIDO"
        ? "border-destructive/40 bg-destructive/10 text-destructive"
        : status === "VENCE_EM_BREVE"
          ? "border-primary/40 bg-primary/10 text-primary"
          : "border-border text-muted-foreground"
    }`}>
      {label}
    </span>
  );
}
