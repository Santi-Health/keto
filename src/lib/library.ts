import { createContext, useContext } from 'react'
import type { GymId } from './exercise'

/** Strength exercises you can pick from. `gyms` lists where it's available ('any' = every gym). */
export interface LibraryExercise {
  id: string
  name: string
  group: string
  gyms: (GymId | 'any')[]
  /** Holds are timed in seconds and cardio pieces in minutes; everything else is reps. */
  measure?: 's' | 'min'
  /** The muscles it works, in plain words, e.g. "lats, biceps". */
  muscles?: string
  /** Picture of the machine or its instruction panel, by gym ('any' for one that fits everywhere): a file in public/exercises. */
  photos?: Partial<Record<GymId | 'any', string>>
  /**
   * How much one set counts toward its muscle group's weekly sets (1 = the most effective kind for your goals).
   * Missing means 1; lifts you added yourself count 0.75 (see setCredit).
   */
  credit?: number
  /** Other names you've logged it under; they count as this exercise (history, credit and picture). */
  aliases?: string[]
  /** A second group it trains hard enough to count, at this share of each set (step-ups and split squats load the glutes). */
  also?: { group: string; share: number }
  /** Sessions to hold the same numbers before stepping up, when not the usual 3 (tough lifts with big weight jumps hold longer). */
  hold?: number
  /** Bottom of the rep range (a side), when not the usual 6 or 8: where reps go back to after a weight increase. */
  minReps?: number
  /** Weight jump in kg (one kettlebell size, 4 kg, for split squats). */
  stepKg?: number
  /** Counts at most this many sets a day, whatever you log (supermans: 1). */
  setsPerDay?: number
}

/** Single-leg moves work the glutes a lot as well as the quads: half of each set also counts for glutes. */
const GLUTES_TOO = { group: 'Hamstrings / glutes', share: 0.5 }

export const LIBRARY_GROUPS = ['Legs', 'Hamstrings / glutes', 'Chest', 'Shoulders', 'Back', 'Arms', 'Abs / core', 'Cardio', 'Other'] as const

const KB = { any: 'kettlebell' }

export const EXERCISE_LIBRARY: LibraryExercise[] = [
  { id: 'legext', credit: 0.75, name: 'Leg extension', group: 'Legs', gyms: ['41'], muscles: 'quads', photos: { '41': 'legext-41' } },
  { id: 'legpress', name: 'Leg press (Matrix)', aliases: ['Leg press'], group: 'Legs', gyms: ['41'], muscles: 'quads, glutes', photos: { '41': 'legpress-41' } },
  { id: 'bsquat', name: 'Barbell back squat', group: 'Legs', gyms: ['41', 'MP2'], muscles: 'quads, glutes, core', photos: { any: 'bsquat' } },
  { id: 'kbsquat', credit: 0.75, name: 'Goblet squat (kettlebell)', group: 'Legs', gyms: ['MP2'], muscles: 'quads, glutes, core', photos: KB },
  // Tough, and each step is a 4 kg kettlebell: hold the same numbers 6 sessions at full credit before stepping up.
  { id: 'kbsplit', credit: 0.9, name: 'Double kettlebell split squat', group: 'Legs', gyms: ['any'], muscles: 'quads, glutes', photos: KB, also: GLUTES_TOO, hold: 6, stepKg: 4 },
  // Back foot on a bench: the hardest split squat to load, so full credit; same 6-session hold and 4 kg steps.
  { id: 'bulgarian', name: 'Bulgarian split squat', aliases: ['Rear foot elevated split squat', 'RFESS', 'Bulgarian split squats'], group: 'Legs', gyms: ['any'], muscles: 'quads, glutes', photos: { any: 'bulgarian' }, also: GLUTES_TOO, hold: 6, stepKg: 4 },
  { id: 'lunge', credit: 0.9, name: 'Split squat / lunge', group: 'Legs', gyms: ['any'], muscles: 'quads, glutes', also: GLUTES_TOO, hold: 6, stepKg: 4 },
  { id: 'stepup', credit: 0.9, name: 'Box step-up', group: 'Legs', gyms: ['any'], muscles: 'quads, glutes', also: GLUTES_TOO },
  { id: 'wallsit', credit: 0.75, name: "Devil's chair (wall sit)", aliases: ["Devil's chair", 'Devil chair', 'Devils chair', 'Wall sit'], group: 'Legs', gyms: ['any'], measure: 's', muscles: 'quads, glutes', photos: { any: 'wallsit' } },
  { id: 'legcurl', name: 'Seated leg curl', group: 'Hamstrings / glutes', gyms: ['41'], muscles: 'hamstrings', photos: { '41': 'legcurl-41' } },
  { id: 'hipthrust', name: 'Barbell hip thrust', group: 'Hamstrings / glutes', gyms: ['41', 'MP2'], muscles: 'glutes, hamstrings', photos: { any: 'hipthrust' } },
  { id: 'kbswing', credit: 0.5, name: 'Kettlebell swing', group: 'Hamstrings / glutes', gyms: ['MP2'], muscles: 'glutes, hamstrings, lower back', photos: { any: 'kbswing' } },
  // One machine, two lifts: pads pushing out (abduction) and squeezing in (adduction) have their own weights and history.
  { id: 'hipabd', credit: 0.5, name: 'Hip abduction (out)', aliases: ['Hip abduction', 'Abduction'], group: 'Hamstrings / glutes', gyms: ['41'], muscles: 'outer hips (glute medius)', photos: { '41': 'hipabd-41' } },
  { id: 'hipadd', credit: 0.5, name: 'Hip adduction (in)', aliases: ['Hip adduction', 'Adduction'], group: 'Hamstrings / glutes', gyms: ['41'], muscles: 'inner thighs (adductors)', photos: { '41': 'hipabd-41' } },
  // Matrix Glute Builder at 41: plate-loaded, its own weights and history apart from the barbell hip thrust.
  { id: 'hipthrustm', name: 'Hip thrust machine (Matrix)', aliases: ['Hip Thrust Elite', 'Glute builder', 'Hip thrust machine'], group: 'Hamstrings / glutes', gyms: ['41'], muscles: 'glutes, hamstrings', photos: { '41': 'hipthrust-41' } },
  { id: 'backext', credit: 0.75, name: 'Back extension / roman chair', aliases: ['Roman chair', 'Roman machine', 'Back extension'], group: 'Hamstrings / glutes', gyms: ['41', 'MP2'], muscles: 'lower back, glutes, hamstrings', photos: { '41': 'backext-41', any: 'backext' } },
  { id: 'chestpress', name: 'Chest press (Matrix)', group: 'Chest', gyms: ['41'], muscles: 'chest, triceps, front shoulders', photos: { '41': 'chestpress-41' } },
  { id: 'inclpress', name: 'Incline press (Matrix)', group: 'Chest', gyms: ['41'], muscles: 'upper chest, front shoulders, triceps', photos: { '41': 'inclpress-41' } },
  { id: 'pecfly', credit: 0.75, name: 'Pec fly (Matrix)', group: 'Chest', gyms: ['41'], muscles: 'chest', photos: { '41': 'pecfly-41' } },
  { id: 'dbpress', name: 'Dumbbell chest press', aliases: ['Chest press dumbells', 'Chest press dumbbells', 'Dumbbell bench press', 'Dumbell chest press'], group: 'Chest', gyms: ['any'], muscles: 'chest, triceps, front shoulders', photos: { any: 'dbpress' } },
  { id: 'benchbar', name: 'Barbell bench press', group: 'Chest', gyms: ['41', 'MP2'], muscles: 'chest, triceps, front shoulders', photos: { '41': 'benchbar-41', MP2: 'benchbar-mp2' } },
  { id: 'platechest', name: 'Plate-loaded chest press', group: 'Chest', gyms: ['MP2'], muscles: 'chest, triceps, front shoulders', photos: { MP2: 'benchbar-mp2' } },
  { id: 'pushup', credit: 0.75, name: 'Push-up', group: 'Chest', gyms: ['any'], muscles: 'chest, triceps, core', photos: { any: 'pushup' } },
  { id: 'shpress', name: 'Shoulder press (Matrix)', group: 'Shoulders', gyms: ['41'], muscles: 'shoulders, triceps', photos: { '41': 'shpress-41' } },
  { id: 'reardelt', credit: 0.75, name: 'Rear delt fly (Matrix)', group: 'Shoulders', gyms: ['41'], muscles: 'rear shoulders, upper back', photos: { '41': 'pecfly-41' } },
  { id: 'dbshpress', name: 'Seated dumbbell shoulder press', group: 'Shoulders', gyms: ['any'], muscles: 'shoulders, triceps', photos: { any: 'dbshpress' } },
  // Side delts' main builder: full credit. Front raises overlap pressing, so less.
  { id: 'latraise', name: 'Dumbbell lateral raise', aliases: ['Dumbell side lateral raise', 'Side lateral raise', 'Lateral raise', 'Dumbell lateral raise'], group: 'Shoulders', gyms: ['any'], muscles: 'side shoulders' },
  { id: 'frontraise', credit: 0.75, name: 'Dumbbell front raise', aliases: ['Dumbell front raise', 'Front raise'], group: 'Shoulders', gyms: ['any'], muscles: 'front shoulders' },
  // Shrugs work the upper traps more than the shoulders: half a set each.
  { id: 'shrug', credit: 0.5, name: 'Shoulder shrug', aliases: ['Dumbbell shrug', 'Dumbell shrug', 'Shrugs', 'Shrug'], group: 'Shoulders', gyms: ['any'], muscles: 'upper traps' },
  { id: 'ohp', name: 'Overhead press (barbell)', group: 'Shoulders', gyms: ['41', 'MP2'], muscles: 'shoulders, triceps, core', photos: { any: 'ohp' } },
  { id: 'latpd', name: 'Lat pulldown (Matrix)', group: 'Back', gyms: ['41'], muscles: 'lats, biceps', photos: { '41': 'latpd-41' } },
  { id: 'keiserlat', name: 'Lat pulldown (Keiser)', group: 'Back', gyms: ['MP2'], muscles: 'lats, biceps', photos: { MP2: 'keiserlat-mp2' } },
  { id: 'seatrow', name: 'Seated row (Matrix)', group: 'Back', gyms: ['41'], muscles: 'mid back, lats, biceps', photos: { '41': 'latpd-41' } },
  { id: 'cablerow', name: 'Seated cable row', aliases: ['Cable row', 'Low cable row'], group: 'Back', gyms: ['41'], muscles: 'mid back, lats, rear shoulders, biceps', photos: { any: 'cablerow' } },
  { id: 'trxrow', credit: 0.75, name: 'TRX row', group: 'Back', gyms: ['any'], muscles: 'mid back, biceps' },
  { id: 'assistpu', name: 'Assisted pull-up', group: 'Back', gyms: ['41', 'MP2'], muscles: 'lats, biceps', photos: { '41': 'assistpu-41', MP2: 'assistpu-mp2' } },
  { id: 'assistdip', name: 'Assisted dip / triceps', group: 'Arms', gyms: ['41', 'MP2'], muscles: 'triceps, chest, front shoulders', photos: { '41': 'assistdip-41', MP2: 'assistdip-mp2' } },
  // 25 lb × 7 a side is the most for now: 7 is the bottom of the range, held 4 sessions before asking for more.
  { id: 'curl', name: 'Dumbbell curl', group: 'Arms', gyms: ['any'], muscles: 'biceps', photos: { any: 'curl' }, hold: 4, minReps: 7 },
  { id: 'declab', name: 'Decline sit-up / ab crunch', group: 'Abs / core', gyms: ['41', 'MP2'], muscles: 'abs', photos: { any: 'declab' } },
  // Same decline bench, twisting each elbow to the opposite knee: works the obliques too.
  { id: 'declelbow', credit: 0.75, name: 'Decline crunch elbow to knee', aliases: ['Decline elbow to knee crunch', 'Decline elbow-to-knee crunch'], group: 'Abs / core', gyms: ['41', 'MP2'], muscles: 'abs, obliques', photos: { any: 'declab' } },
  { id: 'elbowknee', credit: 0.6, name: 'Elbow-to-knee crunch', group: 'Abs / core', gyms: ['any'], muscles: 'abs, obliques', photos: { any: 'elbowknee' } },
  { id: 'abkick', credit: 0.5, name: 'Alternating ab kicks', group: 'Abs / core', gyms: ['any'], muscles: 'lower abs, hip flexors', photos: { any: 'abkick' } },
  { id: 'hangkick', name: 'Hanging ab kick', aliases: ['Hanging leg raise', 'Hanging ab kicks'], group: 'Abs / core', gyms: ['any'], muscles: 'lower abs, hip flexors, grip', photos: { any: 'hangkick' } },
  // Lower back first (spinal erectors), with glutes and rear shoulders, the same move as yoga's locust pose (helps
  // backbends). Counted as core, and as one set a day however many you do.
  { id: 'superman', name: 'Superman', group: 'Abs / core', gyms: ['any'], measure: 's', muscles: 'lower back (spinal erectors), glutes, hamstrings, rear shoulders', photos: { any: 'superman' }, setsPerDay: 1 },
  { id: 'hangknee', credit: 0.9, name: 'Hanging knee raise', group: 'Abs / core', gyms: ['any'], muscles: 'lower abs, hip flexors, grip' },
  { id: 'captain', credit: 0.9, name: "Captain's chair leg raise", group: 'Abs / core', gyms: ['any'], muscles: 'lower abs, hip flexors', photos: { any: 'captain' } },
  { id: 'rotation', credit: 0.75, name: 'Keiser rotation (cable)', group: 'Abs / core', gyms: ['MP2'], muscles: 'obliques, core', photos: { MP2: 'rotation-mp2' } },
  { id: 'mbshoulder', credit: 0.5, name: 'Med ball over-the-shoulder toss', group: 'Abs / core', gyms: ['any'], muscles: 'obliques, core, hips' },
  { id: 'hollow', credit: 0.6, name: 'Hollow hold', group: 'Abs / core', gyms: ['any'], measure: 's', muscles: 'abs, deep core' },
  { id: 'plank', credit: 0.5, name: 'Plank', group: 'Abs / core', gyms: ['any'], measure: 's', muscles: 'abs, deep core, shoulders' },
  { id: 'stair', credit: 0, name: 'StairMaster', group: 'Cardio', gyms: ['41', 'MP2'], measure: 'min', muscles: 'heart and lungs, glutes, quads', photos: { any: 'stair' } },
  { id: 'rower', credit: 0, name: 'Row machine', group: 'Cardio', gyms: ['41', 'MP2'], measure: 'min', muscles: 'heart and lungs, back, legs', photos: { any: 'rower' } },
]

/** Tier credit for exercises you added yourself, which the app can't judge. */
export const CUSTOM_CREDIT = 0.75

/**
 * How much one set of an exercise counts toward its muscle's weekly sets, by how well it builds or keeps muscle:
 * 1 for loaded, full-range lifts you can keep adding weight to; 0.9 a bit harder to load; 0.75 isolation or
 * load-limited; 0.6 light core; 0.5 mostly power, conditioning or stability; 0 cardio (counted for VO2 max).
 */
export function setCredit(name: string, list: LibraryExercise[]): number {
  const e = findLift(name, list)
  if (!e) return CUSTOM_CREDIT
  return e.credit ?? (e.id.startsWith('custom-') ? CUSTOM_CREDIT : 1)
}

/** The picture for an exercise at a gym: that gym's, else one that fits any gym, else whichever it has. */
export function photoFor(e: Pick<LibraryExercise, 'photos'>, gym?: GymId): string | null {
  const p = e.photos
  if (!p) return null
  const file = (gym && p[gym]) || p.any || Object.values(p)[0]
  return file ? `${import.meta.env.BASE_URL}exercises/${file}.webp` : null
}

/** A random gym on the road: assume it has everything. */
export const TRAVEL_GYM: GymId = 'Travel'

/** Whether an exercise can be done at a gym: anything goes with no gym chosen or at a travel gym. */
export const atGym = (e: Pick<LibraryExercise, 'gyms'>, gym?: GymId) => !gym || gym === TRAVEL_GYM || e.gyms.includes('any') || e.gyms.includes(gym)

/** Exercises available at a gym (or all of them when no gym is chosen, or at a travel gym), yours added after the built-in ones. */
export function libraryFor(gym?: GymId, custom: LibraryExercise[] = []): LibraryExercise[] {
  // Your own entries that the list now has built in (by name or another name for it) give way to the built-in one.
  const yours = custom.filter((c) => !findLift(c.name, EXERCISE_LIBRARY))
  return [...EXERCISE_LIBRARY, ...yours].filter((e) => atGym(e, gym))
}

/** A name as words for matching: case, punctuation, plurals and the usual misspellings don't start a new exercise. */
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w === 'dumbell' || w === 'dumbells' || w === 'dumbbells' ? 'dumbbell' : w === 'rise' || w === 'rises' ? 'raise' : w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .join(' ')

/** Spaces tidied and the first letter capitalized, the way the list writes names. */
export function tidyLiftName(name: string): string {
  const s = name.trim().replace(/\s+/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Edit distance (Levenshtein), for spotting typos. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[b.length]
}

/** The exact list entry for a name, ignoring case and punctuation. */
export function findLift(name: string, list: LibraryExercise[]): LibraryExercise | undefined {
  const k = key(name)
  return list.find((e) => key(e.name) === k) ?? list.find((e) => e.aliases?.some((a) => key(a) === k))
}

/** One key per exercise for its history: a name you logged it under joins the built-in name's history. */
export function liftKey(name: string, list: LibraryExercise[]): string {
  return (findLift(name, list)?.name ?? name).trim().toLowerCase()
}

/**
 * A close list entry for a name that isn't in the list: a typo (a few letters off) or the same words in another
 * order. Null when the name is already listed or nothing is close.
 */
export function suggestLift(name: string, list: LibraryExercise[]): LibraryExercise | null {
  const k = key(name)
  if (k.length < 4 || findLift(name, list)) return null
  const words = (s: string) => s.split(' ').sort().join(' ')
  let best: { e: LibraryExercise; d: number } | null = null
  for (const e of list) {
    const ek = key(e.name)
    if (words(ek) === words(k)) return e
    const d = distance(k, ek)
    if (d <= Math.max(2, Math.floor(ek.length * 0.2)) && (!best || d < best.d)) best = { e, d }
  }
  return best?.e ?? null
}

const FREE_WEIGHTS = /kettlebell|\bkb\b|dumbbell|\bdb\b|med(icine)? ?ball|body ?weight|push-?up|plank|crunch|sit-?up|lunge|burpee|jump|band/i
const MACHINES = /machine|cable|keiser|matrix|smith|plate-loaded|leg press|pulldown|assisted|barbell|bench|rack/i

/** How a new lift is measured, from its name: holds in seconds, cardio pieces in minutes. */
export function measureForNew(name: string): LibraryExercise['measure'] {
  if (groupForNew(name) === 'Cardio') return 'min'
  return /\b(hold|plank|wall sit|dead hang|l-?sit|hang)\b/i.test(name) && !/knee raise|leg raise/i.test(name) ? 's' : undefined
}

/** Where a new lift goes: free weights and bodyweight to every gym, anything with a machine or bar only to its gym. */
export function gymsForNew(name: string, gym?: GymId): LibraryExercise['gyms'] {
  if (!gym) return ['any']
  return FREE_WEIGHTS.test(name) && !MACHINES.test(name) ? ['any'] : [gym]
}

const GROUP_WORDS: [RegExp, string][] = [
  [/stair|row(ing)? machine|rower|erg\b|treadmill|bike|cycle|elliptical|ski ?erg|assault|jump rope/i, 'Cardio'],
  [/crunch|sit-?up|plank|\bab|core|oblique|rotation|twist|knee raise|leg raise|toss|throw|slam|woodchop/i, 'Abs / core'],
  [/hip thrust|glute|hamstring|leg curl|deadlift|\brdl\b|swing|bridge|back extension|abduct|adduct/i, 'Hamstrings / glutes'],
  [/squat|lunge|step-?up|leg press|leg extension|calf/i, 'Legs'],
  [/shoulder|overhead|lateral raise|front raise|rear delt|arnold|military/i, 'Shoulders'],
  [/row|pull|lat |chin-?up|shrug/i, 'Back'],
  [/chest|bench|push-?up|fly|pec/i, 'Chest'],
  [/curl|tricep|dip|extension|skull/i, 'Arms'],
]

export function groupForNew(name: string): string {
  return GROUP_WORDS.find(([re]) => re.test(name))?.[1] ?? 'Other'
}

/** Lifts that aren't in the list yet, made into entries for it (one per name). */
export function newLibraryEntries(lifts: { name: string; gym?: GymId; measure?: 'reps' | 's' | 'min'; group?: string; quick?: true }[], list: LibraryExercise[]): LibraryExercise[] {
  const out: LibraryExercise[] = []
  for (const l of lifts) {
    if (l.quick) continue
    const name = tidyLiftName(l.name)
    if (!name || findLift(name, [...list, ...out])) continue
    const measure = l.measure && l.measure !== 'reps' ? l.measure : measureForNew(name)
    out.push({ id: `custom-${key(name).replace(/ /g, '-')}`, name, group: l.group || groupForNew(name), gyms: gymsForNew(name, l.gym), ...(measure ? { measure } : {}) })
  }
  return out
}

/** Your own lifts (saved in the profile) and a way to add more. */
export const CustomLiftsContext = createContext<{ custom: LibraryExercise[]; add: (entries: LibraryExercise[]) => void }>({
  custom: [],
  add: () => {},
})

export const useCustomLifts = () => useContext(CustomLiftsContext)
