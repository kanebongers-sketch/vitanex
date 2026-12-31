import { Mail, MapPin, Phone } from 'lucide-react'
import { dagLang, klok } from '@/lib/personeel/taken-weergave'
import { nlDelen } from '@/lib/personeel/tijd'
import { webUrl, type Clubpagina, type Uitleg, type Websleutel } from '@/lib/personeel/webinfo'
import './clubinfo.css'

// Wat er op fitfactory.nl over de club staat, om aan de balie snel een vraag te
// beantwoorden: tijden, abonnementen, voorzieningen en veelgestelde vragen.

function Tijden({ titel, regels }: { titel: string; regels: readonly string[] }) {
  if (regels.length === 0) return null
  return <div><h3>{titel}</h3><ul className="pa-info-regels">{regels.map((r) => <li key={r}>{r}</li>)}</ul></div>
}

export function ClubGegevens({ info }: { info: Clubpagina }) {
  return (
    <section className="pa-paneel" aria-labelledby="pa-info-tijden">
      <h2 id="pa-info-tijden">Open en bemand</h2>
      <div className="pa-info-twee">
        <Tijden titel="Open" regels={info.open} />
        <Tijden titel="Bemand met trainers" regels={info.bemand} />
      </div>
      {info.opmerkingen.map((o) => <p key={o} className="ptd-hint">{o}</p>)}
      <ul className="pa-info-contact">
        <li><MapPin aria-hidden size={18} />{info.adres}</li>
        <li><Phone aria-hidden size={18} /><a href={`tel:${info.telefoon.replace(/\D/g, '')}`}>{info.telefoon}</a></li>
        <li><Mail aria-hidden size={18} /><a href={`mailto:${info.email}`}>{info.email}</a></li>
      </ul>
    </section>
  )
}

export function Abonnementen({ info }: { info: Clubpagina }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-info-abo">
      <div className="ptd-sectiekop"><h2 id="pa-info-abo">Abonnementen</h2><span>prijzen per week, zoals op de website</span></div>
      <ul className="pa-info-abos">
        {info.programmas.map((p) => (
          <li key={p.naam} className="pa-paneel">
            <h3>{p.naam}{p.gekozen ? <small>meest gekozen</small> : null}</h3>
            <p className="pa-groot">{p.prijs} <small>per week</small></p>
            {p.extra ? <p className="pa-info-extra">{p.extra}</p> : null}
            {p.actie ? <p className="pa-info-actie">{p.actie}</p> : null}
            <ul className="pa-info-punten">{p.punten.map((x) => <li key={x}>{x}</li>)}</ul>
          </li>
        ))}
      </ul>
      {info.programmaNoot ? <p className="ptd-hint">* {info.programmaNoot}</p> : null}
    </section>
  )
}

export function Voorzieningen({ info }: { info: Clubpagina }) {
  return (
    <section className="pa-paneel" aria-labelledby="pa-info-voor">
      <h2 id="pa-info-voor">Dit heeft de club</h2>
      <ul className="pa-info-voorzieningen">{info.voorzieningen.map((v) => <li key={v}>{v}</li>)}</ul>
    </section>
  )
}

/** Vragen of lessen die je openklapt. */
export function UitlegLijst({ id, titel, kort, lijst }: { id: string; titel: string; kort: string; lijst: readonly Uitleg[] }) {
  if (lijst.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby={id}>
      <div className="ptd-sectiekop"><h2 id={id}>{titel}</h2><span>{kort}</span></div>
      <div className="pa-info-uitleg">
        {lijst.map((u) => (
          <details key={u.titel}>
            <summary>{u.titel}</summary>
            {u.regels.map((r, i) => (r.startsWith('- ') ? <p key={i} className="pa-info-punt">{r.slice(2)}</p> : <p key={i}>{r}</p>))}
          </details>
        ))}
      </div>
    </section>
  )
}

export function WebBron({ sleutel, op, vandaag }: { sleutel: Websleutel; op: string | null; vandaag: string }) {
  const datum = op ? nlDelen(new Date(op)).datum : null
  return (
    <p className="ptd-hint">
      Komt vanzelf van <a className="ptd-tekstknop" href={webUrl(sleutel)} target="_blank" rel="noreferrer">fitfactory.nl</a>
      {op && datum ? `, laatst opgehaald ${datum === vandaag ? 'vandaag' : dagLang(datum)} om ${klok(op)}.` : '.'}
      {' '}Klopt er iets niet, dan moet het op de website aangepast worden.
    </p>
  )
}
