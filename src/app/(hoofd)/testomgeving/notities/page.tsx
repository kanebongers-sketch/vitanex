import Link from 'next/link'
import type { Metadata } from 'next'
import { Pin, StickyNote } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { zichtbarePlekken } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { PLEK_LABEL, magVerwijderen, sorteer, voorbeeld, zoek, type Notitie, type Plek } from '@/lib/personeel/notities'
import { haalNotities } from '@/lib/personeel/notities-opslag'
import { opMoment } from '@/lib/personeel/taken-weergave'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Verversen } from '@/components/personeel/Verversen'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { NotitieFormulier } from '@/components/personeel/notities/NotitieFormulier'
import { VastzetKnop } from '@/components/personeel/notities/VastzetKnop'
import { WegKnop } from '@/components/personeel/inrichten/WegKnop'

// /testomgeving/<club>/notities: een notitieboek per club (opdracht Kane 29-12-2026,
// "een evernote in elke club") en een voor
// personal training op /testomgeving/pt/notities. Zonder club: alle boeken.

export const metadata: Metadata = { title: 'Notities' }

const tekst = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

function Alineas({ inhoud }: { inhoud: string }) {
  return <div className="pa-protocol-tekst">{inhoud.split(/\n\s*\n/).map((a, i) => <p key={i}>{a}</p>)}</div>
}

/** Regio: alle notitieboeken met hoeveel erin staat en wat het laatst is bijgewerkt. */
function Boeken({ alles, plekken, href }: { alles: readonly Notitie[]; plekken: readonly Plek[]; href: (p: Plek) => string }) {
  return (
    <ul className="pa-kaarten">
      {plekken.map((p) => {
        const hier = alles.filter((n) => n.plek === p)
        const laatste = [...hier].sort((a, b) => b.bijgewerktOp.localeCompare(a.bijgewerktOp))[0]
        return (
          <li key={p}>
            <Link href={href(p)} className="pa-kaart">
              <strong>{PLEK_LABEL[p]}</strong>
              <span>{hier.length === 0 ? 'Nog geen notities' : `${hier.length} ${hier.length === 1 ? 'notitie' : 'notities'}`}</span>
              {laatste ? <small>Laatst: {laatste.titel}, {opMoment(laatste.bijgewerktOp)}</small> : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default async function TestNotities(props: PaginaProps) {
  const { toegang, laag, sessie, club, zoek: zoekParams } = await openPagina(props, 'notities')
  if (!zietOnderdeel(laag, 'notities')) return <GeenToegang toegang={toegang} onderdeel="notities" club={club} />
  // Elke club heeft een eigen boek: in een club haalt de database alleen dat boek op
  // (een personal trainer wisselt met het boek van PT).
  const mag = zichtbarePlekken(sessie)
  const plekken = club !== null && laag === 'regio' ? [club] : mag
  const alles = await haalNotities(createLifeosAdminClient(), lifeosUserId(), plekken)
  if (!alles) return <Schil toegang={toegang} actief="notities" club={club}><Foutmelding bericht="De notities konden niet geladen worden. Vernieuw de pagina." /></Schil>

  if (club === null) {
    return (
      <Schil toegang={toegang} actief="notities" club={null}>
        <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Notities">
          <p className="ff-hero-sub">{ONDERDEEL.notities.perLaag[laag]}</p>
        </FfHero>
        <Verversen />
        <Boeken alles={alles} plekken={plekken} href={(p) => appPad('notities', p)} />
      </Schil>
    )
  }

  const plek = club
  const pad = (p: Plek, vraag: Record<string, string> = {}) => appPad('notities', p, vraag)
  const vraag = tekst(zoekParams.q).slice(0, 100)
  const open = alles.find((n) => n.plek === plek && n.id === tekst(zoekParams.notitie)) ?? null
  const terug = pad(plek)
  const kop = (
    <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={open ? open.titel : `Notities ${PLEK_LABEL[plek]}`}>
      <p className="ff-hero-sub">{open ? PLEK_LABEL[open.plek] : ONDERDEEL.notities.kort}</p>
    </FfHero>
  )

  if (zoekParams.nieuw === '1' || (open && zoekParams.wijzig === '1')) {
    return <Schil toegang={toegang} actief="notities" club={club}>{kop}<NotitieFormulier key={open?.id ?? 'nieuw'} bestaand={open ?? undefined} plekken={[plek]} plek={plek} terug={open ? pad(plek, { notitie: open.id }) : terug} /></Schil>
  }

  if (open) {
    return (
      <Schil toegang={toegang} actief="notities" club={club}>
        {kop}
        <Verversen />
        <nav className="pa-rij" aria-label="Acties">
          <Link className="ptd-chip" href={pad(plek)}>Terug naar {PLEK_LABEL[open.plek]}</Link>
          <Link className="ptd-chip" href={pad(plek, { notitie: open.id, wijzig: '1' })}>Wijzigen</Link>
          <VastzetKnop id={open.id} vastgezet={open.vastgezet} />
        </nav>
        <article className="pa-paneel pa-protocol">
          <p className="ptd-meta">Bijgewerkt {opMoment(open.bijgewerktOp)}{open.door ? ` door ${open.door}` : ''}</p>
          {open.inhoud ? <Alineas inhoud={open.inhoud} /> : <p className="ptd-hint">Nog geen tekst.</p>}
        </article>
        {magVerwijderen(laag) ? <WegKnop onderdeel="notities" actie="weg" id={open.id} label="Notitie verwijderen" vraag={`"${open.titel}" verwijderen? Dit kan niet terug.`} /> : null}
      </Schil>
    )
  }

  const hier = sorteer(zoek(alles.filter((n) => n.plek === plek), vraag))
  return (
    <Schil toegang={toegang} actief="notities" club={club}>
      {kop}
      <Verversen />
      {plekken.length > 1 ? (
        <nav className="ptd-keuzes" aria-label="Notitieboek">
          {plekken.map((p) => (
            <Link key={p} className="ptd-chip" href={pad(p)} aria-current={p === plek ? 'true' : undefined}>
              {PLEK_LABEL[p]} <small>{alles.filter((n) => n.plek === p).length}</small>
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="pa-rij pa-notitie-balk">
        <form className="pa-zoek" role="search" action={appPad('notities', plek)}>
          <input className="ptd-invoer" type="search" name="q" defaultValue={vraag} placeholder={`Zoeken in ${PLEK_LABEL[plek]}`} aria-label="Zoeken in notities" />
          <button type="submit" className="ptd-knop">Zoeken</button>
        </form>
        <Link className="ptd-knop ptd-knop--primair" href={pad(plek, { nieuw: '1' })}>Nieuwe notitie</Link>
      </div>
      {hier.length === 0 ? (
        <section className="pa-leeg">
          <h2>{vraag ? 'Niets gevonden' : 'Nog geen notities'}</h2>
          <p>{vraag ? `Geen notitie met "${vraag}" in ${PLEK_LABEL[plek]}. Probeer een ander of korter woord.` : 'Zet hier wat iedereen in de club moet kunnen terugvinden: leveranciers, afspraken, overdracht. Begin met Nieuwe notitie.'}</p>
        </section>
      ) : (
        <ul className="pa-notities">
          {hier.map((n) => (
            <li key={n.id}>
              <Link className="pa-notitie" href={pad(plek, { notitie: n.id })}>
                <span className="pa-notitie-kop">
                  {n.vastgezet ? <Pin aria-label="Vastgezet" size={16} className="pa-status-open" /> : <StickyNote aria-hidden size={16} />}
                  <strong>{n.titel}</strong>
                </span>
                {n.inhoud ? <span className="pa-notitie-tekst">{voorbeeld(n.inhoud)}</span> : null}
                <small>{opMoment(n.bijgewerktOp)}{n.door ? ` · ${n.door}` : ''}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Schil>
  )
}
