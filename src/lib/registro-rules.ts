export const STREAK_THRESHOLD = 80;
export const RETROACTIVE_DAYS = 7;
export const MAX_NEUTRAL_RANGE_DAYS = 30;
export const DEFAULT_WATER_ML_PER_KG = 50;

/** Water goal anchored to the anamnese weight; falls back to the latest logged weight. */
export function waterGoalMl(initialWeightKg: unknown, latestWeightKg: unknown, mlPerKg: unknown): number {
  const initial = Number(initialWeightKg) || 0;
  const weight = initial > 0 ? initial : Number(latestWeightKg) || 0;
  const coef = Number(mlPerKg) || DEFAULT_WATER_ML_PER_KG;
  return weight > 0 ? Math.round(weight * coef) : 0;
}

/** Returns an error message, or null when the neutral-day range is allowed. */
export function neutralRangeError(start: string, end: string, today: string, isStaff: boolean): string | null {
  if (!validRegistroDate(start) || !validRegistroDate(end)) return "Data inválida.";
  if (end < start) return "A data final deve ser igual ou posterior à inicial.";
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
  if (days > MAX_NEUTRAL_RANGE_DAYS) return `Marque no máximo ${MAX_NEUTRAL_RANGE_DAYS} dias por vez.`;
  if (!isStaff && start < addRegistroDays(today, -RETROACTIVE_DAYS)) {
    return `Você pode marcar viagem a partir de ${RETROACTIVE_DAYS} dias atrás.`;
  }
  return null;
}

export function addRegistroDays(iso: string, delta: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function validRegistroDate(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

export function canEditRegistroDate(date: string, today: string): boolean {
  return validRegistroDate(date) && date <= today && date >= addRegistroDays(today, -RETROACTIVE_DAYS);
}

export function prescribedMealNames(diet: unknown): string[] {
  const meals = (diet as { refeicoes?: { nome?: string }[] } | null)?.refeicoes;
  if (!Array.isArray(meals)) return [];
  return [...new Set(meals.map(m => String(m?.nome ?? '').trim()).filter(Boolean))];
}

export function mealPercentage(ratings: number[], totalMeals: number): number {
  return totalMeals > 0 ? Math.min(1, ratings.reduce((a, b) => a + Math.max(0, Math.min(5, b)), 0) / (totalMeals * 5)) : 0;
}

export function calcScore(input: {
  waterMl: number; waterGoalMl: number; trained: boolean;
  mealRatings: number[]; totalMeals: number; restDay?: boolean;
}): number {
  const water = input.waterGoalMl > 0 ? Math.min(input.waterMl / input.waterGoalMl, 1) : 0;
  const wWater = input.waterGoalMl > 0 ? (input.restDay ? 40 : 30) : 0;
  const wTraining = input.restDay ? 0 : 25;
  const wMeals = input.restDay ? 60 : 45;
  const raw = water * wWater + Number(input.trained) * wTraining + mealPercentage(input.mealRatings, input.totalMeals) * wMeals;
  return Math.round(Math.max(0, Math.min(100, raw / (wWater + wTraining + wMeals) * 100)) * 10) / 10;
}

export function calculateStreak(logs: { log_date: string; daily_score: number; rest_day?: boolean }[], neutralDates: string[], today: string) {
  const byDate = new Map(logs.map(l => [l.log_date, l]));
  const neutral = new Set(neutralDates);
  const first = [...byDate.keys()].filter(d => d <= today).sort()[0] ?? today;
  let current = 0, longest = 0, shields = 0, progress = 0, total = 0;
  let last: string | null = null;
  let consumedToday = false;
  for (let date = first; date <= today; date = addRegistroDays(date, 1)) {
    const log = byDate.get(date);
    const score = Number(log?.daily_score) || 0;
    // Travel/neutral days never break the streak, but a day where the student
    // still reached the goal must count as a completed day.
    if (neutral.has(date) && score < STREAK_THRESHOLD) continue;
    if (score >= STREAK_THRESHOLD) {
      current++; total++; last = date;
      if (score >= 100) {
        progress++;
        if (progress >= 7) { shields = Math.min(2, shields + 1); progress = 0; }
      } else progress = 0;
    } else if (log?.rest_day || date === today) {
      // Today is not a failed day before it has ended.
      continue;
    } else if (current > 0 && shields > 0) {
      shields--; progress = 0; consumedToday = date === today;
    } else { current = 0; progress = 0; }
    longest = Math.max(longest, current);
  }
  return { current_streak: current, longest_streak: longest, shields, shield_progress: progress,
    total_completed_days: total, last_completed_date: last, shield_consumed_today: consumedToday };
}