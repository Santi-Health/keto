import { useMemo, useState } from 'react'
import { FoodForm } from '../components/FoodForm'
import { checkFoods, type CheckedFood } from '../lib/foodCheck'
import { useData } from '../lib/data'
import type { Food } from '../lib/foods'
import { SECTIONS, sectionsOf, shortName, type FoodSection } from '../lib/quickFoods'

type Filter = 'look' | 'all' | FoodSection | 'none'

const fmt1 = (n: number | undefined) => (n == null ? '0' : n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10))
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** "1 ramekin (150 g)", "2 × 1 serving (140 g)", "28 g": units like "1 serving (1 packet (70 g))" lose their own grams. */
function portionText(s: CheckedFood['serving']): string {
  if (s.unit === 'g') return `${fmt1(s.amount)} g`
  const unit = s.unit.replace(/\s*\(.*\)\s*$/, '')
  const count = /^\d/.test(unit) ? (s.amount === 1 ? '' : `${fmt1(s.amount)} × `) : `${fmt1(s.amount)} `
  return `${count}${unit} (${Math.round(s.grams)} g)`
}

/** Every saved food, per the portion you log, with anything that doesn't add up flagged; tap to edit, one tap to file it. */
export function MyFoods({ onBack }: { onBack: () => void }) {
  const { foods, logs, updateFood } = useData()
  const [filter, setFilter] = useState<Filter>('look')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Food | null>(null)
  const checked = useMemo(() => checkFoods(foods, logs), [foods, logs])
  const toLook = checked.filter((c) => c.open.length).length
  const counts = useMemo(() => {
    const c: Record<string, number> = { none: 0 }
    for (const x of checked) {
      const s = sectionsOf(x.food)
      if (!s.length) c.none++
      for (const k of s) c[k] = (c[k] ?? 0) + 1
    }
    return c
  }, [checked])

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return checked
      .filter((c) => {
        const s = sectionsOf(c.food)
        if (filter === 'look' && !c.open.length) return false
        if (filter === 'none' && s.length) return false
        if (filter !== 'look' && filter !== 'all' && filter !== 'none' && !s.includes(filter)) return false
        const hay = `${shortName(c.food)} ${c.food.name} ${c.food.brand ?? ''}`.toLowerCase()
        return words.every((w) => hay.includes(w))
      })
      .sort((a, b) => b.open.length - a.open.length || b.uses - a.uses || shortName(a.food).localeCompare(shortName(b.food)))
  }, [checked, filter, q])

  const save = (f: Food, meta: Food['meta']) => updateFood({ ...f, meta, updated_at: new Date().toISOString() })
  const toggleSection = (f: Food, key: FoodSection) => {
    const now = sectionsOf(f)
    save(f, { ...f.meta, sections: now.includes(key) ? now.filter((k) => k !== key) : [...now, key], group: undefined })
  }
  const looksRight = (c: CheckedFood) => save(c.food, { ...c.food.meta, checkOk: [...new Set([...(c.food.meta.checkOk ?? []), ...c.open.map((x) => x.code)])] })

  const chip = (key: Filter, label: string, n?: number) => (
    <button key={key} type="button" className={`chip-btn ${filter === key ? 'on' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
      {label}
      {n != null ? ` (${n})` : ''}
    </button>
  )

  return (
    <>
      <header className="page-header">
        <div>
          <button type="button" className="link-btn small" onClick={onBack}>
            ‹ Settings
          </button>
          <h1>My foods</h1>
          <div className="muted small">Numbers for the portion you usually log. Tap a name to edit; tap a section to put it there or take it out.</div>
        </div>
      </header>

      <section className="card">
        <input type="search" placeholder="Search your foods" aria-label="Search your foods" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" style={{ marginTop: 8 }}>
          {chip('look', 'Needs a look', toLook)}
          {chip('all', 'All', checked.length)}
          {SECTIONS.map((s) => chip(s.key, s.title, counts[s.key] ?? 0))}
          {chip('none', 'No section', counts.none)}
        </div>
      </section>

      {filter === 'look' && !toLook && (
        <section className="card">
          <p className="muted" style={{ margin: 0 }}>
            Everything adds up. Pick All or a section to browse.
          </p>
        </section>
      )}

      {shown.map((c) => {
        const f = c.food
        const s = c.serving
        const display = shortName(f)
        const full = `${f.name}${f.brand ? ` (${f.brand})` : ''}`
        const mine = sectionsOf(f)
        return (
          <section key={f.id} className="card" style={{ padding: '12px 14px' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <button type="button" className="link-btn" style={{ fontWeight: 600, textAlign: 'left', fontSize: '1rem' }} onClick={() => setEditing(f)}>
                {display}
              </button>
              <span className="muted small" style={{ whiteSpace: 'nowrap' }}>
                {c.uses ? `${c.uses}× · ${shortDay(c.lastDay!)}` : 'never logged'}
              </span>
            </div>
            {full.toLowerCase() !== display.toLowerCase() && <div className="muted small">{full}</div>}
            <div className="small" style={{ marginTop: 4 }}>
              {portionText(s)}: <b>{Math.round(s.n.kcal ?? 0)} kcal</b> · P {fmt1(s.n.protein)} · F {fmt1(s.n.fat)} · net {fmt1(s.n.netCarbs)}
              {f.fields_estimated.length || f.source === 'ai_estimate' ? <span className="muted"> · estimated</span> : null}
            </div>
            {c.open.map((x) => (
              <p key={x.code} className="notice small" style={{ margin: '6px 0 0' }}>
                {x.text}
              </p>
            ))}
            {c.open.length > 0 && (
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <button type="button" className="btn secondary" onClick={() => setEditing(f)}>
                  Fix it
                </button>
                <button type="button" className="btn secondary" onClick={() => looksRight(c)}>
                  Looks right
                </button>
              </div>
            )}
            <div className="chips" style={{ marginTop: 8 }} role="group" aria-label={`Sections for ${display}`}>
              {SECTIONS.map((sec) => (
                <button key={sec.key} type="button" className={`chip-btn ${mine.includes(sec.key) ? 'on' : ''}`} aria-pressed={mine.includes(sec.key)} onClick={() => toggleSection(f, sec.key)}>
                  {sec.title}
                </button>
              ))}
            </div>
          </section>
        )
      })}

      {editing && <FoodForm food={editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
    </>
  )
}
