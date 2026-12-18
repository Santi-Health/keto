import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { Lift } from '../lib/exercise'
import { FoldedLift } from './ExerciseSheet'

const row: Lift = { name: 'Seated cable row', weight: 95, unit: 'lb', weightLb: null, reps: 6, sets: 4, done: true }
const text = (left: number | null, l = row, group = 'Back') => renderToStaticMarkup(<FoldedLift l={l} group={group} left={left} onOpen={() => {}} />).replace(/<[^>]+>/g, '|')

it('folds a finished lift into its name and muscle, then its numbers and the sets left this week', () => {
  expect(text(3.5)).toMatch(/✓ Seated cable row\| · Back\|+95 lb × 6 reps × 4 sets · 3.5 sets left this week/)
  expect(text(0)).toContain('week done ✓')
  expect(text(null)).not.toContain('week')
  expect(text(2, { name: "Devil's chair", weightLb: null, measure: 's', duration: 50, reps: null, sets: 4 }, 'Legs')).toContain('50 s × 4 sets · 2 sets left')
})
