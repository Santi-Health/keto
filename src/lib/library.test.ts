import { describe, expect, it } from 'vitest'
import { EXERCISE_LIBRARY, findLift, libraryFor, liftKey, newLibraryEntries, suggestLift, tidyLiftName } from './library'

describe('exercise library', () => {
  it('has unique ids', () => {
    const ids = EXERCISE_LIBRARY.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('filters by gym and always includes exercises that work anywhere', () => {
    const mp2 = libraryFor('MP2').map((e) => e.id)
    expect(mp2).toContain('kbswing')
    expect(mp2).toContain('lunge')
    expect(mp2).not.toContain('legext')
  })
  it('returns everything when no gym is chosen', () => {
    expect(libraryFor().length).toBe(EXERCISE_LIBRARY.length)
  })
})

describe('new lifts', () => {
  it('suggests the list entry for a typo or reordered words', () => {
    expect(suggestLift('Kettlebell swnig', EXERCISE_LIBRARY)?.id).toBe('kbswing')
    expect(suggestLift('assisted pullup', EXERCISE_LIBRARY)?.id).toBe('assistpu')
    expect(suggestLift('Kettlebell swing', EXERCISE_LIBRARY)).toBeNull()
    expect(suggestLift('Bulgarian split squat', EXERCISE_LIBRARY)).toBeNull()
  })
  it('tidies names and finds them ignoring case', () => {
    expect(tidyLiftName('  cable   fly ')).toBe('Cable fly')
    expect(findLift('PUSH-UP', EXERCISE_LIBRARY)?.id).toBe('pushup')
  })
  it('puts free weights in every gym and machines only in theirs', () => {
    const [kb, cable] = newLibraryEntries(
      [
        { name: 'single arm kettlebell row', gym: 'MP2' },
        { name: 'Cable fly', gym: 'MP2' },
        { name: 'Single arm kettlebell row', gym: 'MP2' },
      ],
      EXERCISE_LIBRARY,
    )
    expect(kb).toMatchObject({ name: 'Single arm kettlebell row', gyms: ['any'], group: 'Back' })
    expect(cable).toMatchObject({ name: 'Cable fly', gyms: ['MP2'], group: 'Chest' })
  })
  it('skips names already in the list, including your own', () => {
    const mine = newLibraryEntries([{ name: 'Cable fly', gym: '41' }], EXERCISE_LIBRARY)
    expect(newLibraryEntries([{ name: 'cable fly' }, { name: 'Push-up' }], [...EXERCISE_LIBRARY, ...mine])).toEqual([])
    expect(libraryFor('41', mine).map((e) => e.name)).toContain('Cable fly')
    expect(libraryFor('MP2', mine).map((e) => e.name)).not.toContain('Cable fly')
  })
})

describe('how lifts are measured', () => {
  it('times holds in seconds and cardio in minutes, at both gyms', () => {
    expect(findLift('hollow hold', EXERCISE_LIBRARY)?.measure).toBe('s')
    expect(libraryFor('41').find((e) => e.name === 'StairMaster')?.measure).toBe('min')
    expect(libraryFor('MP2').map((e) => e.name)).toContain('Row machine')
    expect(libraryFor('Home').map((e) => e.name)).not.toContain('Row machine')
  })
  it('guesses the measure and group for new names', () => {
    const [wall, bike] = newLibraryEntries([{ name: 'Horse stance hold', gym: 'MP2' }, { name: 'Assault bike', gym: 'MP2' }], EXERCISE_LIBRARY)
    expect(wall.measure).toBe('s')
    expect(bike).toMatchObject({ group: 'Cardio', measure: 'min' })
  })
})

describe('travel gym and supermans', () => {
  it('shows every exercise at a travel gym, and keeps ones added there', async () => {
    const { libraryFor, newLibraryEntries, EXERCISE_LIBRARY } = await import('./library')
    expect(libraryFor('Travel').length).toBe(EXERCISE_LIBRARY.length)
    expect(libraryFor('Home').length).toBeLessThan(EXERCISE_LIBRARY.length)
    const [added] = newLibraryEntries([{ name: 'Hack squat machine', gym: 'Travel' }], EXERCISE_LIBRARY)
    expect(added.gyms).toEqual(['Travel'])
    expect(libraryFor('Travel', [added]).some((e) => e.name === 'Hack squat machine')).toBe(true)
  })
  it('counts supermans as core, one set a day', async () => {
    const { findLift, setCredit, EXERCISE_LIBRARY } = await import('./library')
    expect(findLift('superman', EXERCISE_LIBRARY)).toMatchObject({ group: 'Abs / core', measure: 's', setsPerDay: 1 })
    expect(setCredit('Superman', EXERCISE_LIBRARY)).toBe(1)
    expect(findLift('Hanging leg raise', EXERCISE_LIBRARY)?.photos).toEqual({ any: 'hangkick' })
  })
  it('lists the Bulgarian split squat as a full-credit leg lift, even over one you added yourself', async () => {
    const { findLift, setCredit, EXERCISE_LIBRARY, libraryFor } = await import('./library')
    expect(findLift('bulgarian split squat', EXERCISE_LIBRARY)).toMatchObject({ group: 'Legs', hold: 6, stepKg: 4, photos: { any: 'bulgarian' } })
    expect(setCredit('Bulgarian split squat', EXERCISE_LIBRARY)).toBe(1)
    const mine = { id: 'custom-bss', name: 'Bulgarian split squat', group: 'Hamstrings / glutes', gyms: ['MP2' as const] }
    const list = libraryFor(undefined, [mine])
    expect(list.filter((e) => e.name === 'Bulgarian split squat').map((e) => e.id)).toEqual(['bulgarian'])
  })
  it('splits the hip machine into abduction (out) and adduction (in), each at half credit', async () => {
    const { findLift, setCredit, EXERCISE_LIBRARY } = await import('./library')
    expect(findLift('Hip abduction (out)', EXERCISE_LIBRARY)?.id).toBe('hipabd')
    expect(findLift('hip adduction', EXERCISE_LIBRARY)?.id).toBe('hipadd')
    expect(setCredit('Hip abduction (out)', EXERCISE_LIBRARY)).toBe(0.5)
    expect(setCredit('Hip adduction (in)', EXERCISE_LIBRARY)).toBe(0.5)
  })
})

describe('other names for an exercise', () => {
  it('treats "Chest press dumbells" as the built-in dumbbell chest press, with its picture and full credit', async () => {
    const { findLift, setCredit, liftKey, libraryFor, EXERCISE_LIBRARY } = await import('./library')
    expect(findLift('Chest press dumbells', EXERCISE_LIBRARY)).toMatchObject({ name: 'Dumbbell chest press', group: 'Chest', photos: { any: 'dbpress' } })
    expect(setCredit('Chest press dumbells', EXERCISE_LIBRARY)).toBe(1)
    expect(liftKey('Chest press dumbells', EXERCISE_LIBRARY)).toBe('dumbbell chest press')
    // Your own entry with that name gives way to the built-in one in the picker.
    const mine = [{ id: 'custom-chest-press-dumbells', name: 'Chest press dumbells', group: 'Chest', gyms: ['41' as const] }]
    expect(libraryFor(undefined, mine).filter((e) => /chest press dumb/i.test(e.name))).toEqual([])
    expect(findLift('Superman', EXERCISE_LIBRARY)?.photos).toEqual({ any: 'superman' })
  })
})

describe('decline crunches', () => {
  it('shows the gym picture for the decline crunch and the elbow-to-knee one you logged', () => {
    expect(findLift('Decline sit-up / ab crunch', EXERCISE_LIBRARY)?.photos).toEqual({ any: 'declab' })
    expect(findLift('Decline Crunch Elbow to Knee', EXERCISE_LIBRARY)).toMatchObject({ id: 'declelbow', photos: { any: 'declab' } })
  })
})

describe('hip thrust machine, cable row and roman chair', () => {
  it('knows the names you logged, with their pictures', () => {
    expect(findLift('Hip Thrust Elite', EXERCISE_LIBRARY)).toMatchObject({ id: 'hipthrustm', group: 'Hamstrings / glutes', photos: { '41': 'hipthrust-41' } })
    expect(findLift('Seated Cable Row', EXERCISE_LIBRARY)).toMatchObject({ id: 'cablerow', group: 'Back', photos: { any: 'cablerow' } })
    expect(findLift('Roman chair', EXERCISE_LIBRARY)?.id).toBe('backext')
    const mine = [{ id: 'custom-hip-thrust-elite', name: 'Hip Thrust Elite', group: 'Hamstrings / glutes', gyms: ['41' as const] }]
    expect(libraryFor(undefined, mine).some((e) => e.id === 'custom-hip-thrust-elite')).toBe(false)
  })
})

it("knows the devil's chair you added, as a timed leg hold with its picture", () => {
  expect(findLift("Devil's Chair", EXERCISE_LIBRARY)).toMatchObject({ id: 'wallsit', group: 'Legs', measure: 's', credit: 0.75, photos: { any: 'wallsit' } })
  expect(findLift('devil chair', EXERCISE_LIBRARY)?.id).toBe('wallsit')
})

it('keeps one history per exercise whatever the spelling', () => {
  const k = (n: string) => liftKey(n, EXERCISE_LIBRARY)
  expect(k('Dumbell lateral rise')).toBe(k('Dumbbell lateral raise'))
  expect(k('Dumbell shrugs')).toBe(k('Shoulder shrug'))
  expect(k("Captain's chair leg rise")).toBe(k("Captain's chair leg raise"))
  expect(k('Leg press')).toBe(k('Leg press (Matrix)'))
  expect(k('Chest press')).not.toBe(k('Leg press'))
})
