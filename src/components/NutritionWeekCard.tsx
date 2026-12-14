import { useCallback, useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { dayEnergy } from '../lib/deficit'
import { shiftDay } from '../lib/goalPlan'
import { libraryFor, useCustomLifts } from '../lib/library'
import { liftUnit, liftWeight, EXERCISE_KINDS, type Exercise, type Lift } from '../lib/exercise'
import { addNutrients } from '../lib/nutrients'
import { foodLight, foodRows, liftLight, windowDays, type FoodRow, type Light, type NutritionDay } from '../lib/nutritionWeek'
import { localDate, type Targets } from '../lib/targets'
import { weekCoverage } from '../lib/training'
import type { Profile } from '../lib/types'
import { usePlanStatus } from './GoalPlanCard'
import { WeeklySetsBars } from './WeeklySetsCard'

/** How long ago a finished day was: yesterday, 2–3 days, 4–6 days, and 7 days ago (drops off tomorrow). */
const BANDS = [
  { label: 'yesterday', cls: 'age-0', from: 0, to: 0 },
  { label: '2–3 days ago', cls: 'age-1', from: 1, to: 2 },
  { label: '4–6 days ago', cls: 'age-2', from: 3, to: 5 },
  { label: '7 days ago (goes tomorrow)', cls: 'age-3', from: 6, to: 6 },
]

const fmtNum = (n: number) => Math.round(n).toLocaleString()
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const range = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `${shortDate(a)}–${Number(b.slice(8))}` : `${shortDate(a)} – ${shortDate(b)}`)
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** A day's deficit and protein, for any day (memoized per render of the data). */
function useNutritionDay(bmr: number | null, refeedDate: string | null | undefined) {
  const { logsOn, exercisesOn, activity } = useData()
  return useCallback(
    (d: string): NutritionDay => {
      const logs = logsOn(d)
      const e = bmr == null ? null : dayEnergy({ day: d, bmr, logs, exercises: exercisesOn(d), activity: activity[d] && !activity[d].deleted_at ? activity[d] : null })
      const eaten = addNutrients(logs.map((l) => l.nutrients))
      return { day: d, logged: logs.length > 0, refeed: refeedDate === d, deficit: e?.deficit ?? 0, protein: eaten.protein, kcal: eaten.kcal }
    },
    [logsOn, exercisesOn, activity, bmr, refeedDate],
  )
}

/** Average deficit and protein against their goals; with `aged`, each bar is split by how long ago its days were. */
function FoodBars({ rows, aged = false }: { rows: FoodRow[]; aged?: boolean }) {
  return (
    <div className="coach-sets">
      {rows.map((r) => {
        const scale = Math.max(r.goal, r.avg ?? 0)
        return (
          <div key={r.key}>
            <span>
              {r.label}
              <span className="muted" style={{ display: 'block', fontSize: '0.72rem', textAlign: 'left' }}>
                {r.avg == null ? 'nothing logged' : `avg a day, ${r.unit}`}
              </span>
            </span>
            <span className="coach-bar" aria-hidden="true">
              {aged ? (
                [...BANDS].reverse().map((b) => {
                  const v = r.byAge.slice(b.from, b.to + 1).reduce((a, x) => a + x, 0)
                  return v > 0 ? <span key={b.cls} className={`age ${b.cls}`} style={{ width: `${(v / scale) * 100}%` }} /> : null
                })
              ) : (
                <span style={{ width: `${Math.min(100, ((r.avg ?? 0) / r.goal) * 100)}%`, background: r.met ? 'var(--accent)' : 'var(--protein)' }} />
              )}
            </span>
            <span className={`muted small ${r.met ? 'set-met' : ''}`} style={{ whiteSpace: 'nowrap' }}>
              {r.avg == null ? '–' : fmtNum(r.avg)}/{r.goal}
            </span>
          </div>
        )
      })}
      {aged && (
        <div className="age-legend muted small">
          {BANDS.map((b) => (
            <span key={b.cls}>
              <i className={`age-key ${b.cls}`} /> {b.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** Today's card: average deficit and protein over the last 7 finished days, against 500+ kcal and 150+ g. */
export function NutritionWeekCard({ day, profile, targets }: { day: string; profile: Profile; targets: Targets }) {
  const today = localDate()
  const nutritionDay = useNutritionDay(targets.bmr, profile.refeedDate)
  const days = useMemo(() => windowDays(day, today).map(nutritionDay), [day, today, nutritionDay])
  // Without a burn there's no deficit to judge.
  const rows = useMemo(() => foodRows(days, targets.proteinG).filter((r) => targets.bmr != null || r.key !== 'deficit'), [days, targets.bmr])
  const short = rows.filter((r) => !r.met).length
  return (
    <section className="card">
      <div className="page-header" style={{ marginBottom: 8 }}>
        <h2>Deficit & protein, last 7 days</h2>
        <span className={`badge ${short ? '' : 'ok'}`}>{short ? `${short} short` : 'Both on target'}</span>
      </div>
      <FoodBars rows={rows} aged />
      <p className="muted small" style={{ marginBottom: 0 }}>
        Daily averages, {fmtDay(days[0].day)} to {days[6].day === shiftDay(today, -1) ? 'yesterday' : fmtDay(days[6].day)}, over the days with food
        logged. Goals: a deficit of 500+ kcal and {targets.proteinG}+ g of protein a day. Today joins tomorrow, once it's finished.
      </p>
    </section>
  )
}

/** ✓ met, ◐ short by 10% or less, ✗ short by more; a dash when there's nothing to judge yet. */
/** What a mark shows: a result, or 'progress' for a week still under way that hasn't met it yet. */
type Shown = Light | 'progress'

const MARK: Record<Shown, { mark: string; word: string; bg: string }> = {
  green: { mark: '✓', word: 'met', bg: 'var(--accent)' },
  yellow: { mark: '◐', word: 'almost (within 10%)', bg: 'var(--carbs)' },
  red: { mark: '✗', word: 'missed by more than 10%', bg: 'var(--warn)' },
  none: { mark: '–', word: 'nothing to judge yet', bg: 'var(--border)' },
  progress: { mark: '…', word: 'in progress', bg: 'var(--border)' },
}
const VERDICT_CLS: Record<Shown, string> = { green: 'good', yellow: 'close', red: 'behind', none: '', progress: '' }
/** A week still under way isn't judged yet: only a goal already met shows ✓. */
const live = (l: Light, now: boolean): Shown => (now && l !== 'green' ? 'progress' : l)

/** The week overall; a week under way stays in progress, since food is judged once Sunday is finished. */
const weekMark = (w: { lift: Light; eat: Light; now: boolean }): Shown => (w.now ? 'progress' : overall(w.lift, w.eat))

/** The week overall: ✓ when lifting and food are both met, ✗ when both missed by more than 10%, ◐ between. */
function overall(lift: Light, eat: Light): Light {
  const parts = [lift, eat].filter((l) => l !== 'none')
  if (!parts.length) return 'none'
  if (parts.every((l) => l === 'green')) return 'green'
  if (parts.every((l) => l === 'red')) return 'red'
  return 'yellow'
}

/** A small ✓ / ◐ / ✗ badge. */
function Mark({ light, label }: { light: Shown; label: string }) {
  const m = MARK[light]
  return (
    <span
      aria-label={`${label}: ${m.word}`}
      title={`${label}: ${m.word}`}
      style={{ display: 'inline-grid', placeItems: 'center', width: '1.25em', height: '1.25em', borderRadius: '50%', background: m.bg, color: light === 'progress' || light === 'none' ? 'var(--text)' : 'var(--surface)', fontSize: '0.8rem', fontWeight: 700 }}
    >
      {m.mark}
    </span>
  )
}

/** Plain dumbbell (lifting), in the text color. */
function Dumbbell() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <rect x="7" y="10.5" width="10" height="3" rx="1" />
      <rect x="3.5" y="6" width="3.5" height="12" rx="1.2" />
      <rect x="17" y="6" width="3.5" height="12" rx="1.2" />
      <rect x="1" y="9" width="2.5" height="6" rx="1" />
      <rect x="20.5" y="9" width="2.5" height="6" rx="1" />
    </svg>
  )
}

/** Plain strawberry (food), in the text color. */
function Strawberry() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M12 7.2c-4.6 0-7.6 2.3-7.6 5.6 0 4.1 3.9 9.2 7.6 9.2s7.6-5.1 7.6-9.2c0-3.3-3-5.6-7.6-5.6Z" />
      <path d="M12 7.6 9 4.6l2.2.4L12 2.6l.8 2.4 2.2-.4-3 3Z" />
      <g fill="var(--surface)">
        <circle cx="9" cy="11.5" r=".7" />
        <circle cx="12" cy="11" r=".7" />
        <circle cx="15" cy="11.5" r=".7" />
        <circle cx="10.4" cy="14.6" r=".7" />
        <circle cx="13.6" cy="14.6" r=".7" />
        <circle cx="12" cy="17.8" r=".7" />
      </g>
    </svg>
  )
}

const daysOf = (start: string, end: string, today: string) => {
  const out: string[] = []
  for (let d = start; d <= end && d <= today; d = shiftDay(d, 1)) out.push(d)
  return out
}

/** One lift as you logged it: "Leg press (Matrix) 295 lb × 8 × 4". */
function liftLine(l: Lift): string {
  const w = liftWeight(l)
  const amount = l.measure === 's' || l.measure === 'min' ? (l.duration != null ? `${l.duration} ${l.measure}` : null) : l.reps != null ? `${Math.round(l.reps * 10) / 10} reps` : null
  const load = w ? `${l.assisted ? 'assist ' : ''}${w} ${liftUnit(l)}${l.bells === 2 ? ' a bell' : ''}` : null
  return [load, amount, l.sets ? `${l.sets} sets` : null].filter(Boolean).join(' × ')
}

/** Every workout in the week, day by day: each lift with its numbers, other sessions with their minutes. */
export function WeekWorkouts({ days, exercisesOn }: { days: string[]; exercisesOn: (d: string) => Exercise[] }) {
  const withWork = days.map((d) => ({ d, list: exercisesOn(d) })).filter((x) => x.list.length)
  if (!withWork.length) return <p className="muted small" style={{ margin: 0 }}>No workouts logged this week.</p>
  return (
    <div className="week-workouts">
      {withWork.map(({ d, list }) => (
        <div key={d} style={{ marginBottom: 8 }}>
          <div className="small" style={{ fontWeight: 600 }}>{fmtDay(d)}</div>
          {list.map((e) =>
            e.kind === 'strength' && e.meta.lifts?.length ? (
              <ul key={e.id} className="small" style={{ margin: '2px 0 0', paddingLeft: 18 }}>
                {e.meta.lifts
                  .filter((l) => l.name.trim())
                  .map((l, i) => (
                    <li key={i}>
                      {l.name} <span className="muted">{liftLine(l)}</span>
                    </li>
                  ))}
              </ul>
            ) : (
              <div key={e.id} className="small muted" style={{ paddingLeft: 18 }}>
                {EXERCISE_KINDS.find((k) => k.value === e.kind)?.label ?? e.kind} · {Math.round(e.duration_min)} min{e.calories ? ` · ${Math.round(e.calories)} kcal` : ''}
              </div>
            ),
          )}
        </div>
      ))}
    </div>
  )
}

/** Each day of the week: calories eaten, protein and the deficit. */
export function WeekDays({ days, nutritionDay, proteinG }: { days: string[]; nutritionDay: (d: string) => NutritionDay; proteinG: number }) {
  return (
    <table className="week-days small" style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr className="muted">
          <th style={{ textAlign: 'left', fontWeight: 500 }}>Day</th>
          <th style={{ textAlign: 'right', fontWeight: 500 }}>Calories</th>
          <th style={{ textAlign: 'right', fontWeight: 500 }}>Protein</th>
          <th style={{ textAlign: 'right', fontWeight: 500 }}>Deficit</th>
        </tr>
      </thead>
      <tbody>
        {days.map((d) => {
          const n = nutritionDay(d)
          return (
            <tr key={d} style={{ borderTop: '1px solid var(--border)' }}>
              <td style={{ padding: '4px 0' }}>{fmtDay(d)}{n.refeed ? ' (refeed)' : ''}</td>
              {n.logged ? (
                <>
                  <td style={{ textAlign: 'right' }}>{fmtNum(n.kcal ?? 0)}</td>
                  <td style={{ textAlign: 'right' }} className={n.protein >= proteinG ? 'set-met' : undefined}>{fmtNum(n.protein)} g</td>
                  <td style={{ textAlign: 'right' }}>{d === localDate() ? '…' : fmtNum(n.deficit)}</td>
                </>
              ) : (
                <td colSpan={3} className="muted" style={{ textAlign: 'right' }}>nothing logged</td>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Each week of the 12-week plan so far: muscle groups that got their sets, and the two food goals, on one line. */
export function PlanWeeksCard({ profile, targets, onUpdateProfile }: { profile: Profile; targets: Targets; onUpdateProfile: (changes: Partial<Profile>) => void }) {
  const today = localDate()
  const { exercises, exercisesOn } = useData()
  const { custom } = useCustomLifts()
  const library = useMemo(() => libraryFor(undefined, custom), [custom])
  const nutritionDay = useNutritionDay(targets.bmr, profile.refeedDate)
  const plan = usePlanStatus(profile.goalPlan, targets.bmr)
  const weeks = useMemo(() => {
    if (!plan) return []
    return plan.weeks
      .filter((w) => w.state !== 'ahead')
      .map((w) => {
        const start = shiftDay(w.end, -6)
        // Lifting counts today's sets; food only finished days.
        const lifting = weekCoverage(exercises, library, w.end < today ? w.end : today, start, profile.weightKg)
        const foodDays: NutritionDay[] = []
        // Finished days, plus today once its protein is already met (its deficit waits until the day is over).
        for (let d = start; d <= w.end && d <= today; d = shiftDay(d, 1)) foodDays.push(d === today ? { ...nutritionDay(d), today: true } : nutritionDay(d))
        const food = foodRows(foodDays, targets.proteinG)
        const liftMarked = (profile.liftDoneWeeks ?? []).includes(w.week)
        const groupsMet = liftMarked ? lifting.length : lifting.filter((g) => g.sets >= g.target).length
        const foodMet = food.filter((r) => r.met).length
        return { week: w.week, start, end: w.end, now: w.state === 'now', lifting, liftMarked, groupsMet, food, foodMet, lift: liftLight(lifting, liftMarked), eat: foodLight(food) }
      })
      .reverse()
  }, [plan, exercises, library, today, nutritionDay, profile.weightKg, profile.liftDoneWeeks, targets.proteinG])
  const [open, setOpen] = useState<number | null>(null)
  const [more, setMore] = useState<{ lift: boolean; food: boolean }>({ lift: false, food: true })
  if (!weeks.length) return null
  return (
    <section className="card">
      <div className="page-header" style={{ marginBottom: 8 }}>
        <h2>12-week plan, week by week</h2>
      </div>
      <div className="past-weeks">
        {weeks.map((w) => {
          return (
            <div key={w.week}>
              <button
                type="button"
                className={`past-week ${VERDICT_CLS[weekMark(w)]}`}
                aria-expanded={open === w.week}
                onClick={() => setOpen(open === w.week ? null : w.week)}
              >
                <span
                  className="past-mark"
                  aria-label={`Week ${w.week}: ${MARK[weekMark(w)].word}`}
                  style={weekMark(w) === 'progress' ? { background: 'var(--border)', color: 'var(--text)' } : undefined}
                >
                  {MARK[weekMark(w)].mark}
                </span>
                <span>
                  Week {w.week} · {range(w.start, w.end)}
                  {w.now && <span className="muted small" style={{ display: 'block' }}>in progress</span>}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Dumbbell />
                  <Mark light={live(w.lift, w.now)} label="Lifting" />
                  <span style={{ width: 6 }} />
                  <Strawberry />
                  <Mark light={w.now ? 'progress' : w.eat} label="Food" />
                </span>
              </button>
              {open === w.week && (
                <div className="past-week-detail">
                  <div className="section-label" style={{ marginTop: 0 }}>
                    Lifting: sets per muscle group{w.liftMarked ? ' (you marked it done)' : ''}
                  </div>
                  <WeeklySetsBars coverage={w.lifting} />
                  <button type="button" className="link-btn small" aria-expanded={more.lift} onClick={() => setMore({ ...more, lift: !more.lift })}>
                    {more.lift ? 'Hide the workouts ▴' : 'See the workouts ▾'}
                  </button>
                  {more.lift && <WeekWorkouts days={daysOf(w.start, w.end, today)} exercisesOn={exercisesOn} />}
                  <button
                    type="button"
                    className="link-btn small"
                    onClick={() => {
                      const marked = profile.liftDoneWeeks ?? []
                      onUpdateProfile({ liftDoneWeeks: w.liftMarked ? marked.filter((n) => n !== w.week) : [...marked, w.week] })
                    }}
                  >
                    {w.liftMarked ? 'Undo: count lifting from the sets again' : 'Mark lifting done for this week'}
                  </button>
                  <div className="section-label">Food: daily averages</div>
                  {w.food.some((r) => r.days) ? <FoodBars rows={w.food} /> : <p className="muted small" style={{ margin: 0 }}>No finished days with food logged yet.</p>}
                  {more.food && (
                    <>
                      <div className="section-label">Each day: calories, protein and deficit</div>
                      <WeekDays days={daysOf(w.start, w.end, today)} nutritionDay={nutritionDay} proteinG={targets.proteinG} />
                    </>
                  )}
                  <button type="button" className="link-btn small" aria-expanded={more.food} onClick={() => setMore({ ...more, food: !more.food })}>
                    {more.food ? 'Hide each day ▴' : 'Show each day: calories and protein ▾'}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>
        Weeks run Monday to Sunday. Dumbbell: sets per muscle group, ✓ as soon as every group has its sets. Strawberry: average deficit 500+ kcal
        and protein at your daily target, judged once Sunday is finished. Today counts once it's over (its protein as soon as it's met). ✓ met · ◐ short by 10% or less · ✗ short by more · … in progress. The left mark
        is the week overall: ✓ both met, ✗ both missed, ◐ between. Tap a week for its bars, its workouts and each day's food.
      </p>
    </section>
  )
}
