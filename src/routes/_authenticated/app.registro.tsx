import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, useIsMutating } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getMyDayRegistro,
  getMyWeightHistory,
  addWater,
  setWater,
  setTrained,
  setRestDay,
  upsertMealCheck,
  upsertWeightEntry,
  ackMilestone,
} from "@/lib/registro.functions";
import { getMyContext } from "@/lib/access.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Droplet,
  Scale,
  Share2,
  Download,
  Star,
  Trophy,
  Flame,
  Shield,
  Moon,
  Plane,
  X,
  CalendarCheck,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { PatenteCard, getPatente } from "@/components/PatenteCard";
import { StreakMilestoneCard } from "@/components/StreakMilestoneCard";
import { PushNotificationsCard } from "@/components/PushNotificationsCard";
import { RotatingBannerStrip } from "@/components/RotatingBannerStrip";
import { RankingCard } from "@/components/RankingCard";
import { calcScore } from "@/lib/registro-rules";
import { OptimisticDayQueue } from "@/lib/registro-optimistic";
import { NeutralDaysControl } from "@/components/NeutralDaysControl";
import { useDayRollover, useSaoPauloToday } from "@/hooks/use-sao-paulo-today";
import html2canvas from "html2canvas-pro";


export const Route = createFileRoute("/_authenticated/app/registro")({
  component: RegistroPage,
  head: () => ({
    meta: [
      { title: "Meu Registro — Antifofista Squad" },
      { property: "og:title", content: "Meu Registro — Antifofista Squad" },
      { property: "og:description", content: "Água, refeições, treino e sequência diária no Antifofista Squad." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        name: "description",
        content:
          "Check-in diário: água, peso, treino e refeições. Ganhe sua patente antifofista.",
      },
    ],
  }),
});

function todaySP(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

type DayData = any;

function computeScoreLocal(day: DayData): number {
  return calcScore({
    waterMl: day.log?.water_ml ?? 0, waterGoalMl: day.waterGoalMl,
    trained: !!day.log?.trained, restDay: !!day.log?.rest_day,
    totalMeals: day.dietMealNames?.length ?? day.meals?.length ?? 0,
    mealRatings: (day.meals ?? []).filter((m: any) => m.done).map((m: any) => Number(m.rating) || 0),
  });
}

/** Turns technical failures into an instruction the student can follow. */
function friendlyError(e: any, fallback: string): string {
  const msg = String(e?.message ?? "");
  if (!msg || /failed to fetch|networkerror|load failed|fetch/i.test(msg)) return fallback;
  if (/jwt|auth|session/i.test(msg)) return "Sua sessão expirou. Saia e entre de novo no app.";
  if (/^erro$/i.test(msg) || /violates|duplicate key|permission denied|42\d{3}/i.test(msg)) return fallback;
  return msg;
}

function RegistroPage() {
  const qc = useQueryClient();
  const today = useSaoPauloToday();
  const [date, setDate] = useState<string>(today);
  // App left open overnight: a screen showing the old "today" moves to the new today.
  useDayRollover(today, (oldToday, newToday) => setDate((cur) => (cur === oldToday ? newToday : cur)));
  const fetchDay = useServerFn(getMyDayRegistro);
  const fetchCtx = useServerFn(getMyContext);

  const ctxQ = useQuery({ queryKey: ["my-context"], queryFn: () => fetchCtx() });
  const dayKey = ["registro", date] as const;
  const pendingCount = useIsMutating({ mutationKey: ["registro-write"] });
  const queues = useRef(new Map<string, OptimisticDayQueue<DayData>>());
  const sequence = useRef(0);
  const dayQ = useQuery({
    queryKey: dayKey,
    queryFn: () => fetchDay({ data: { date } }),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: pendingCount === 0,
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["registro"] });
    qc.invalidateQueries({ queryKey: ["weight-history"] });
  };

  async function optimisticPatch(mutator: (d: any) => void) {
    const key = [...dayKey];
    await qc.cancelQueries({ queryKey: key });
    let queue = queues.current.get(date);
    if (!queue || queue.pending === 0) {
      const current = qc.getQueryData<DayData>(key);
      if (!current) return { key, date, id: ++sequence.current };
      queue = new OptimisticDayQueue(current);
      queues.current.set(date, queue);
    }
    const id = ++sequence.current;
    const next = queue.add(id, d => {
      if (!d.log) d.log = { water_ml: 0, trained: false, rest_day: false, daily_score: 0 };
      mutator(d);
      d.log.daily_score = computeScoreLocal(d);
    });
    qc.setQueryData(key, next);
    return { key, date, id };
  }
  type PatchContext = Awaited<ReturnType<typeof optimisticPatch>>;
  async function settlePatch(ctx: PatchContext | undefined, server?: DayData) {
    if (!ctx) return;
    await qc.cancelQueries({ queryKey: ctx.key });
    const queue = queues.current.get(ctx.date);
    if (queue) qc.setQueryData(ctx.key, queue.settle(ctx.id, server));
    else if (server) qc.setQueryData(ctx.key, server);
  }
  function toastMutationError(e: any) {
    toast.error(friendlyError(e, "Não foi possível salvar. Confira sua conexão e toque de novo."));
  }
  const writeOptions = {
    mutationKey: ["registro-write"],
    scope: { id: "registro-daily-writes" },
    onSuccess: async (result: { day: DayData }, _v: unknown, ctx: PatchContext | undefined) => settlePatch(ctx, result.day),
  };

  const addWaterFn = useServerFn(addWater);
  const setWaterFn = useServerFn(setWater);
  const setTrainedFn = useServerFn(setTrained);
  const setRestDayFn = useServerFn(setRestDay);
  const mealFn = useServerFn(upsertMealCheck);
  const ackFn = useServerFn(ackMilestone);

  const mAddWater = useMutation({
    ...writeOptions,
    mutationFn: (deltaMl: number) => addWaterFn({ data: { deltaMl, date } }),
    onMutate: (deltaMl: number) =>
      optimisticPatch((d) => {
        const cur = d.log.water_ml ?? 0;
        d.log.water_ml = Math.max(0, Math.min(20000, cur + deltaMl));
      }),
    retry: 0,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    onError: async (e: any, _v, ctx) => {
      await settlePatch(ctx);
      toastMutationError(e);
    },
  });
  const mSetWater = useMutation({
    ...writeOptions,
    mutationFn: (waterMl: number) => setWaterFn({ data: { waterMl, date } }),
    onMutate: (waterMl: number) =>
      optimisticPatch((d) => {
        d.log.water_ml = Math.max(0, Math.min(20000, waterMl));
      }),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    onError: async (e: any, _v, ctx) => {
      await settlePatch(ctx);
      toastMutationError(e);
    },
  });
  const mTrained = useMutation({
    ...writeOptions,
    mutationFn: (t: boolean) => setTrainedFn({ data: { trained: t, date } }),
    onMutate: (t: boolean) =>
      optimisticPatch((d) => {
        d.log.trained = t;
      }),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    onError: async (e: any, _v, ctx) => {
      await settlePatch(ctx);
      toastMutationError(e);
    },
  });
  const mRest = useMutation({
    ...writeOptions,
    mutationFn: (r: boolean) => setRestDayFn({ data: { restDay: r, date } }),
    onMutate: (r: boolean) =>
      optimisticPatch((d) => {
        d.log.rest_day = r;
      }),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    onError: async (e: any, _v, ctx) => {
      await settlePatch(ctx);
      toastMutationError(e);
    },
  });
  const mMeal = useMutation({
    ...writeOptions,
    mutationFn: (v: { mealName: string; done?: boolean; rating?: number }) =>
      mealFn({ data: { ...v, date } }),
    onMutate: (v) =>
      optimisticPatch((d) => {
        const m = (d.meals ?? []).find((x: any) => x.meal_name === v.mealName);
        if (!m) return;
        if (v.done !== undefined) m.done = v.done;
        if (v.rating !== undefined) {
          m.rating = v.rating;
          m.done = true;
        }
      }),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    onError: async (e: any, _v, ctx) => {
      await settlePatch(ctx);
      toastMutationError(e);
    },
  });

  if (!dayQ.data) return <p className="p-4">Carregando...</p>;
  const d = dayQ.data;
  const goal = d.waterGoalMl;
  const consumed = d.log?.water_ml ?? 0;
  const score = Number(d.log?.daily_score ?? 0);
  const readOnly = !d.isEditable;
  const studentName = ctxQ.data?.profile?.full_name ?? "Soldado";
  const streak = d.streak;
  const patente = d.patente;
  const isRestDay = !!(d.log as any)?.rest_day;


  return (
    <div className="space-y-4">
      {/* header: date nav */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setDate((cur) => addDays(cur, -1))}
          disabled={pendingCount > 0}
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <div className="text-center">
          <div className="tactical-heading text-xl">
            {d.isToday
              ? "HOJE"
              : d.isYesterday
                ? "ONTEM"
                : new Date(date + "T12:00:00").toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "long",
                  })}
          </div>
          {!d.isToday && d.isEditable && (
            <div className="text-[10px] tracking-widest text-primary">
              VOCÊ AINDA PODE PREENCHER
            </div>
          )}
          {!d.isToday && (
            <button
              disabled={pendingCount > 0}
              onClick={() => setDate(today)}
              className="text-xs text-primary underline"
            >
              voltar pra hoje
            </button>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setDate((cur) => addDays(cur, 1))}
          disabled={date >= today || pendingCount > 0}
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {/* SCORE */}
      <ScoreBanner score={score} readOnly={readOnly} isToday={d.isToday} onShare={() => {}} />

      {d.isNeutralDay && <p className="text-sm text-primary border-l-2 border-primary pl-3">VIAGEM / DESCANSO · Dia neutro na sequência</p>}
      {/* WATER */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Droplet className="w-4 h-4 text-primary" />
          <h2 className="tactical-heading text-sm tracking-widest">ÁGUA</h2>
          {isRestDay && (
            <span className="ml-auto text-[10px] tracking-widest text-primary">
              PESO 40%
            </span>
          )}
        </div>
        <WaterRing consumed={consumed} goal={goal} />
        <div className="text-center text-xs text-muted-foreground">
          Meta: {goal ? `${fmtBR(goal / 1000, 2)} L` : "defina seu peso"} —
          coeficiente {d.waterMlPerKg} ml/kg
        </div>
        {!readOnly && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {[250, 500, 1000].map((v) => (
                <Button
                  key={v}
                  variant="outline"
                  onClick={() => mAddWater.mutate(v)}
                >
                  +{v >= 1000 ? `${v / 1000}L` : `${v}ml`}
                </Button>
              ))}
              <Button
                variant="outline"
                onClick={() => mAddWater.mutate(-250)}
                disabled={consumed <= 0}
              >
                −250
              </Button>
            </div>
            <div className="flex gap-2">
              <WaterTotalInput consumed={consumed} onSave={(v) => mSetWater.mutate(v)} />
            </div>
          </>
        )}
      </Card>

      {/* TREINO / DESCANSO */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4 text-primary" />
          <h2 className="tactical-heading text-sm tracking-widest">
            TREINO DE HOJE
          </h2>
        </div>
        {isRestDay ? (
          <p className="text-xs text-muted-foreground">
            Dia de descanso ativo. Peso do treino redistribuído para água (40%)
            e alimentação (60%).
          </p>
        ) : (
          <Button
            variant={d.log?.trained ? "default" : "outline"}
            className="w-full"
            onClick={() => mTrained.mutate(!d.log?.trained)}
            disabled={readOnly}
          >
            {d.log?.trained ? "✓ TREINEI HOJE" : "MARCAR: TREINEI HOJE"}
          </Button>
        )}
        <Button
          variant={isRestDay ? "default" : "outline"}
          size="sm"
          className="w-full"
          onClick={() => mRest.mutate(!isRestDay)}
          disabled={readOnly}
        >
          <Moon className="w-4 h-4 mr-2" />
          {isRestDay ? "✓ DIA DE DESCANSO" : "MARCAR DIA DE DESCANSO"}
        </Button>
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full text-xs">
              <Plane className="w-4 h-4 mr-2" />
              Vou viajar / dia neutro
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Viagem / dia neutro</DrawerTitle>
              <DrawerDescription>Dias neutros não quebram nem somam na sua sequência.</DrawerDescription>
            </DrawerHeader>
            <div className="px-4 pb-6">
              <NeutralDaysControl today={today} />
            </div>
          </DrawerContent>
        </Drawer>
      </Card>


      {/* REFEIÇÕES */}
      <Card className="p-4 space-y-3">
        <h2 className="tactical-heading text-sm tracking-widest">
          REFEIÇÕES DO DIA
        </h2>
        {d.meals.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sem plano nutricional ativo. Peça para o seu treinador subir a
            dieta.
          </p>
        ) : (
          d.meals.map((m) => (
            <MealRow
              key={m.meal_name}
              meal={m}
              readOnly={readOnly}
              onDone={(done) =>
                mMeal.mutate({ mealName: m.meal_name, done })
              }
              onRate={(rating) =>
                mMeal.mutate({ mealName: m.meal_name, rating, done: true })
              }
            />
          ))
        )}
      </Card>

      {/* PESO */}
      <WeightCard currentKg={d.weightKg} date={date} readOnly={readOnly} onSaved={invalidateAll} />

      {/* STREAK */}
      <StreakBanner
          streak={streak}
          patente={patente}
          onAck={(m) => {
            ackFn({ data: { milestone: m } }).finally(() => invalidateAll());
          }}
          studentName={studentName}
      />

      <RankingCard />
      {/* PRÓXIMO CHECK-IN */}
      <CheckinAviso date={d.proximoCheckin} today={today} />

      <RotatingBannerStrip />
      <PushNotificationsCard />
      {/* SHARE */}
      <ShareSection score={score} date={date} studentName={studentName} />
    </div>
  );
}

function fmtBR(n: number, digits: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// ---------- score banner ----------
function ScoreBanner({ score, readOnly, isToday }: { score: number; readOnly: boolean; isToday: boolean; onShare: () => void }) {
  const p = getPatente(score, isToday);
  return (
    <Card
      className="p-4 border-2 relative overflow-hidden"
      style={{ borderColor: p.accent }}
    >
      <div className="flex items-center gap-3">
        <Trophy className="w-6 h-6" style={{ color: p.accent }} />
        <div className="flex-1">
          <div className="text-[10px] tracking-widest text-muted-foreground">
            {readOnly ? "SCORE DO DIA" : "SCORE ATUAL"}
          </div>
          <div
            className="tactical-heading text-4xl leading-none"
            style={{ color: p.accent }}
          >
            {fmtBR(Math.round(score), 0)}%
          </div>
        </div>
      </div>
      <div
        className="mt-2 tactical-heading text-sm tracking-widest"
        style={{ color: p.accent }}
      >
        {p.rank}
      </div>
      <p className="text-xs text-muted-foreground mt-1">{p.message}</p>
    </Card>
  );
}

// ---------- water ring ----------
function WaterRing({ consumed, goal }: { consumed: number; goal: number }) {
  const pct = goal > 0 ? Math.min(consumed / goal, 1) : 0;
  const size = 160;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - pct);
  return (
    <div className="flex justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={stroke}
            strokeDasharray={c}
            strokeDashoffset={off}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 300ms ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="tactical-heading text-2xl">
            {fmtBR(consumed / 1000, 2)} L
          </div>
          <div className="text-[10px] text-muted-foreground">
            {fmtBR(Math.round(pct * 100), 0)}%
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- meal row ----------
function MealRow({
  meal,
  readOnly,
  onDone,
  onRate,
}: {
  meal: { id: string; meal_name: string; done: boolean; rating: number };
  readOnly: boolean;
  onDone: (done: boolean) => void;
  onRate: (rating: number) => void;
}) {
  return (
    <div className="border border-border rounded p-3 space-y-2">
      <button
        onClick={() => !readOnly && onDone(!meal.done)}
        disabled={readOnly}
        className={`w-full flex items-center gap-2 text-left ${
          meal.done ? "text-primary" : "text-foreground"
        }`}
      >
        <span
          className={`w-5 h-5 rounded border-2 flex items-center justify-center text-xs ${
            meal.done
              ? "bg-primary border-primary text-primary-foreground"
              : "border-muted-foreground"
          }`}
        >
          {meal.done ? "✓" : ""}
        </span>
        <span className="tactical-heading text-sm flex-1">
          {meal.meal_name}
        </span>
      </button>
      {meal.done && (
        <div className="flex items-center gap-1 pl-7">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => !readOnly && onRate(n)}
              disabled={readOnly}
              aria-label={`${n} estrelas`}
            >
              <Star
                className="w-5 h-5"
                fill={n <= meal.rating ? "currentColor" : "none"}
                style={{
                  color: n <= meal.rating ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))",
                }}
              />
            </button>
          ))}
          <span className="text-xs text-muted-foreground ml-2">
            fidelidade
          </span>
        </div>
      )}
    </div>
  );
}

// ---------- weight ----------
function WaterTotalInput({ consumed, onSave }: { consumed: number; onSave: (ml: number) => void }) {
  const [value, setValue] = useState(String(consumed));
  const focused = useRef(false);
  // Follow +250/−250 taps only while the student is not typing.
  useEffect(() => { if (!focused.current) setValue(String(consumed)); }, [consumed]);
  return (
    <Input
      type="number"
      min={0}
      max={20000}
      inputMode="numeric"
      placeholder="Total ml"
      value={value}
      onFocus={() => { focused.current = true; }}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        focused.current = false;
        const ml = parseWaterTotal(value);
        if (ml !== null && ml !== consumed) onSave(ml);
        else setValue(String(consumed));
      }}
    />
  );
}

function parseWaterTotal(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  const ml = Number(text);
  return Number.isInteger(ml) && ml >= 0 && ml <= 20000 ? ml : null;
}

function WeightCard({
  currentKg,
  date,
  readOnly,
  onSaved,
}: {
  currentKg: number;
  date: string;
  readOnly: boolean;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const fetchHist = useServerFn(getMyWeightHistory);
  const upsert = useServerFn(upsertWeightEntry);
  const [val, setVal] = useState<string>("");
  const histQ = useQuery({
    queryKey: ["weight-history"],
    queryFn: () => fetchHist(),
  });
  const mSave = useMutation({
    mutationKey: ["registro-write"],
    scope: { id: "registro-daily-writes" },
    mutationFn: (kg: number) => upsert({ data: { weightKg: kg, date } }),
    onMutate: async () => { await qc.cancelQueries({ queryKey: ["registro", date] }); },
    onSuccess: (result) => {
      qc.setQueryData(["registro", date], result.day);
      toast.success("Peso registrado");
      setVal("");
      onSaved();
    },
    onError: (e: any) => toast.error(friendlyError(e, "Não deu para salvar o peso. Confira a conexão e toque em salvar de novo.")),
  });

  const data =
    histQ.data?.entries.map((e) => ({
      date: e.entry_date.slice(5), // MM-DD
      kg: Number(e.weight_kg),
    })) ?? [];

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Scale className="w-4 h-4 text-primary" />
        <h2 className="tactical-heading text-sm tracking-widest">PESO</h2>
        {currentKg > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            atual: {fmtBR(currentKg, 1)} kg
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <Input
          type="number"
          step="0.1"
          min={20}
          max={400}
          placeholder="Peso (kg) do dia"
          disabled={readOnly}
          value={val}
          onChange={(e) => setVal(e.currentTarget.value)}
        />
        <Button
          onClick={() => {
            const n = Number(val);
            if (Number.isFinite(n) && n >= 20 && n <= 400) mSave.mutate(n);
            else toast.error("Peso inválido. Digite um valor entre 20 e 400 kg, por exemplo 72,5.");
          }}
          disabled={readOnly || mSave.isPending || !val}
        >
          REGISTRAR
        </Button>
      </div>
      {data.length >= 2 && (
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
              />
              <YAxis
                domain={["dataMin - 1", "dataMax + 1"]}
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                width={30}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  fontSize: 12,
                }}
              />
              <Line
                type="monotone"
                dataKey="kg"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

// ---------- share ----------
function ShareSection({
  score,
  date,
  studentName,
}: {
  score: number;
  date: string;
  studentName: string;
}) {
  const [format, setFormat] = useState<"story" | "square">("story");
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  async function capture(): Promise<Blob | null> {
    if (!cardRef.current) return null;
    const canvas = await html2canvas(cardRef.current, {
      backgroundColor: "#000",
      scale: 1,
      useCORS: true,
      logging: false,
    });
    return await new Promise((res) =>
      canvas.toBlob((b) => res(b), "image/png", 0.95),
    );
  }

  async function handleShare() {
    setBusy(true);
    try {
      const blob = await capture();
      if (!blob) throw new Error("Falha ao gerar imagem");
      const file = new File([blob], `antifofista-${date}.png`, {
        type: "image/png",
      });
      const nav = navigator as any;
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: "Antifofista Squad",
          text: `Score de hoje: ${fmtBR(Math.round(score), 0)}% — ${getPatente(score).rank}`,
        });
      } else {
        // fallback download
        downloadBlob(blob, `antifofista-${date}.png`);
        toast.info("Compartilhamento nativo indisponível — imagem baixada.");
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast.error(friendlyError(e, "Não deu para compartilhar. Tente de novo ou tire um print da tela."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload() {
    setBusy(true);
    try {
      const blob = await capture();
      if (blob) downloadBlob(blob, `antifofista-${date}.png`);
    } catch (e: any) {
      toast.error(friendlyError(e, "Não deu para gerar a imagem. Tente de novo em alguns segundos."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <h2 className="tactical-heading text-sm tracking-widest">
        COMPARTILHAR PATENTE
      </h2>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={format === "story" ? "default" : "outline"}
          onClick={() => setFormat("story")}
          size="sm"
        >
          STORY 9:16
        </Button>
        <Button
          variant={format === "square" ? "default" : "outline"}
          onClick={() => setFormat("square")}
          size="sm"
        >
          FEED 1:1
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={handleShare} disabled={busy}>
          <Share2 className="w-4 h-4 mr-2" /> COMPARTILHAR
        </Button>
        <Button variant="outline" onClick={handleDownload} disabled={busy}>
          <Download className="w-4 h-4 mr-2" /> SALVAR
        </Button>
      </div>

      {/* Hidden card for html2canvas — positioned off-screen but rendered */}
      <div
        style={{
          position: "fixed",
          top: 0,
          left: -99999,
          pointerEvents: "none",
          opacity: 0,
        }}
        aria-hidden
      >
        <PatenteCard
          ref={cardRef}
          score={score}
          date={date}
          studentName={studentName}
          format={format}
        />
      </div>
    </Card>
  );
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- streak banner ----------
type StreakData = {
  current_streak: number;
  longest_streak: number;
  shields: number;
  shield_progress: number;
  total_completed_days: number;
  last_completed_date: string | null;
  new_milestone: number | null;
};

type PatenteData = {
  current: string;
  next: { rank: string; days: number } | null;
  daysToNext: number;
  progress: number;
};

function StreakBanner({
  streak,
  patente,
  onAck,
  studentName,
}: {
  streak: StreakData;
  patente: PatenteData;
  onAck: (m: number) => void;
  studentName: string;
}) {
  const [showMilestone, setShowMilestone] = useState<number | null>(null);
  useEffect(() => {
    if (streak.new_milestone) setShowMilestone(streak.new_milestone);
  }, [streak.new_milestone]);

  const accent = "hsl(var(--primary))";
  return (
    <>
      <Card className="p-4 space-y-3 border-primary/40">
        <div className="flex items-center gap-3 border-b border-border pb-3">
          <CalendarCheck className="w-8 h-8 text-primary" />
          <div>
            <div className="tactical-heading text-3xl leading-none text-primary">
              {streak.total_completed_days} DIAS
            </div>
            <div className="text-[10px] tracking-widest text-muted-foreground mt-1">
              TOTAL DE DIAS COM META CUMPRIDA
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Flame className="w-8 h-8" style={{ color: accent }} />
          <div className="flex-1">
            <div className="tactical-heading text-3xl leading-none" style={{ color: accent }}>
              {streak.current_streak} DIAS
            </div>
            <div className="text-[10px] tracking-widest text-muted-foreground mt-1">
              SEQUÊNCIA · RECORDE {streak.longest_streak}
            </div>
          </div>
          <div className="flex items-center gap-1" title="Escudos disponíveis">
            {Array.from({ length: 2 }).map((_, i) => (
              <Shield
                key={i}
                className="w-5 h-5"
                fill={i < streak.shields ? "currentColor" : "none"}
                style={{
                  color:
                    i < streak.shields
                      ? accent
                      : "hsl(var(--muted-foreground))",
                }}
              />
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[10px] tracking-widest text-muted-foreground mb-1">
            <span className="text-foreground tactical-heading">
              {patente.current}
            </span>
            {patente.next && (
              <span>
                {patente.daysToNext}D → {patente.next.rank}
              </span>
            )}
          </div>
          <div className="h-2 bg-muted rounded overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${Math.round(patente.progress * 100)}%`,
                background: accent,
              }}
            />
          </div>
        </div>

        {streak.shield_progress > 0 && (
          <div className="text-[10px] tracking-widest text-muted-foreground">
            ESCUDO EM {streak.shield_progress}/7 dias a 100%
          </div>
        )}
      </Card>

      {showMilestone && (
        <MilestoneModal
          days={showMilestone}
          rank={patente.current}
          studentName={studentName}
          onClose={() => {
            const m = showMilestone;
            setShowMilestone(null);
            onAck(m);
          }}
        />
      )}
    </>
  );
}

function MilestoneModal({
  days,
  rank,
  studentName,
  onClose,
}: {
  days: number;
  rank: string;
  studentName: string;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<"story" | "square">("story");
  const [busy, setBusy] = useState(false);

  async function capture(): Promise<Blob | null> {
    if (!cardRef.current) return null;
    const canvas = await html2canvas(cardRef.current, {
      backgroundColor: "#000",
      scale: 1,
      useCORS: true,
      logging: false,
    });
    return await new Promise((res) =>
      canvas.toBlob((b) => res(b), "image/png", 0.95),
    );
  }

  async function handleShare() {
    setBusy(true);
    try {
      const blob = await capture();
      if (!blob) throw new Error("Falha ao gerar imagem");
      const file = new File([blob], `antifofista-${days}dias.png`, {
        type: "image/png",
      });
      const nav = navigator as any;
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: "Antifofista Squad",
          text: `${days} dias de guerra — ${rank}`,
        });
      } else {
        downloadBlob(blob, `antifofista-${days}dias.png`);
        toast.info("Compartilhamento nativo indisponível — imagem baixada.");
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast.error(friendlyError(e, "Não deu para compartilhar. Tente de novo ou tire um print da tela."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload() {
    setBusy(true);
    try {
      const blob = await capture();
      if (blob) downloadBlob(blob, `antifofista-${days}dias.png`);
    } catch (e: any) {
      toast.error(friendlyError(e, "Não deu para gerar a imagem. Tente de novo em alguns segundos."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-6 space-y-4 border-primary relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="text-center space-y-2">
          <Flame className="w-12 h-12 text-primary mx-auto" />
          <div className="tactical-heading text-4xl text-primary">
            {days} DIAS
          </div>
          <div className="tactical-heading text-xl">{rank}</div>
          <p className="text-xs text-muted-foreground">
            Marco atingido. Documenta e mostra pra squad.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={format === "story" ? "default" : "outline"}
            size="sm"
            onClick={() => setFormat("story")}
          >
            STORY 9:16
          </Button>
          <Button
            variant={format === "square" ? "default" : "outline"}
            size="sm"
            onClick={() => setFormat("square")}
          >
            FEED 1:1
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={handleShare} disabled={busy}>
            <Share2 className="w-4 h-4 mr-2" /> COMPARTILHAR
          </Button>
          <Button variant="outline" onClick={handleDownload} disabled={busy}>
            <Download className="w-4 h-4 mr-2" /> SALVAR
          </Button>
        </div>
        <div
          style={{
            position: "fixed",
            top: 0,
            left: -99999,
            pointerEvents: "none",
            opacity: 0,
          }}
          aria-hidden
        >
          <StreakMilestoneCard
            ref={cardRef}
            streakDays={days}
            rank={rank}
            studentName={studentName}
            format={format}
          />
        </div>
      </Card>
    </div>
  );
}

function CheckinAviso({
  date,
  today,
}: {
  date: string | null;
  today: string;
}) {
  if (!date) return null;
  const dias = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000,
  );
  if (dias > 7) return null;
  const [y, m, dd] = date.slice(0, 10).split("-");
  const fmt = `${dd}/${m}/${y}`;
  const atrasado = dias < 0;
  const hoje = dias === 0;
  const texto = atrasado
    ? "Check-in atrasado — envie seu check-in"
    : hoje
      ? "Seu check-in é hoje — envie pro seu treinador"
      : `Seu check-in é dia ${fmt}`;
  return (
    <Card
      className={`p-3 flex items-center gap-2 ${
        atrasado
          ? "border-destructive/50 bg-destructive/10"
          : "border-primary/50 bg-primary/10"
      }`}
    >
      <CalendarCheck
        className={`w-4 h-4 shrink-0 ${atrasado ? "text-destructive" : "text-primary"}`}
      />
      <p className="tactical-heading text-xs tracking-widest">{texto}</p>
    </Card>
  );
}
