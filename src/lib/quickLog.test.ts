import { describe, expect, it } from 'vitest'
import { EXERCISE_LIBRARY } from './library'
import { quickDayEntry, quickDayNutrients, quickSetsSession } from './quickLog'
import { liftPlans, weekCoverage } from './training'

describe('quick day', () => {
  it('uses 150 g protein, the carb level, and fat for the rest', () => {
    expect(quickDayNutrients(3000, 'high')).toEqual({ kcal: 3000, protein: 150, netCarbs: 200, fiber: 20, carbs: 220, fat: 178 })
    expect(quickDayNutrients(2000, 'low')).toMatchObject({ protein: 150, netCarbs: 20, fat: 147 })
  })
  it('covers only the rest of the day when some food is already logged', () => {
    expect(quickDayNutrients(2500, 'moderate', { kcal: 600, protein: 50, netCarbs: 10, fiber: 5 })).toEqual({ kcal: 1900, protein: 100, netCarbs: 65, fiber: 10, carbs: 75, fat: 138 })
  })
  it('shrinks protein and carbs to fit a small total', () => {
    const n = quickDayNutrients(400, 'high')
    expect(n.kcal).toBe(400)
    expect(4 * (n.protein + n.netCarbs) + 9 * n.fat).toBeLessThanOrEqual(404)
  })
  it('makes an estimated log entry on the chosen day', () => {
    const e = quickDayEntry({ day: '2026-11-24', today: '2026-11-25', totalKcal: 2800, level: 'high', tz: 'America/Los_Angeles' })
    expect(e.food_name).toBe('Quick day: ~2,800 kcal, high carb')
    expect(e.meta).toMatchObject({ estimated: true, quickDay: true })
    expect(new Date(e.eaten_at).getDate()).toBe(24)
  })
})

describe('quick sets', () => {
  it('counts each set in full toward its group, and plans nothing from it', () => {
    const s = quickSetsSession({ day: '2026-11-25', today: '2026-11-25', sets: { Chest: 4, Back: 3, Legs: 0 }, tz: 'America/Los_Angeles', now: new Date('2026-11-25T18:00:00') })!
    expect(s.duration_min).toBe(21)
    expect(s.meta.lifts!.map((l) => l.name)).toEqual(['Quick sets: Chest', 'Quick sets: Back'])
    const w = weekCoverage([s, { ...s, id: 'again' }], EXERCISE_LIBRARY, '2026-11-25')
    // A second identical quick session still counts in full (no progression to compare).
    expect(w.find((g) => g.group === 'Chest')?.sets).toBe(8)
    expect(w.find((g) => g.group === 'Back')?.sets).toBe(6)
    expect(liftPlans([s], EXERCISE_LIBRARY, '2026-11-25')).toEqual([])
  })
  it('returns nothing without sets', () => {
    expect(quickSetsSession({ day: '2026-11-25', today: '2026-11-25', sets: {}, tz: 'UTC' })).toBeNull()
  })
})
