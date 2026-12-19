import { describe, expect, it } from 'vitest'
import type { Exercise, Lift } from './exercise'
import { EXERCISE_LIBRARY, setCredit } from './library'
import { bigChanges, daysLeftInWeek, exercisesFor, groupsDue, hardCardioThisWeek, liftPlans, nextWeight, pastWeeks, progressionScore, progressSinceStart, setsLeft, suggestFromHistory, weekCoverage, weekStart, weekWithLift } from './training'

/** The list without per-exercise holds and rep ranges, so the general rules are tested on familiar names. */
const PLAIN = EXERCISE_LIBRARY.map(({ hold: _h, minReps: _m, ...e }) => e)

const session = (day: string, lifts: Partial<Lift>[]): Exercise => ({
  id: `${day}-${lifts[0]?.name}`,
  started_at: `${day}T18:00:00`,
  kind: 'strength',
  duration_min: 45,
  intensity: 'moderate',
  calories: 200,
  source: 'manual',
  external_id: null,
  note: null,
  meta: { lifts: lifts.map((l) => ({ name: '', weightLb: null, unit: 'lb', reps: null, sets: null, ...l })) },
  updated_at: '',
  deleted_at: null,
})

describe('weekly coverage', () => {
  const ex = [
    session('2026-11-10', [{ name: 'Plate-loaded chest press', weight: 95, reps: 7, sets: 4 }, { name: 'Goblet squat (kettlebell)', weight: 18, reps: 12, sets: 4 }]),
    session('2026-11-12', [{ name: 'Assisted pull-up', weight: 30, reps: 6, sets: 4, assisted: true }]),
  ]
  it('counts sets per group over 7 days', () => {
    const w = weekCoverage(ex, PLAIN, '2026-11-12')
    expect(w.find((g) => g.group === 'Chest')).toMatchObject({ sets: 4, target: 12, daysSince: 2 })
    expect(w.find((g) => g.group === 'Abs / core')).toMatchObject({ sets: 0, daysSince: null })
  })
  it('puts untrained abs first and skips what was trained yesterday or today', () => {
    const due = groupsDue(weekCoverage(ex, PLAIN, '2026-11-12')).map((g) => g.group)
    expect(due[0]).toBe('Abs / core')
    expect(due).not.toContain('Back')
  })
  it('counts half of each step-up set for glutes too, and squats only for legs', () => {
    const w = weekCoverage(
      [session('2026-11-18', [{ name: 'Box step-up', weight: 14, unit: 'kg', reps: 15, sets: 4 }, { name: 'Goblet squat (kettlebell)', weight: 18, reps: 12, sets: 4 }])],
      PLAIN,
      '2026-11-18',
    )
    // Step-up: 4 sets × 0.9 tier = 3.6 for legs, half of it (1.8) for glutes. Goblet squat: 4 × 0.75 = 3, legs only.
    expect(w.find((g) => g.group === 'Legs')).toMatchObject({ sets: 6.6, daysSince: 0 })
    expect(w.find((g) => g.group === 'Hamstrings / glutes')).toMatchObject({ sets: 1.8, daysSince: 0 })
  })
})

describe('progression', () => {
  const plan = (l: Partial<Lift>) => liftPlans([session('2026-11-12', [l])], PLAIN, '2026-11-12')[0]
  /** The same lift 3 sessions running, so the hold is up and the next step is due. */
  const due = (l: Partial<Lift>) => liftPlans([session('2026-11-05', [l]), session('2026-11-08', [l]), session('2026-11-12', [l])], PLAIN, '2026-11-12')[0]
  it('holds new numbers for 3 sessions before stepping up', () => {
    const l = { name: 'Plate-loaded chest press', weight: 95, reps: 8, sets: 4 }
    expect(plan(l).next).toEqual({ weight: 95, reps: 8, change: 'hold' })
    expect(plan(l).text).toMatch(/session 2 of 3.*after 2 more/)
    const two = liftPlans([session('2026-11-08', [l]), session('2026-11-12', [l])], PLAIN, '2026-11-12')[0]
    expect(two.text).toMatch(/session 3 of 3.*after this one/)
  })
  it('then adds 2 reps at the same weight, up to 12', () => {
    expect(due({ name: 'Plate-loaded chest press', weight: 95, reps: 8, sets: 4 }).next).toEqual({ weight: 95, reps: 10, change: 'reps' })
    expect(due({ name: 'Plate-loaded chest press', weight: 95, reps: 11, sets: 4 }).next).toEqual({ weight: 95, reps: 12, change: 'reps' })
  })
  it('at 12 reps adds weight and drops to the bottom of the range', () => {
    const p = due({ name: 'Plate-loaded chest press', weight: 95, reps: 12, sets: 4 })
    expect(p.next).toEqual({ weight: 100, reps: 6, change: 'weight' })
    expect(p.text).toMatch(/100 lb.*6 reps/)
    // Smaller lifts drop to 6 too.
    expect(due({ name: 'Dumbbell curl', weight: 20, reps: 12, sets: 4 }).next).toEqual({ weight: 25, reps: 6, change: 'weight' })
  })
  it('takes assist away on assisted machines', () => {
    expect(due({ name: 'Assisted pull-up', weight: 30, reps: 12, sets: 4, assisted: true }).next.weight).toBe(25)
  })
  it('uses reps per side when alternating and steps one kettlebell size', () => {
    const p = due({ name: 'Double kettlebell split squat', weight: 16, unit: 'kg', reps: 24, sets: 2, bells: 2, side: 'both' })
    expect(p.next).toEqual({ weight: 20, reps: 12, change: 'weight' })
    expect(nextWeight({ name: 'Dumbbell curl', weight: 10, unit: 'kg' })).toBe(12.5)
  })
  it('builds to the bottom of the range right after a weight jump', () => {
    expect(plan({ name: 'Plate-loaded chest press', weight: 100, reps: 5, sets: 4 }).next).toEqual({ weight: 100, reps: 6, change: 'reps' })
  })
  it('flags a lift still at the same numbers after the hold (4 sessions)', () => {
    const l = { name: 'Barbell bench press', weight: 135, reps: 8, sets: 3 }
    const at = (n: number) => liftPlans(Array.from({ length: n }, (_, i) => session(`2026-11-0${i + 1}`, [l])), PLAIN, '2026-11-12')[0].stalled
    expect(at(3)).toBe(false)
    expect(at(4)).toBe(true)
  })
})

describe('exercise picks', () => {
  const ex = [
    session('2026-11-01', [{ name: 'Decline sit-up / ab crunch', sets: 4, reps: 12, gym: 'MP2' }]),
    session('2026-11-10', [{ name: 'Decline sit-up / ab crunch', sets: 4, reps: 12, gym: 'MP2' }, { name: 'Elbow-to-knee crunch', sets: 2, reps: 18, gym: 'MP2' }]),
  ]
  it('puts the most effective first, then what you have done', () => {
    const p = exercisesFor('Abs / core', { exercises: ex, library: PLAIN, today: '2026-11-12', n: 4 })
    expect(p[0]).toMatchObject({ name: 'Decline sit-up / ab crunch', credit: 1, times: 2 })
    expect(p.map((x) => x.credit)).toEqual([...p.map((x) => x.credit)].sort((a, b) => b - a))
    expect(p.find((x) => x.name === 'Elbow-to-knee crunch')).toBeUndefined()
  })
  it('skips what you said you do not like', () => {
    const p = exercisesFor('Abs / core', { exercises: ex, library: PLAIN, today: '2026-11-12', disliked: ['decline sit-up / ab crunch'], n: 3 })
    expect(p.map((x) => x.name)).not.toContain('Decline sit-up / ab crunch')
    expect(p[0].credit).toBe(1)
  })
  it('offers list exercises for a group you have never trained', () => {
    const p = exercisesFor('Shoulders', { exercises: ex, library: PLAIN, today: '2026-11-12' })
    expect(p[0]).toMatchObject({ name: 'Seated dumbbell shoulder press', times: 0, atYourGym: true })
  })
})

describe('timed lifts and cardio', () => {
  const plan = (l: Partial<Lift>) => liftPlans([session('2026-11-12', [l])], PLAIN, '2026-11-12')[0]
  it('holds a hold for 3 sessions, then builds by 5 s up to a minute, then asks for harder', () => {
    const h = (duration: number) => ({ name: 'Hollow hold', measure: 's' as const, duration, sets: 3 })
    expect(plan(h(30)).next).toMatchObject({ reps: 30, change: 'hold' })
    const due = (duration: number) => liftPlans([session('2026-11-05', [h(duration)]), session('2026-11-08', [h(duration)]), session('2026-11-12', [h(duration)])], PLAIN, '2026-11-12')[0]
    expect(due(30).next.reps).toBe(35)
    expect(due(60).text).toMatch(/harder/)
  })
  it('counts hold sets toward abs', () => {
    const w = weekCoverage([session('2026-11-12', [{ name: 'Hollow hold', measure: 's', duration: 30, sets: 3 }])], PLAIN, '2026-11-12')
    // A hollow hold is light core: each set counts 0.6.
    expect(w.find((g) => g.group === 'Abs / core')?.sets).toBe(1.8)
  })
  it('steps cardio up a level, and counts 10+ min toward VO2 max', () => {
    expect(plan({ name: 'StairMaster', measure: 'min', duration: 12, weight: 8, sets: 1 }).text).toMatch(/level 9/)
    const ex = [session('2026-11-12', [{ name: 'StairMaster', measure: 'min', duration: 12, sets: 1 }])]
    expect(hardCardioThisWeek(ex, '2026-11-12')).toBe(1)
    expect(hardCardioThisWeek([session('2026-11-12', [{ name: 'Row machine', measure: 'min', duration: 5, sets: 1 }])], '2026-11-12')).toBe(0)
  })
  it('two bells moved together keep every rep per arm', () => {
    const l = { name: 'Double kettlebell split squat', weight: 16, unit: 'kg' as const, reps: 12, sets: 2, bells: 2 as const }
    const p = liftPlans([session('2026-11-05', [l]), session('2026-11-08', [l]), session('2026-11-12', [l])], PLAIN, '2026-11-12')[0]
    expect(p.next).toEqual({ weight: 20, reps: 6, change: 'weight' })
  })
})

describe('Monday to Sunday week', () => {
  const ex = [session('2026-11-14', [{ name: 'Plate-loaded chest press', weight: 95, reps: 8, sets: 4 }])]
  it('starts on Monday and counts through Sunday', () => {
    expect(weekStart('2026-11-12')).toBe('2026-11-09')
    expect(weekStart('2026-11-15')).toBe('2026-11-09')
    expect(weekStart('2026-11-16')).toBe('2026-11-16')
    expect(daysLeftInWeek('2026-11-14')).toBe(1)
    expect(daysLeftInWeek('2026-11-15')).toBe(0)
  })
  it('bars roll over the last 7 days; a fixed week counts from its Monday', () => {
    expect(weekCoverage(ex, PLAIN, '2026-11-16').find((g) => g.group === 'Chest')?.sets).toBe(4)
    expect(weekCoverage(ex, PLAIN, '2026-11-16', '2026-11-16').find((g) => g.group === 'Chest')?.sets).toBe(0)
    expect(weekCoverage(ex, PLAIN, '2026-11-21').find((g) => g.group === 'Chest')?.sets).toBe(0)
  })
})

describe('past weeks', () => {
  const full = Object.entries({ 'Plate-loaded chest press': 12, 'Decline sit-up / ab crunch': 12, 'Assisted pull-up': 10, 'Barbell back squat': 10, 'Seated leg curl': 6, 'Overhead press (barbell)': 6, 'Dumbbell curl': 6 })
  it('judges each full week, newest first, and counts sets capped at their target', () => {
    const ex = [
      session('2026-11-04', full.map(([name, sets]) => ({ name, reps: 8, sets }))),
      // The week before had fewer reps, so the test week counts as progress (full credit).
      session('2026-10-28', [{ name: 'Plate-loaded chest press', reps: 6, sets: 20 }]),
    ]
    const [last, before] = pastWeeks(ex, PLAIN, '2026-11-12', 2)
    expect(last).toMatchObject({ start: '2026-11-02', end: '2026-11-08', verdict: 'good', groupsMet: 7 })
    expect(before).toMatchObject({ start: '2026-10-26', verdict: 'behind', groupsMet: 1, sets: 12 })
  })
  it('starts at the week of your first logged lift', () => {
    const ex = [session('2026-11-04', [{ name: 'Plate-loaded chest press', reps: 8, sets: 4 }])]
    expect(pastWeeks(ex, PLAIN, '2026-11-26', 6).map((w) => w.start)).toEqual(['2026-11-16', '2026-11-09', '2026-11-02'])
    expect(pastWeeks([], PLAIN, '2026-11-26')).toEqual([])
  })
  it('calls 5 of 7 groups close', () => {
    const ex = [session('2026-11-04', full.slice(0, 5).map(([name, sets]) => ({ name, reps: 8, sets })))]
    expect(pastWeeks(ex, PLAIN, '2026-11-12', 1)[0].verdict).toBe('close')
  })
})

describe('prefill from last time', () => {
  const ex = [
    session('2026-11-05', [{ name: 'Plate-loaded chest press', weight: 90, reps: 10, sets: 4 }]),
    session('2026-11-12', [{ name: 'Plate-loaded chest press', weight: 95, reps: 10, sets: 4 }]),
  ]
  it('suggests repeating new numbers, with no change from last time', () => {
    const s = suggestFromHistory('plate-loaded chest press', ex, PLAIN)!
    expect(s.last).toMatchObject({ day: '2026-11-12', weight: 95, reps: 10, sets: 4 })
    expect(s.fill).toMatchObject({ weight: 95, reps: 10, sets: 4, unit: 'lb' })
    expect(s.delta).toEqual({ weight: 0, amount: 0 })
  })
  it('ignores the session being edited and returns null for something new', () => {
    expect(suggestFromHistory('Plate-loaded chest press', ex, PLAIN, ex[1].id)!.last.weight).toBe(90)
    expect(suggestFromHistory('Hollow hold', ex, PLAIN)).toBeNull()
  })
  it('adds 2 reps at the same weight once the hold is up', () => {
    const l = { name: 'Assisted pull-up', weight: 30, reps: 6, sets: 4, assisted: true }
    const s = suggestFromHistory('Assisted pull-up', [session('2026-11-05', [l]), session('2026-11-08', [l]), session('2026-11-12', [l])], PLAIN)!
    expect(s.fill).toMatchObject({ weight: 30, reps: 8, assisted: true })
    expect(s.delta).toEqual({ weight: 0, amount: 2 })
  })
})

describe('exercise score: tier × progression', () => {
  const L = (l: Partial<Lift>): Lift => ({ name: 'Dumbbell curl', weightLb: null, weight: 15, unit: 'lb', reps: 12, sets: 4, ...l })
  const p = (l: Partial<Lift>, prev: Partial<Lift>[]) => progressionScore(L(l), prev.map(L), PLAIN)
  it('fewer reps at the same weight count less (your curl example)', () => {
    expect(p({ reps: 10, sets: 3 }, [{}]).effort).toBe(0.83)
    const ex = [session('2026-11-09', [L({})]), session('2026-11-12', [L({ reps: 10, sets: 3 })])]
    expect(weekCoverage(ex, PLAIN, '2026-11-12', '2026-11-12').find((g) => g.group === 'Arms')?.sets).toBe(2.5)
  })
  it('repeating counts in full for 3 sessions, then 0.9 and 0.8 once a step up was due', () => {
    expect(p({ reps: 10 }, [{ reps: 8 }]).effort).toBe(1)
    expect(p({}, []).effort).toBe(1)
    expect(p({}, [{}]).effort).toBe(1)
    expect(p({}, [{}, {}]).effort).toBe(1)
    expect(p({}, [{}, {}, {}]).effort).toBe(0.9)
    expect(p({}, [{}, {}, {}, {}]).effort).toBe(0.8)
  })
  it('reps past 12 at the same weight are not a step up', () => {
    expect(p({ reps: 15 }, [{ reps: 12 }]).why).toMatch(/same numbers/)
    expect(p({ reps: 15 }, [{ reps: 12 }, { reps: 12 }, { reps: 12 }]).effort).toBe(0.9)
  })
  it('more weight with reps back at the bottom of the range counts in full', () => {
    expect(p({ weight: 20, reps: 8 }, [{ weight: 15, reps: 12 }]).effort).toBe(1)
    expect(p({ weight: 20, reps: 4 }, [{ weight: 15, reps: 12 }]).effort).toBe(0.67)
  })
  it('lighter never gets full credit; holds compare seconds', () => {
    expect(p({ weight: 10 }, [{}]).effort).toBe(0.67)
    expect(p({ weight: 10, reps: 20 }, [{ reps: 10 }]).effort).toBe(0.8)
    expect(p({ name: 'Hollow hold', measure: 's', duration: 30, reps: null, weight: null }, [{ name: 'Hollow hold', measure: 's', duration: 40, reps: null, weight: null }]).effort).toBe(0.75)
  })
  it('more assist on an assisted machine counts as lighter', () => {
    const a = (assist: number, reps: number): Partial<Lift> => ({ name: 'Assisted pull-up', assisted: true, weight: assist, reps })
    expect(p(a(40, 8), [a(30, 8)]).effort).toBe(0.85)
    expect(p(a(25, 6), [a(30, 10)]).effort).toBe(1)
  })
  it('tiers: the best lifts count 1, light core 0.6, your own additions 0.75', () => {
    expect(setCredit('Barbell bench press', PLAIN)).toBe(1)
    expect(setCredit('Elbow-to-knee crunch', PLAIN)).toBe(0.6)
    expect(setCredit('Farmer carry', PLAIN)).toBe(0.75)
  })
  it('shows progress since your first session', () => {
    expect(progressSinceStart([L({ weight: 15, reps: 12 }), L({ weight: 20, reps: 10 })], ['2026-11-09', '2026-11-30'])).toEqual({ pct: 27, since: '2026-11-09' })
  })
})

describe('7-day bars by age', () => {
  it('splits a group’s sets by how many days ago they were done', () => {
    const ex = [
      session('2026-11-17', [{ name: 'Barbell bench press', weight: 135, reps: 8, sets: 3 }]),
      session('2026-11-15', [{ name: 'Barbell bench press', weight: 130, reps: 8, sets: 4 }]),
      session('2026-11-11', [{ name: 'Barbell bench press', weight: 125, reps: 8, sets: 2 }]),
    ]
    const chest = weekCoverage(ex, PLAIN, '2026-11-17').find((g) => g.group === 'Chest')!
    expect(chest.byAge).toEqual([3, 0, 4, 0, 0, 0, 2])
    expect(chest.sets).toBe(9)
  })
})

describe('history under another name', () => {
  it('continues the progression when you switch to the built-in name', () => {
    const old = { name: 'Chest press dumbells', weight: 30, reps: 10, sets: 4 }
    const now = { name: 'Dumbbell chest press', weight: 30, reps: 10, sets: 4 }
    const ps = liftPlans([session('2026-11-20', [old]), session('2026-11-25', [now])], PLAIN, '2026-11-26')
    expect(ps).toHaveLength(1)
    expect(ps[0].text).toMatch(/session 3 of 3/)
  })
})

describe('per-exercise rules', () => {
  const run = (l: Partial<Lift>, n: number, lib = EXERCISE_LIBRARY) =>
    liftPlans(Array.from({ length: n }, (_, i) => session(`2026-11-${String(10 + i).padStart(2, '0')}`, [l])), lib, '2026-11-20')[0]
  it('split squats hold 6 sessions at full credit, then step up one 4 kg kettlebell', () => {
    const l = { name: 'Split squat / lunge', weight: 18, unit: 'kg' as const, reps: 24, sets: 4, bells: 2 as const, side: 'both' as const }
    expect(run(l, 5).text).toMatch(/session 6 of 6/)
    const prev = Array.from({ length: 5 }, () => ({ ...l, weightLb: null }) as Lift)
    expect(progressionScore({ ...l, weightLb: null }, prev, EXERCISE_LIBRARY).effort).toBe(1)
    expect(run(l, 6).next).toEqual({ weight: 22, reps: 12, change: 'weight' })
  })
  it('curls: a new starting point at 25 lb × 7 a side counts in full and holds 4 sessions', () => {
    const before = { name: 'Dumbbell curl', weight: 25, reps: 20, sets: 4, bells: 2 as const, side: 'both' as const }
    const base = { ...before, reps: 14, baseline: true as const }
    const again = { ...before, reps: 14 }
    const lift = (x: Partial<Lift>) => ({ weightLb: null, unit: 'lb', ...x }) as Lift
    expect(progressionScore(lift(base), [lift(before)], EXERCISE_LIBRARY).effort).toBe(1)
    expect(progressionScore(lift(again), [lift(before), lift(base)], EXERCISE_LIBRARY).effort).toBe(1)
    const ex = [session('2026-11-26', [before]), session('2026-11-30', [base]), session('2026-12-02', [again])]
    const p = liftPlans(ex, EXERCISE_LIBRARY, '2026-12-02')[0]
    expect(p.text).toMatch(/session 3 of 4/)
    const ex4 = [...ex, session('2026-12-04', [again]), session('2026-12-06', [again])]
    expect(liftPlans(ex4, EXERCISE_LIBRARY, '2026-12-06')[0].next).toEqual({ weight: 25, reps: 18, change: 'reps' })
  })
  it('supermans count as one core set a day, however many you log', () => {
    const ex = [session('2026-11-30', [{ name: 'Superman', measure: 's', duration: 30, sets: 5 }]), session('2026-12-01', [{ name: 'Superman', measure: 's', duration: 30, sets: 3 }])]
    const w = weekCoverage(ex, EXERCISE_LIBRARY, '2026-12-01', '2026-11-30')
    expect(w.find((g) => g.group === 'Abs / core')?.sets).toBe(2)
    expect(w.find((g) => g.group === 'Hamstrings / glutes')?.sets).toBe(0)
  })
})

describe('feedback: weight drops, big jumps, shoulder lifts', () => {
  const lift = (x: Partial<Lift>) => ({ name: 'Decline sit-up / ab crunch', weightLb: null, unit: 'lb', sets: 4, ...x }) as Lift
  it('dropping the weight to 0 is lighter, not full credit', () => {
    const p = progressionScore(lift({ weight: 0, reps: 10 }), [lift({ weight: 15, reps: 10 })], PLAIN)
    expect(p.effort).toBeLessThan(1)
    expect(p.why).toMatch(/lighter/)
    expect(progressionScore(lift({ weight: 15, reps: 10 }), [lift({ weight: 0, reps: 10 })], PLAIN).effort).toBe(1)
  })
  it('flags weight off by more than 10 lb or reps by more than 2', () => {
    const last = { day: '2026-12-04', weight: 30, unit: 'lb' as const, reps: 9, sets: 4, assisted: true }
    expect(bigChanges(lift({ name: 'Assisted dip / triceps', assisted: true, weight: 30, reps: 107 }), last)).toEqual(['107 reps vs 9 last time'])
    expect(bigChanges(lift({ weight: 0, reps: 10 }), { ...last, weight: 15, reps: 10, assisted: false })).toEqual(['weight 0 lb vs 15 lb last time'])
    expect(bigChanges(lift({ weight: 40, reps: 11 }), { ...last, assisted: false })).toEqual([])
    expect(bigChanges(lift({ weight: 18, unit: 'kg', reps: 9 }), { ...last, weight: 28, unit: 'kg' })).toHaveLength(1)
  })
  it('counts lateral raises fully and shrugs as half a shoulder set', () => {
    expect(setCredit('Dumbell Side Lateral Raise', EXERCISE_LIBRARY)).toBe(1)
    expect(setCredit('Shoulder Shrug', EXERCISE_LIBRARY)).toBe(0.5)
    expect(setCredit('Dumbell Front Raise', EXERCISE_LIBRARY)).toBe(0.75)
  })
})

describe('rep range 6–12, per side, and assisted machines', () => {
  const lift = (x: Partial<Lift>) => ({ name: 'Plate-loaded chest press', weightLb: null, unit: 'lb', sets: 4, ...x }) as Lift
  it('counts 6 reps after a weight increase in full, and under 6 never in full', () => {
    expect(progressionScore(lift({ weight: 115, reps: 6 }), [lift({ weight: 110, reps: 12 })], PLAIN).effort).toBe(1)
    expect(progressionScore(lift({ weight: 115, reps: 5 }), [lift({ weight: 110, reps: 12 })], PLAIN).effort).toBeLessThan(1)
    expect(progressionScore(lift({ weight: 110, reps: 5 }), [lift({ weight: 110, reps: 4 })], PLAIN).effort).toBeLessThan(1)
  })
  it('uses 6 as the bottom for core moves too', () => {
    const crunch = (x: Partial<Lift>) => lift({ name: 'Decline sit-up / ab crunch', ...x })
    expect(progressionScore(crunch({ weight: 30, reps: 6 }), [crunch({ weight: 25, reps: 12 })], PLAIN).effort).toBe(1)
  })
  it('needs 6 a side when going one side at a time', () => {
    const split = (x: Partial<Lift>) => lift({ name: 'Bulgarian split squat', unit: 'kg', side: 'both', ...x })
    expect(progressionScore(split({ weight: 20, reps: 12 }), [split({ weight: 16, reps: 24 })], PLAIN).effort).toBe(1)
    expect(progressionScore(split({ weight: 20, reps: 10 }), [split({ weight: 16, reps: 24 })], PLAIN).effort).toBeLessThan(1)
  })
  it('counts less assist as progress and more assist as easier', () => {
    const dip = (x: Partial<Lift>) => lift({ name: 'Assisted dip / triceps', assisted: true, ...x })
    expect(progressionScore(dip({ weight: 20, reps: 8 }), [dip({ weight: 30, reps: 8 })], PLAIN).effort).toBe(1)
    expect(progressionScore(dip({ weight: 40, reps: 8 }), [dip({ weight: 30, reps: 8 })], PLAIN).effort).toBeLessThan(1)
    expect(nextWeight({ name: 'Assisted dip / triceps', assisted: true, weight: 30, unit: 'lb' })).toBe(25)
  })
})

describe('sets left this week while logging', () => {
  it('counts the week so far plus lifts marked done, not ones still open', () => {
    const row = (x: Partial<Lift>) => ({ name: 'Seated cable row', weight: 95, reps: 8, sets: 4, ...x })
    const past = [session('2026-12-14', [row({})]), session('2026-12-10', [row({})])]
    const target = weekCoverage([], PLAIN, '2026-12-16').find((g) => g.group === 'Back')!.target
    expect(setsLeft('Back', session('2026-12-16', [row({})]), past, PLAIN)).toBe(target - 4)
    expect(setsLeft('Back', session('2026-12-16', [row({ done: true })]), past, PLAIN)).toBe(target - 8)
    expect(setsLeft('Back', session('2026-12-16', [row({ done: true, sets: 20 })]), past, PLAIN)).toBe(0)
    expect(setsLeft('Cardio', session('2026-12-16', []), past, PLAIN)).toBeNull()
  })
})

describe('where an open lift puts you this week', () => {
  it('shows the group before and after, assuming its sets are done', () => {
    const row = (x: Partial<Lift>) => ({ name: 'Seated cable row', weight: 95, unit: 'lb' as const, weightLb: null, reps: 8, sets: 4, assisted: false, ...x })
    const past = [session('2026-12-14', [row({})])]
    const now = session('2026-12-16', [])
    const [back] = weekWithLift(row({}), [], now, past, PLAIN)
    expect(back.group).toBe('Back')
    expect(back.after).toBeGreaterThan(back.before)
    const withDone = weekWithLift(row({}), [row({ done: true })], now, past, PLAIN)[0]
    expect(withDone.before).toBeCloseTo(back.after, 1)
    expect(weekWithLift(row({ sets: null }), [], now, past, PLAIN)).toEqual([])
  })
})
