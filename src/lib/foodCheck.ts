import type { Food, LogEntry } from './foods'
import { scaleNutrients, type Nutrients } from './nutrients'
import { toGrams } from './units'

/**
 * Plain checks that a saved food's numbers hang together, the kind that caught the 210 g of fat in the salmon
 * pouch and the seaweed salad with more fiber than carbs. Each says what looks off in a sentence.
 */

export type FoodFlagCode = 'kcal' | 'fiber' | 'sugar-alcohols' | 'too-much' | 'empty' | 'duplicate'

export interface FoodFlag {
  code: FoodFlagCode
  text: string
}

const r0 = (n: number) => Math.round(n)

/**
 * The calories the macros can add up to, per 100 g, as a range: fiber counts 0 (insoluble, as in keto breads) to
 * 2 kcal a gram (soluble, as in syrups), sugar alcohols and allulose next to none.
 */
export function expectedKcal(n: Nutrients): { low: number; high: number } {
  const fiber = n.fiber ?? 0
  const sa = n.sugarAlcohols ?? 0
  const digestible = Math.max(0, (n.carbs ?? 0) - fiber - sa)
  const base = (n.protein ?? 0) * 4 + (n.fat ?? 0) * 9 + digestible * 4 + sa * 0.3 + (n.alcohol ?? 0) * 7
  return { low: base, high: base + fiber * 2 }
}

/** What looks off in one food (duplicates need the whole list: see checkFoods). */
export function foodFlags(food: Pick<Food, 'per_100g'>): FoodFlag[] {
  const n = food.per_100g
  const out: FoodFlag[] = []
  const carbs = n.carbs ?? 0
  const fiber = n.fiber ?? 0
  const sa = n.sugarAlcohols ?? 0
  const macros = (n.protein ?? 0) + (n.fat ?? 0) + carbs
  if (n.kcal == null && !macros) {
    out.push({ code: 'empty', text: 'No calories or macros saved.' })
    return out
  }
  if (macros > 101) out.push({ code: 'too-much', text: `${r0(macros)} g of protein, fat and carbs in 100 g: more than the food weighs. A number probably lost its decimal point.` })
  if (fiber > carbs + 0.5) out.push({ code: 'fiber', text: `Fiber (${fiber} g) is more than total carbs (${carbs} g), so net carbs show 0.` })
  else if (fiber + sa > carbs + 0.5) out.push({ code: 'sugar-alcohols', text: `Fiber plus sugar alcohols (${r0(fiber + sa)} g) are more than total carbs (${carbs} g).` })
  const kcal = n.kcal ?? 0
  const { low, high } = expectedKcal(n)
  // Labels round every number, so only a big gap counts.
  const tol = Math.max(40, 0.25 * Math.max(kcal, high))
  if (kcal < low - tol || kcal > high + tol) {
    const about = Math.round(low) === Math.round(high) ? `about ${r0(low)}` : `${r0(low)}–${r0(high)}`
    out.push({ code: 'kcal', text: `${r0(kcal)} kcal per 100 g, but the macros add up to ${about}. One of them is likely off.` })
  }
  return out
}

const nameKey = (f: Pick<Food, 'name' | 'brand'>) => `${f.brand ?? ''} ${f.name}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export interface CheckedFood {
  food: Food
  flags: FoodFlag[]
  /** Flags you haven't marked "Looks right". */
  open: FoodFlag[]
  uses: number
  lastDay: string | null
  /** The portion you log (or the label serving, or 100 g) and its numbers. */
  serving: { amount: number; unit: string; grams: number; n: Nutrients }
}

/** The portion a food is usually logged at: the one you set, the last one you used, its first unit, or 100 g. */
export function servingOf(f: Food): CheckedFood['serving'] {
  const pick =
    (f.meta.portion?.amount ? f.meta.portion : null) ??
    (f.meta.lastAmount && f.meta.lastUnit ? { amount: f.meta.lastAmount, unit: f.meta.lastUnit } : null) ??
    (f.unit_conversions[0] ? { amount: 1, unit: f.unit_conversions[0].unit } : { amount: 100, unit: 'g' })
  const grams = toGrams({ unitConversions: f.unit_conversions }, pick.amount, pick.unit).grams || 100
  return { ...pick, grams, n: scaleNutrients(f.per_100g, grams) }
}

/** Every live food with its flags, how often you've logged it, and its usual portion. */
export function checkFoods(foods: Food[], logs: Pick<LogEntry, 'food_id' | 'eaten_at' | 'deleted_at'>[]): CheckedFood[] {
  const live = foods.filter((f) => !f.deleted_at)
  const uses = new Map<string, { n: number; last: string }>()
  for (const l of logs) {
    if (l.deleted_at || !l.food_id) continue
    const u = uses.get(l.food_id) ?? { n: 0, last: '' }
    uses.set(l.food_id, { n: u.n + 1, last: l.eaten_at > u.last ? l.eaten_at : u.last })
  }
  const byName = new Map<string, number>()
  for (const f of live) byName.set(nameKey(f), (byName.get(nameKey(f)) ?? 0) + 1)
  return live.map((food) => {
    const flags = foodFlags(food)
    if ((byName.get(nameKey(food)) ?? 0) > 1) flags.push({ code: 'duplicate', text: 'Another saved food has the same name. Keep the right one and delete the other.' })
    const ok = new Set(food.meta.checkOk ?? [])
    const u = uses.get(food.id)
    return { food, flags, open: flags.filter((x) => !ok.has(x.code)), uses: u?.n ?? 0, lastDay: u?.last ? u.last.slice(0, 10) : null, serving: servingOf(food) }
  })
}
