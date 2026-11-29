import { describe, expect, it } from 'vitest'
import { checkFoods, foodFlags, servingOf } from './foodCheck'
import type { Food } from './foods'

const food = (name: string, per_100g: Food['per_100g'], meta: Food['meta'] = {}, extra: Partial<Food> = {}) =>
  ({ id: name, name, brand: null, per_100g, unit_conversions: [], meta, deleted_at: null, ...extra }) as unknown as Food

describe('food checks', () => {
  it('flags a lost decimal point, fiber above carbs, and calories the macros cannot reach', () => {
    expect(foodFlags(food('Pink salmon', { kcal: 100, protein: 15, fat: 210, carbs: 0 })).map((f) => f.code)).toEqual(['too-much', 'kcal'])
    expect(foodFlags(food('Seaweed salad', { kcal: 125, fat: 5.4, carbs: 28.6, fiber: 50 })).map((f) => f.code)).toContain('fiber')
    expect(foodFlags(food('Soy sauce', { kcal: 100, protein: 2, carbs: 1 })).map((f) => f.code)).toEqual(['kcal'])
    expect(foodFlags(food('Empty', {})).map((f) => f.code)).toEqual(['empty'])
  })
  it('leaves keto breads (insoluble fiber) and syrups (soluble fiber) alone', () => {
    // Keto bread: lots of fiber with almost no calories.
    expect(foodFlags(food('Keto bread', { kcal: 143, protein: 17, fat: 5.7, carbs: 51, fiber: 43 }))).toEqual([])
    // Sugar-free caramel: soluble fiber that does carry calories.
    expect(foodFlags(food('Caramel', { kcal: 267, protein: 0, fat: 13.3, carbs: 66.7, fiber: 60 }))).toEqual([])
    // Allulose custard: carbs mostly allulose.
    expect(foodFlags(food('Flan', { kcal: 157, protein: 5.5, fat: 12.7, carbs: 19.3, sugarAlcohols: 17.7 }))).toEqual([])
  })
  it('lists usage, duplicates and the portion you log; hides what you marked as right', () => {
    const a = food('Keto bread', { kcal: 143, protein: 17, fat: 5.7, carbs: 51, fiber: 43 }, { portion: { amount: 1, unit: 'slice' } }, { unit_conversions: [{ unit: 'slice', grams: 28 }] })
    const b = food('Keto Bread', { kcal: 100, protein: 2, carbs: 1 }, { checkOk: ['kcal'] }, { id: 'b' })
    const logs = [
      { food_id: 'Keto bread', eaten_at: '2026-11-10T15:00:00Z', deleted_at: null },
      { food_id: 'Keto bread', eaten_at: '2026-11-20T15:00:00Z', deleted_at: null },
    ]
    const [ca, cb] = checkFoods([a, b], logs)
    expect(ca).toMatchObject({ uses: 2, lastDay: '2026-11-20' })
    expect(ca.flags.map((f) => f.code)).toEqual(['duplicate'])
    expect(cb.flags.map((f) => f.code)).toEqual(['kcal', 'duplicate'])
    expect(cb.open.map((f) => f.code)).toEqual(['duplicate'])
    expect(servingOf(a)).toMatchObject({ amount: 1, unit: 'slice', grams: 28 })
    expect(Math.round(servingOf(a).n.kcal!)).toBe(40)
  })
})
