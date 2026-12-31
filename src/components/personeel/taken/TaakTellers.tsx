import { TELLERS, TELLER_LABEL, type TellerStanden } from '@/lib/personeel/taken'

// De twee tellers van de dag (opdracht Kane 31-12-2026): dagelijkse taken en
// poetstaken, nooit bij elkaar opgeteld.

export function Voortgang({ af, totaal, wat }: { af: number; totaal: number; wat: string }) {
  return (
    <div className="pa-voortgang" role="img" aria-label={`${wat}: ${af} van ${totaal} af`}>
      <span style={{ transform: `scaleX(${totaal === 0 ? 0 : af / totaal})` }} />
    </div>
  )
}

export function TaakTellers({ standen, klein = false }: { standen: TellerStanden; klein?: boolean }) {
  return (
    <ul className={`pa-tellers${klein ? ' pa-tellers--klein' : ''}`}>
      {TELLERS.map((t) => {
        const { af, totaal } = standen[t]
        return (
          <li key={t} data-klaar={totaal > 0 && af === totaal ? '' : undefined}>
            <span>{TELLER_LABEL[t]}</span>
            <strong>{totaal === 0 ? 'geen' : <>{af} <small>van {totaal}</small></>}</strong>
            {totaal > 0 ? <Voortgang af={af} totaal={totaal} wat={TELLER_LABEL[t]} /> : null}
          </li>
        )
      })}
    </ul>
  )
}
