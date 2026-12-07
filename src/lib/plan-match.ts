export type Confidence = "ALTA" | "MEDIA" | "REVISAR" | "SEM_MATCH";
export type PlanStatus = "VENCIDO" | "VENCE_EM_BREVE" | "ATIVO" | "SEM_DATA";

export interface PlanStudent {
  id: string;
  nome: string;
  telefone?: string | null;
}

export interface MatchInput {
  nome: string;
  telefone?: string | null;
}

export interface MatchResult {
  confidence: Confidence;
  studentId: string | null;
  candidateIds: string[];
  reason: string;
}

const BR_DDDS = new Set(
  (
    "11 12 13 14 15 16 17 18 19 21 22 24 27 28 " +
    "31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
    "51 53 54 55 61 62 63 64 65 66 67 68 69 " +
    "71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
    "91 92 93 94 95 96 97 98 99"
  ).split(" "),
);

export function phoneKey(value?: string | null): string | null {
  const raw = value?.trim() ?? "";
  let digits = raw.replace(/\D/g, "");
  const explicitInternational = /^(?:\+|00)/.test(raw);
  if (raw.startsWith("00")) digits = digits.slice(2);
  if (digits.length < 10) return null;

  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  } else if (explicitInternational) {
    return `INTL:${digits}`;
  }

  const domestic =
    (digits.length === 10 || digits.length === 11) &&
    BR_DDDS.has(digits.slice(0, 2)) &&
    (digits.length === 10 || digits[2] === "9");
  return domestic ? digits.slice(0, 2) + digits.slice(-8) : `INTL:${digits}`;
}

export function nameKey(value?: string | null): string {
  let text = value ?? "";
  while (/\([^()]*\)/.test(text)) text = text.replace(/\([^()]*\)/g, " ");
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word && !/^(de|da|do|dos|das|e)$/.test(word))
    .join(" ");
}

export function namesCompatible(a: string, b: string): boolean {
  const left = nameKey(a).split(" ").filter(Boolean);
  const right = nameKey(b).split(" ").filter(Boolean);
  if (!left.length || !right.length || left[0] !== right[0]) return false;
  return left.every((word) => right.includes(word)) || right.every((word) => left.includes(word));
}

export function classifyMatch(row: MatchInput, students: readonly PlanStudent[]): MatchResult {
  const people = [...new Map(students.map((student) => [student.id, student])).values()];
  const name = nameKey(row.nome);
  const phone = phoneKey(row.telefone);
  const words = name ? name.split(" ") : [];
  const result = (confidence: Confidence, candidates: readonly PlanStudent[], reason: string): MatchResult => ({
    confidence,
    studentId: candidates.length === 1 ? (candidates[0]?.id ?? null) : null,
    candidateIds: candidates.map((student) => student.id),
    reason,
  });

  const phoneMatches = phone ? people.filter((student) => phoneKey(student.telefone) === phone) : [];
  if (phoneMatches.length > 1) return result("REVISAR", phoneMatches, "Telefone compartilhado por mais de um aluno.");

  const phoneStudent = phoneMatches[0];
  if (phoneStudent) {
    if (words.length < 2 || nameKey(phoneStudent.nome).split(" ").length < 2) {
      return result("REVISAR", phoneMatches, "Nome insuficiente: apenas o primeiro nome.");
    }
    return namesCompatible(row.nome, phoneStudent.nome)
      ? result("ALTA", phoneMatches, "Telefone único e nome compatível.")
      : result("REVISAR", phoneMatches, "Telefone igual, mas nome incompatível.");
  }

  const exact = name ? people.filter((student) => nameKey(student.nome) === name) : [];
  if (exact.length > 1) return result("REVISAR", exact, "Nome idêntico em mais de um aluno.");
  if (exact.length === 1 && words.length >= 2) {
    return result("MEDIA", exact, "Nome completo idêntico e único, sem telefone correspondente.");
  }

  const compatible = name ? people.filter((student) => namesCompatible(row.nome, student.nome)) : [];
  if (compatible.length) {
    return result(
      "REVISAR",
      compatible,
      words.length === 1 ? "Apenas o primeiro nome." : "Nome compatível, mas não idêntico, sem telefone correspondente.",
    );
  }
  return result("SEM_MATCH", [], "Nenhum aluno encontrado.");
}

export function parsePlanDate(value: string): string | null {
  const text = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!iso && !br) return null;
  const year = Number(iso ? iso[1] : br?.[3]);
  const month = Number(iso ? iso[2] : br?.[2]);
  const day = Number(iso ? iso[3] : br?.[1]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > (days[month - 1] ?? 0)) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function requiredDate(value: string): string {
  const parsed = parsePlanDate(value);
  if (!parsed) throw new RangeError(`Data inválida: ${value}`);
  return parsed;
}

function calendarDay(iso: string): number {
  return new Date(`${requiredDate(iso)}T00:00:00.000Z`).getTime() / 86_400_000;
}

export function planStatus(vencimento: string | null | undefined, hoje: string): PlanStatus {
  const today = requiredDate(hoje);
  if (vencimento == null || vencimento.trim() === "") return "SEM_DATA";
  const difference = calendarDay(vencimento) - calendarDay(today);
  if (difference < 0) return "VENCIDO";
  return difference <= 7 ? "VENCE_EM_BREVE" : "ATIVO";
}

export function daysUntilPlanExpiration(vencimento: string, hoje: string): number {
  return calendarDay(vencimento) - calendarDay(hoje);
}

/** Uma importação nunca substitui uma data igual ou mais recente. */
export function canApplyExpiration(current: string | null | undefined, incoming: string): boolean {
  const next = requiredDate(incoming);
  if (!current) return true;
  return calendarDay(next) > calendarDay(current);
}

export interface AssignedPlanRow {
  studentId: string;
  vencimento: string;
}

export function selectLatestByStudent<T extends AssignedPlanRow>(
  rows: readonly T[],
): Array<{ studentId: string; latest: T; history: T[] }> {
  const groups = new Map<string, Array<{ row: T; date: string; index: number }>>();
  rows.forEach((row, index) => {
    const entry = { row, date: requiredDate(row.vencimento), index };
    const group = groups.get(row.studentId);
    if (group) group.push(entry);
    else groups.set(row.studentId, [entry]);
  });
  return [...groups].map(([studentId, entries]) => {
    entries.sort((a, b) => b.date.localeCompare(a.date) || a.index - b.index);
    const first = entries[0];
    if (!first) throw new Error("Grupo vazio.");
    return { studentId, latest: first.row, history: entries.slice(1).map((entry) => entry.row) };
  });
}

export interface PlanCsvRow extends MatchInput {
  line: number;
  plano_atual: string;
  data_compra: string | null;
  vencimento: string;
}

export interface CsvError {
  line: number;
  message: string;
}

export function parsePlanCsv(text: string): { rows: PlanCsvRow[]; errors: CsvError[] } {
  const records: Array<{ line: number; cells: string[]; malformed: boolean }> = [];
  let cells: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  let malformed = false;
  let line = 1;
  let startLine = 1;
  const source = text.replace(/^\uFEFF/, "");

  const finish = () => {
    cells.push(field);
    if (cells.some((cell) => cell.trim()) || malformed) records.push({ line: startLine, cells, malformed });
    cells = [];
    field = "";
    closed = false;
    malformed = false;
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += char;
        if (char === "\n" || (char === "\r" && source[i + 1] !== "\n")) line++;
      }
      continue;
    }
    if (char === ";") {
      cells.push(field);
      field = "";
      closed = false;
    } else if (char === "\n" || char === "\r") {
      finish();
      if (char === "\r" && source[i + 1] === "\n") i++;
      line++;
      startLine = line;
    } else if (char === '"' && field === "" && !closed) {
      quoted = true;
    } else {
      if (char === '"' || (closed && char?.trim())) malformed = true;
      field += char;
    }
  }
  if (quoted) malformed = true;
  finish();

  const errors: CsvError[] = [];
  const rows: PlanCsvRow[] = [];
  const header = records.shift();
  const columns = ["nome", "telefone", "plano_atual", "data_compra", "vencimento"];
  if (!header) return { rows, errors: [{ line: 1, message: "Cabeçalho ausente." }] };
  const names = header.cells.map((cell) => cell.trim().toLowerCase());
  if (header.malformed || columns.some((column) => names.filter((name) => name === column).length !== 1)) {
    return { rows, errors: [{ line: header.line, message: "Cabeçalho inválido: cada coluna obrigatória deve aparecer uma vez." }] };
  }

  for (const record of records) {
    if (record.malformed || record.cells.length !== names.length) {
      errors.push({ line: record.line, message: "CSV malformado ou quantidade de colunas incorreta." });
      continue;
    }
    const get = (column: string) => (record.cells[names.indexOf(column)] ?? "").trim();
    const nome = get("nome");
    const purchase = get("data_compra");
    const expiration = parsePlanDate(get("vencimento"));
    const purchaseDate = purchase ? parsePlanDate(purchase) : null;
    if (!nome || !expiration || (purchase && !purchaseDate)) {
      errors.push({ line: record.line, message: !nome ? "Nome obrigatório." : "Data inválida ou vencimento ausente." });
      continue;
    }
    rows.push({
      line: record.line,
      nome,
      telefone: get("telefone"),
      plano_atual: get("plano_atual"),
      data_compra: purchaseDate,
      vencimento: expiration,
    });
  }
  return { rows, errors };
}
