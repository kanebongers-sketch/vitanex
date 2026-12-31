import type { Afwezigheid } from '@/lib/personeel/afwezig'
import { urenTekst, type DagNotitie, type UrenRegel } from '@/lib/personeel/rooster'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { MededelingWegKnop } from './RoosterActies'

// Kleine lijsten onder het rooster. Alleen voor de leiding: wie is er ziek of met
// verlof en de mededelingen. De ingeplande uren ziet ook het team van de club.

type Mensen = ReadonlyMap<string, Medewerker>

export function AfwezigLijst({ lijst, mensen }: { lijst: readonly Afwezigheid[]; mensen: Mensen }) {
  if (lijst.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="pa-afwezig-kop">
      <div className="ptd-sectiekop"><h2 id="pa-afwezig-kop">Ziek of verlof</h2><span>deze week</span></div>
      <ul className="pa-mensen pa-mensen--klein">
        {lijst.map((a) => (
          <li key={a.id} className={`pa-mens pa-kleur-${mensen.get(a.medewerkerId)?.kleur ?? 'zand'}`}>
            <span className="pa-mens-stip" aria-hidden />
            <div className="pa-mens-tekst">
              <strong>{mensen.get(a.medewerkerId)?.naam ?? 'Onbekend'}</strong>
              <span>{a.soort === 'ziek' ? 'Ziek' : 'Verlof'}, {a.tot === a.van ? dagDatum(a.van) : `vanaf ${dagDatum(a.van)}${a.tot ? ` tot en met ${dagDatum(a.tot)}` : ', nog niet beter gemeld'}`}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function MededelingenLijst({ notities }: { notities: readonly DagNotitie[] }) {
  if (notities.length === 0) return null
  return (
    <>
      <h3 className="pa-tussenkop">Mededelingen deze week</h3>
      <ul className="pa-mensen pa-mensen--klein">
        {notities.map((n) => (
          <li key={n.id} className="pa-mens">
            <div className="pa-mens-tekst">
              <strong>{n.soort === 'geen_afspraken' && n.tekst !== 'Geen afspraken' ? `Geen afspraken: ${n.tekst}` : n.tekst}</strong>
              <span>{dagDatum(n.datum)}, {n.van && n.tot ? `${n.van} tot ${n.tot}` : 'hele dag'}</span>
            </div>
            <MededelingWegKnop id={n.id} />
          </li>
        ))}
      </ul>
    </>
  )
}

export function UrenLijst({ uren, mensen }: { uren: readonly UrenRegel[]; mensen: Mensen }) {
  if (uren.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="pa-uren-kop">
      <div className="ptd-sectiekop"><h2 id="pa-uren-kop">Uren ingepland</h2><span>per medewerker, zonder ziek en verlof</span></div>
      <ul className="ptd-lijst">
        {uren.map((u) => (
          <li key={u.medewerkerId} className="ptd-rij pa-urenrij">
            <strong>{mensen.get(u.medewerkerId)?.naam ?? 'Onbekend'}</strong>
            <span className="ptd-meta">{u.diensten} {u.diensten === 1 ? 'dienst' : 'diensten'}</span>
            <span className="pa-uren">{urenTekst(u.minuten)} uur</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
