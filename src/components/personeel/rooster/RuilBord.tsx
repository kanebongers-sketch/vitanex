import type { ReactNode } from 'react'
import type { Medewerker, UrenDienst } from '@/lib/personeel/rooster-opslag'
import type { RuilMetDienst } from '@/lib/personeel/ruil-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { AanbiedKnop, BeslisKnoppen, IntrekKnop, OverneemKnop } from './RuilActies'

// Ruilen. Trainer: eigen diensten aanbieden en die van collega's overnemen.
// Leiding: de lopende ruilen van de club, met goedkeuren en afwijzen.

type Mensen = ReadonlyMap<string, Medewerker>
const naamVan = (mensen: Mensen, id: string | null) => (id ? (mensen.get(id)?.naam ?? 'Onbekend') : 'Onbekend')

function Regel({ d, sub, opmerking, acties }: { d: UrenDienst; sub: string; opmerking?: string | null; acties?: ReactNode }) {
  return (
    <li className="pa-mens">
      <div className="pa-mens-tekst">
        <strong>{dagDatum(d.datum)}, {d.begin} tot {d.eind}</strong>
        <span>{VESTIGING_LABEL[d.vestiging]} · {sub}</span>
        {opmerking ? <small>{opmerking}</small> : null}
      </div>
      {acties}
    </li>
  )
}

export function RuilenTrainer({ jij, eigen, ruilen, mensen }: { jij: string; eigen: readonly UrenDienst[]; ruilen: readonly RuilMetDienst[]; mensen: Mensen }) {
  const mijn = ruilen.filter((r) => r.van === jij)
  const vrij = eigen.filter((d) => !mijn.some((r) => r.dienstId === d.id))
  const collegas = ruilen.filter((r) => r.van !== jij && (r.status === 'open' || r.naar === jij))
  return (
    <section className="ptd-sectie" aria-labelledby="pa-ruil-kop">
      <div className="ptd-sectiekop"><h2 id="pa-ruil-kop">Ruilen</h2><span>je clubmanager keurt elke ruil goed</span></div>
      <h3 className="pa-tussenkop">Aangeboden door collega&apos;s</h3>
      {collegas.length === 0 ? <p className="ptd-hint">Niemand biedt nu een dienst aan.</p> : (
        <ul className="pa-mensen pa-mensen--klein">
          {collegas.map((r) => (
            <Regel key={r.id} d={r.dienst} opmerking={r.opmerking} sub={r.naar === jij ? `jij neemt over van ${naamVan(mensen, r.van)}, wacht op akkoord` : `van ${naamVan(mensen, r.van)}`}
              acties={r.naar === jij ? undefined : <OverneemKnop id={r.id} medewerkerId={jij} />} />
          ))}
        </ul>
      )}
      <h3 className="pa-tussenkop">Jouw diensten</h3>
      {mijn.length + vrij.length === 0 ? <p className="ptd-hint">Je hebt deze week geen komende diensten om te ruilen. Kies een andere week.</p> : (
        <ul className="pa-mensen pa-mensen--klein">
          {mijn.map((r) => (
            <Regel key={r.id} d={r.dienst} opmerking={r.opmerking} acties={<IntrekKnop id={r.id} />}
              sub={r.status === 'overgenomen' ? `${naamVan(mensen, r.naar)} wil hem overnemen, wacht op akkoord` : 'aangeboden, nog niemand'} />
          ))}
          {vrij.map((d) => <Regel key={d.id} d={d} sub="ingepland" acties={<AanbiedKnop dienstId={d.id} medewerkerId={jij} />} />)}
        </ul>
      )}
    </section>
  )
}

export function RuilenLeiding({ ruilen, mensen }: { ruilen: readonly RuilMetDienst[]; mensen: Mensen }) {
  const klaar = ruilen.filter((r) => r.status === 'overgenomen').length
  return (
    <section className="ptd-sectie" aria-labelledby="pa-ruil-kop">
      <div className="ptd-sectiekop"><h2 id="pa-ruil-kop">Ruilen</h2><span>{klaar > 0 ? `${klaar} wacht op jouw akkoord` : 'alle komende weken'}</span></div>
      {ruilen.length === 0 ? <p className="ptd-hint">Geen lopende ruilen. Biedt een trainer een dienst aan, dan staat die hier.</p> : (
        <ul className="pa-mensen pa-mensen--klein">
          {ruilen.map((r) => (
            <Regel key={r.id} d={r.dienst} opmerking={r.opmerking} acties={<BeslisKnoppen id={r.id} overgenomen={r.status === 'overgenomen'} />}
              sub={r.status === 'overgenomen' ? `van ${naamVan(mensen, r.van)} naar ${naamVan(mensen, r.naar)}` : `${naamVan(mensen, r.van)} zoekt iemand`} />
          ))}
        </ul>
      )}
    </section>
  )
}
