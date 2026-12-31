import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { takenVanVandaag, tellerStanden } from '@/lib/personeel/taken'
import { weekScore } from '@/lib/personeel/taken-overzicht'
import { haalAfvinkingen, haalTaken } from '@/lib/personeel/taken-opslag'
import { dagenVanWeek, maandagVan } from '@/lib/personeel/tijd'
import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// Voor de regiomanager: per vestiging hoeveel van wat er deze week moest
// (tot en met gisteren) gedaan is, en hoeveel er vandaag nog moet.

export async function RegioTaken({ admin, userId, vandaag, href }: { admin: SupabaseClient; userId: string; vandaag: string; href: (v: Vestiging) => string }) {
  const week = dagenVanWeek(maandagVan(vandaag))
  const taken = await haalTaken(admin, userId, null)
  const vinkjes = taken ? await haalAfvinkingen(admin, userId, taken, week[0], week[6]) : null
  if (!taken || !vinkjes) return <Foutmelding bericht="De taken konden niet geladen worden. Vernieuw de pagina." />
  return (
    <ul className="pa-kaarten pa-kaarten--klein">
      {VESTIGINGEN.map((v) => {
        const hier = taken.filter((t) => t.vestiging === v)
        const score = weekScore(hier, vinkjes, week, vandaag)
        const { dagelijks, poets } = tellerStanden(takenVanVandaag(hier, vinkjes, week, vandaag))
        return (
          <li key={v}>
            <Link href={href(v)} className="pa-kaart">
              <strong>{VESTIGING_LABEL[v]}</strong>
              {hier.length === 0 ? (
                <small className="pa-status-open">Nog geen taken</small>
              ) : (
                <>
                  <span className={score !== null && score < 0.8 ? 'pa-status-open' : undefined}>
                    {score === null ? 'Deze week nog niets te tellen' : `${Math.round(score * 100)}% gedaan deze week`}
                  </span>
                  <small>Vandaag nog {dagelijks.totaal - dagelijks.af} dagelijks, {poets.totaal - poets.af} poets</small>
                </>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
