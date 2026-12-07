import { nameKey, parsePlanDate } from "@/lib/plan-match";

export const CORRECTION_ACTIONS = ["aplicar data", "trocar data", "remover data"] as const;
export type CorrectionAction = (typeof CORRECTION_ACTIONS)[number];

export type CorrectionRow = {
  linha: number;
  aluno_id: string;
  nome_app: string;
  treinador: string;
  acao: string;
  vencimento_correto: string;
  plano: string;
  motivo: string;
};

export type CurrentPlan = { full_name: string; vencimento: string | null; plano: string | null };

export type CorrectionStatus =
  | "aplicar"
  | "já estava certo"
  | "nome não confere"
  | "aluno não encontrado"
  | "data inválida";

export type CorrectionDecision = {
  status: CorrectionStatus;
  write: "none" | "set" | "delete";
  valor_antes: string | null;
  valor_correto: string | null;
  plano_antes: string | null;
  plano_depois: string | null;
};

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const REQUIRED = ["aluno_id", "nome_app", "treinador", "acao", "vencimento_correto", "plano", "motivo"] as const;

export function parseCorrectionsCsv(text: string): CorrectionRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = splitLine(lines[0] ?? "").map((h) => h.toLowerCase());
  const missing = REQUIRED.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`Colunas ausentes no CSV: ${missing.join(", ")}`);
  const idx = Object.fromEntries(REQUIRED.map((c) => [c, header.indexOf(c)])) as Record<(typeof REQUIRED)[number], number>;
  const rows: CorrectionRow[] = [];
  lines.slice(1).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = splitLine(line);
    const get = (c: (typeof REQUIRED)[number]) => cells[idx[c]] ?? "";
    rows.push({
      linha: i + 2,
      aluno_id: get("aluno_id"),
      nome_app: get("nome_app"),
      treinador: get("treinador"),
      acao: get("acao").toLowerCase(),
      vencimento_correto: get("vencimento_correto"),
      plano: get("plano"),
      motivo: get("motivo"),
    });
  });
  return rows;
}

export function isActionable(acao: string): acao is CorrectionAction {
  return (CORRECTION_ACTIONS as readonly string[]).includes(acao.trim().toLowerCase());
}

/** Decide what to do with one actionable row. Never matches by name: current must come from aluno_id. */
export function decideCorrection(row: CorrectionRow, current: CurrentPlan | null): CorrectionDecision {
  const base = {
    valor_antes: current?.vencimento ?? null,
    plano_antes: current?.plano ?? null,
  };
  const none = (status: CorrectionStatus): CorrectionDecision => ({
    ...base, status, write: "none", valor_correto: null, plano_depois: base.plano_antes,
  });
  if (!current) return none("aluno não encontrado");
  if (nameKey(current.full_name) !== nameKey(row.nome_app)) return none("nome não confere");

  if (row.acao === "remover data") {
    if (current.vencimento === null) return none("já estava certo");
    return { ...base, status: "aplicar", write: "delete", valor_correto: null, plano_depois: null };
  }
  const target = parsePlanDate(row.vencimento_correto);
  if (!target) return none("data inválida");
  const newPlano = row.plano.trim();
  const planoDepois = newPlano && newPlano !== (current.plano ?? "") ? newPlano : current.plano;
  if (current.vencimento === target && planoDepois === current.plano) {
    return { ...base, status: "já estava certo", write: "none", valor_correto: target, plano_depois: current.plano };
  }
  return { ...base, status: "aplicar", write: "set", valor_correto: target, plano_depois: planoDepois };
}
