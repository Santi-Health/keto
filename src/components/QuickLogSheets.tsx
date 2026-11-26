import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { shiftDay } from '../lib/goalPlan'
import { addNutrients } from '../lib/nutrients'
import { CARB_LEVELS, MIN_PER_SET, QUICK_DAY_PROTEIN_G, QUICK_GROUPS, quickDayEntry, quickDayNutrients, quickSetsSession, type CarbLevel } from '../lib/quickLog'
import { localDate } from '../lib/targets'
import { deviceTz } from '../lib/time'
import { Sheet } from './Sheet'

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const dayLabel = (d: string, today: string) =>
  d === today ? 'Today' : d === shiftDay(today, -1) ? 'Yesterday' : new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** Today, yesterday, or any earlier day (for catching up after a trip). */
function DayPicker({ day, today, onChange }: { day: string; today: string; onChange: (d: string) => void }) {
  return (
    <div className="field">
      <span className="label">Day</span>
      <div className="chips" style={{ alignItems: 'center' }}>
        {[today, shiftDay(today, -1)].map((d) => (
          <button key={d} type="button" className={`chip-btn ${day === d ? 'on' : ''}`} aria-pressed={day === d} onClick={() => onChange(d)}>
            {dayLabel(d, today)}
          </button>
        ))}
        <input type="date" aria-label="Another day" value={day} max={today} onChange={(e) => e.target.value && onChange(e.target.value)} style={{ width: 'auto' }} />
      </div>
    </div>
  )
}

/** A whole day's food from approximate calories and how carb-heavy it was; protein is taken as 150 g. */
export function QuickDaySheet({ onClose }: { onClose: () => void }) {
  const { logsOn, updateLog } = useData()
  const today = localDate()
  const [day, setDay] = useState(today)
  const [kcalText, setKcalText] = useState('')
  const [level, setLevel] = useState<CarbLevel>('moderate')
  const kcal = Number(kcalText)
  const logged = useMemo(() => {
    const logs = logsOn(day).filter((l) => !l.meta.quickDay)
    return logs.length ? addNutrients(logs.map((l) => l.nutrients)) : null
  }, [logsOn, day])
  const earlierQuick = logsOn(day).filter((l) => l.meta.quickDay)
  const n = kcal > 0 ? quickDayNutrients(kcal, level, logged ?? {}) : null
  const valid = kcal > 0 && (!logged || kcal > logged.kcal)

  const save = () => {
    if (!valid) return
    updateLog(quickDayEntry({ day, today, totalKcal: kcal, level, logged: logged ?? {}, tz: deviceTz() }))
    onClose()
  }

  return (
    <Sheet title="Quick day" subtitle="Rough calories for the day, for vacation or busy days. Protein is taken as 150 g." onClose={onClose}>
      <DayPicker day={day} today={today} onChange={setDay} />
      <div className="field">
        <label htmlFor="qd-kcal">About how many calories, the whole day?</label>
        <input id="qd-kcal" type="number" inputMode="numeric" min={0} step={100} placeholder="e.g. 2500" value={kcalText} onChange={(e) => setKcalText(e.target.value)} />
        <div className="chips" style={{ marginTop: 6 }}>
          {[1500, 2000, 2500, 3000, 3500, 4000].map((k) => (
            <button key={k} type="button" className={`chip-btn ${kcal === k ? 'on' : ''}`} aria-pressed={kcal === k} onClick={() => setKcalText(String(k))}>
              {fmt(k)}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Carbs</span>
        <div className="chips">
          {CARB_LEVELS.map((l) => (
            <button key={l.value} type="button" className={`chip-btn ${level === l.value ? 'on' : ''}`} aria-pressed={level === l.value} onClick={() => setLevel(l.value)}>
              {l.label}
            </button>
          ))}
        </div>
        <div className="hint">{CARB_LEVELS.find((l) => l.value === level)!.hint}</div>
      </div>
      {logged && (
        <p className="muted small">
          Already logged {dayLabel(day, today).toLowerCase()}: {fmt(logged.kcal)} kcal. This entry adds only the rest, so the day totals what you enter.
          {kcal > 0 && kcal <= logged.kcal ? ' Enter more than that.' : ''}
        </p>
      )}
      {earlierQuick.length > 0 && <p className="notice small">There's already a quick day entry for this day; this adds another. Delete the old one in Log if this replaces it.</p>}
      {n && valid && (
        <p className="small">
          Saves <b>{fmt(n.kcal)} kcal</b>: {n.protein} g protein (of {QUICK_DAY_PROTEIN_G}), {n.netCarbs} g net carbs, {n.fat} g fat. Marked as an estimate.
        </p>
      )}
      <div className="row">
        <button type="button" className="btn" disabled={!valid} onClick={save}>
          Save quick day
        </button>
      </div>
    </Sheet>
  )
}

/** A workout as sets per muscle group, each counted in full; no weights or reps. */
export function QuickSetsSheet({ onClose }: { onClose: () => void }) {
  const { saveExercise } = useData()
  const today = localDate()
  const [day, setDay] = useState(today)
  const [sets, setSets] = useState<Record<string, number>>({})
  const [minText, setMinText] = useState('')
  const total = Object.values(sets).reduce((a, b) => a + b, 0)
  // From the latest count, so quick taps all register.
  const change = (g: string, by: number) => setSets((prev) => ({ ...prev, [g]: Math.max(0, Math.min(20, (prev[g] ?? 0) + by)) }))

  const save = () => {
    const s = quickSetsSession({ day, today, sets, minutes: Number(minText) || undefined, tz: deviceTz() })
    if (!s) return
    saveExercise(s)
    onClose()
  }

  return (
    <Sheet title="Quick sets" subtitle="How many hard sets each muscle group got. Each counts in full toward the week." onClose={onClose}>
      <DayPicker day={day} today={today} onChange={setDay} />
      <div className="field">
        {QUICK_GROUPS.map((g) => (
          <div key={g} className="row" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '4px 0' }}>
            <span>{g}</span>
            <span className="row" style={{ alignItems: 'center', gap: 6 }}>
              <button type="button" className="icon-btn" aria-label={`One set less for ${g}`} disabled={!sets[g]} onClick={() => change(g, -1)}>
                −
              </button>
              <b style={{ minWidth: '1.6em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{sets[g] ?? 0}</b>
              <button type="button" className="icon-btn" aria-label={`One set more for ${g}`} onClick={() => change(g, 1)}>
                +
              </button>
              <button type="button" className="chip-btn" aria-label={`Add 3 sets for ${g}`} onClick={() => change(g, 3)}>
                +3
              </button>
            </span>
          </div>
        ))}
      </div>
      <div className="field">
        <label htmlFor="qs-min">Minutes (optional)</label>
        <input id="qs-min" type="number" inputMode="numeric" min={1} placeholder={total ? `about ${total * MIN_PER_SET}` : 'about 3 a set'} value={minText} onChange={(e) => setMinText(e.target.value)} />
        <div className="hint">Calories come from Fitbit's recording of the workout once it syncs.</div>
      </div>
      <div className="row">
        <button type="button" className="btn" disabled={!total} onClick={save}>
          {total ? `Save ${total} set${total === 1 ? '' : 's'}` : 'Pick some sets'}
        </button>
      </div>
    </Sheet>
  )
}
