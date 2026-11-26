import type { Exercise, Lift } from './exercise'
import type { LogEntry } from './foods'
import type { Nutrients } from './nutrients'
import { WEEKLY_SETS } from './training'

/**
 * Quick logs for days without time for details (vacation): a whole day's food as approximate calories and a carb
 * level, and a workout as sets per muscle group. Enough to keep the deficit, protein, ketosis and weekly sets honest.
 */

export type CarbLevel = 'low' | 'moderate' | 'high'

export const CARB_LEVELS: { value: CarbLevel; label: string; hint: string; netCarbs: number; fiber: number }[] = [
  { value: 'low', label: 'Low carb', hint: 'keto, about 20 g net', netCarbs: 20, fiber: 10 },
  { value: 'moderate', label: 'Moderate', hint: 'some bread, rice or fruit, about 75 g', netCarbs: 75, fiber: 15 },
  { value: 'high', label: 'High carb', hint: 'pasta, pizza, dessert, about 200 g', netCarbs: 200, fiber: 20 },
]

/** Protein on a quick day: 150 g is a given. */
export const QUICK_DAY_PROTEIN_G = 150

/**
 * The day's nutrients from total calories and a carb level: protein 150 g, carbs from the level, fat the rest.
 * What's already logged that day is taken off, so the entry covers the rest of the day and nothing counts twice.
 */
export function quickDayNutrients(totalKcal: number, level: CarbLevel, logged: Pick<Nutrients, 'kcal' | 'protein' | 'netCarbs' | 'fiber'> = {}): Required<Pick<Nutrients, 'kcal' | 'protein' | 'fat' | 'carbs' | 'fiber' | 'netCarbs'>> {
  const l = CARB_LEVELS.find((x) => x.value === level)!
  const kcal = Math.max(0, Math.round(totalKcal - (logged.kcal ?? 0)))
  let netCarbs = Math.max(0, l.netCarbs - (logged.netCarbs ?? 0))
  let protein = Math.max(0, QUICK_DAY_PROTEIN_G - (logged.protein ?? 0))
  // A small total can't hold the usual protein and carbs: shrink both to fit.
  const fixed = 4 * (protein + netCarbs)
  if (fixed > kcal) {
    const k = fixed ? kcal / fixed : 0
    protein = Math.round(protein * k)
    netCarbs = Math.round(netCarbs * k)
  }
  const fiber = Math.max(0, l.fiber - (logged.fiber ?? 0))
  const fat = Math.max(0, Math.round((kcal - 4 * protein - 4 * netCarbs) / 9))
  return { kcal, protein, fat, carbs: netCarbs + fiber, fiber, netCarbs }
}

/** When a day's entry is placed: now for today, otherwise 7 PM that day (local), so it counts on that day. */
export function quickTime(day: string, today: string, now = new Date()): Date {
  return day === today ? now : new Date(`${day}T19:00:00`)
}

export function quickDayEntry(opts: { day: string; today: string; totalKcal: number; level: CarbLevel; logged?: Parameters<typeof quickDayNutrients>[2]; tz: string; now?: Date }): LogEntry {
  const n = quickDayNutrients(opts.totalKcal, opts.level, opts.logged)
  const level = CARB_LEVELS.find((x) => x.value === opts.level)!
  const when = quickTime(opts.day, opts.today, opts.now)
  return {
    id: crypto.randomUUID(),
    eaten_at: when.toISOString(),
    meal: 'dinner',
    food_id: null,
    food_name: `Quick day: ~${Math.round(opts.totalKcal).toLocaleString('en-US')} kcal, ${level.label.toLowerCase()}`,
    amount: 1,
    unit: 'day',
    grams: 0,
    nutrients: n,
    meta: { estimated: true, approximate: true, quickDay: true, tz: opts.tz },
    updated_at: (opts.now ?? new Date()).toISOString(),
    deleted_at: null,
  }
}

/** The muscle groups Quick sets offers, in the weekly card's order. */
export const QUICK_GROUPS = Object.keys(WEEKLY_SETS)

/** About 3 minutes a set with rest, for the session length when you don't give one. */
export const MIN_PER_SET = 3

/** A strength session from sets per muscle group; each set counts in full toward its group's weekly sets. */
export function quickSetsSession(opts: { day: string; today: string; sets: Record<string, number>; minutes?: number; tz: string; now?: Date }): Exercise | null {
  const lifts: Lift[] = QUICK_GROUPS.filter((g) => (opts.sets[g] ?? 0) > 0).map((g) => ({
    name: `Quick sets: ${g}`,
    group: g,
    sets: Math.round(opts.sets[g]),
    reps: null,
    weightLb: null,
    quick: true,
  }))
  if (!lifts.length) return null
  const total = lifts.reduce((s, l) => s + (l.sets ?? 0), 0)
  const minutes = opts.minutes && opts.minutes > 0 ? Math.round(opts.minutes) : total * MIN_PER_SET
  const end = quickTime(opts.day, opts.today, opts.now)
  return {
    id: crypto.randomUUID(),
    started_at: new Date(end.getTime() - minutes * 60_000).toISOString(),
    kind: 'strength',
    duration_min: minutes,
    intensity: 'moderate',
    calories: null,
    source: 'manual',
    external_id: null,
    note: null,
    // Fitbit's recording of the session fills in the calories (and real start) once it syncs, as for any logged lift.
    meta: { tz: opts.tz, lifts, awaitingFitbit: true, caloriesEstimated: false, appMinutes: minutes },
    updated_at: (opts.now ?? new Date()).toISOString(),
    deleted_at: null,
  } as Exercise
}
