'use client'

// Een score van 1 tot 10 in een tik, of leeg laten (niet beoordeeld). Een echte
// radiogroep: pijltjes werken, en de gekozen score is ook zonder kleur te zien.

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

export function ScoreKiezer({ naam, label, waarde, onKies }: { naam: string; label: string; waarde: number | null; onKies: (s: number | null) => void }) {
  return (
    <div className="ccx-scores" role="radiogroup" aria-label={label}>
      {SCORES.map((s) => (
        <label key={s} className="ccx-score" data-laag={s <= 5 || undefined}>
          <input type="radio" name={naam} value={s} checked={waarde === s} onChange={() => onKies(s)} />
          <span>{s}</span>
        </label>
      ))}
      <button type="button" className="ccx-wis" onClick={() => onKies(null)} disabled={waarde === null} aria-label={`${label}: niet beoordeeld`}>
        n.v.t.
      </button>
    </div>
  )
}
