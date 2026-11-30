import { useMemo } from 'react'
import { useData } from '../lib/data'
import { libraryFor, useCustomLifts } from '../lib/library'
import { localDate } from '../lib/targets'
import { shiftDay } from '../lib/goalPlan'
import { weekCoverage, weekStart, type GroupWeek } from '../lib/training'

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** Bars of effective sets per muscle group against the weekly sets that keep (and build) muscle; green once met. */
export function WeeklySetsBars({ coverage }: { coverage: GroupWeek[] }) {
  return (
    <div className="coach-sets">
      {coverage.map((g) => {
        const met = g.sets >= g.target
        return (
          <div key={g.group}>
            <span>{g.group}</span>
            <span className="coach-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, (g.sets / g.target) * 100)}%`, background: met ? 'var(--accent)' : 'var(--protein)' }} />
            </span>
            <span className={`muted small ${met ? 'set-met' : ''}`}>
              {g.sets}/{g.target}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** Today's card: sets per muscle group this Monday–Sunday week, and a link to what to train. */
export function WeeklySetsCard({ day, onOpenCoach, weightKg }: { day: string; onOpenCoach: () => void; weightKg?: number }) {
  const { exercises } = useData()
  const { custom } = useCustomLifts()
  const library = useMemo(() => libraryFor(undefined, custom), [custom])
  const monday = weekStart(day)
  const coverage = useMemo(() => weekCoverage(exercises, library, day, monday, weightKg), [exercises, library, day, monday, weightKg])
  const short = coverage.filter((g) => g.sets < g.target).length
  const isThisWeek = monday === weekStart(localDate())
  return (
    <section className="card">
      <div className="page-header" style={{ marginBottom: 8 }}>
        <h2>Effective sets, {isThisWeek ? 'this week' : `week of ${fmt(monday)}`}</h2>
        <span className={`badge ${short ? '' : 'ok'}`}>{short ? `${short} group${short === 1 ? '' : 's'} short` : '✓ Week complete'}</span>
      </div>
      <WeeklySetsBars coverage={coverage} />
      <p className="muted small" style={{ marginBottom: 0 }}>
        Monday to Sunday, {fmt(monday)} – {fmt(shiftDay(monday, 6))}. Starts again from 0 on Monday.{' '}
        {short > 0 && (
          <button type="button" className="link-btn" onClick={onOpenCoach}>
            Exercises to fill them ›
          </button>
        )}
      </p>
    </section>
  )
}
