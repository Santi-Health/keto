import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Exercise } from '../lib/exercise'
import type { NutritionDay } from '../lib/nutritionWeek'
import { WeekDays, WeekWorkouts } from './NutritionWeekCard'

const days = ['2026-12-07', '2026-12-08', '2026-12-09']
const lifting = {
  id: 'a',
  started_at: '2026-12-08T16:00:00Z',
  kind: 'strength',
  duration_min: 60,
  intensity: 'moderate',
  calories: 300,
  source: 'manual',
  external_id: null,
  note: null,
  meta: {
    lifts: [
      { name: 'Leg press (Matrix)', weight: 295, unit: 'lb', weightLb: null, reps: 8, sets: 4 },
      { name: 'Assisted dip / triceps', weight: 20, unit: 'lb', weightLb: null, reps: 10, sets: 4, assisted: true },
    ],
  },
  updated_at: '',
  deleted_at: null,
} as unknown as Exercise
const walk = { ...lifting, id: 'b', kind: 'walking', duration_min: 30, calories: 120, meta: {} } as unknown as Exercise

describe('a week in detail', () => {
  it('lists each day with workouts, every lift with its numbers', () => {
    const html = renderToStaticMarkup(<WeekWorkouts days={days} exercisesOn={(d) => (d === '2026-12-08' ? [lifting, walk] : [])} />)
    expect(html).toContain('Tue, Dec 8')
    expect(html).not.toContain('Mon, Dec 7')
    expect(html).toContain('Leg press (Matrix)')
    expect(html).toContain('295 lb × 8 reps × 4 sets')
    expect(html).toContain('assist 20 lb × 10 reps × 4 sets')
    expect(html).toMatch(/Walk[^<]*· 30 min · 120 kcal/)
  })
  it('says so when there were no workouts', () => {
    expect(renderToStaticMarkup(<WeekWorkouts days={days} exercisesOn={() => []} />)).toContain('No workouts logged this week')
  })
  it('shows calories, protein and deficit for each day', () => {
    const nd = (d: string): NutritionDay => (d === '2026-12-09' ? { day: d, logged: false, refeed: false, deficit: 0, protein: 0 } : { day: d, logged: true, refeed: false, deficit: 640, protein: 142, kcal: 1834 })
    const html = renderToStaticMarkup(<WeekDays days={days} nutritionDay={nd} proteinG={130} />)
    expect(html).toContain('1,834')
    expect(html).toContain('142 g')
    expect(html).toContain('640')
    expect(html).toContain('nothing logged')
  })
})
