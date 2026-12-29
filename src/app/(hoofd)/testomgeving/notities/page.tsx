import Link from 'next/link'
import type { Metadata } from 'next'
import { Pin, StickyNote } from 'lucide-react'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, leesLaag, zietOnderdeel, type Laag } from '@/lib/personeel/lagen'
import { PLEK_LABEL, isPlek, magVerwijderen, plekkenVan, sorteer, voorbeeld, zoek, type Plek } from '@/lib/personeel/notities'
import { haalNotities } from '@/lib/personeel/notities-opslag'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import { klok, dagKort } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { NotitieFormulier } from '@/components/personeel/notities/NotitieFormulier'
import { VastzetKnop } from '@/components/personeel/notities/VastzetKnop'
import { WegKnop } from '@/components/personeel/inrichten/WegKnop'

// /testomgeving/notities: een notitieboek per club (opdracht Kane 29-12-2026,
// "een evernote in elke club") en een voor personal training.

export const metadata: Metadata = { title: 'Notities' }

const TESTLOCATIE: Vestiging = 'someren'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const tekst = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

function pad(laag: Laag, q: Record<string, string>): string {
  const p = new URLSearchParams(q)
  if (laag !== 'regio') p.set('als', laag)
  const s = p.toString()
  return `/testomgeving/notities${s ? `?${s}` : ''}`
}

function Alineas({ inhoud }: { inhoud: string }) {
  return <div className="pa-protocol-tekst">{inhoud.split(/\n\s*\n/).map((a, i) => <p key={i}>{a}</p>)}</div>
}

export default async function TestNotities({ searchParams }: Props) {
  await eisTestToegang()
  const zoekParams = await searchParams
  const laag = leesLaag(zoekParams.als)
  if (!zietOnderdeel(laag, 'notities')) return <GeenToegang laag={laag} onderdeel="notities" />
  const plekken = plekkenVan(laag, TESTLOCATIE)
  const gevraagd = tekst(zoekParams.plek)
  const plek: Plek = isPlek(gevraagd) && plekken.includes(gevraagd) ? gevraagd : plekken.includes(TESTLOCATIE) ? TESTLOCATIE : plekken[0]
  const alles = await haalNotities(createLifeosAdminClient(), lifeosUserId(), plekken)
  if (!alles) return <TestSchil laag={laag} actief="notities"><Foutmelding bericht="De notities konden niet geladen worden. Vernieuw de pagina." /></TestSchil>

  const vraag = tekst(zoekParams.q).slice(0, 100)
  const open = alles.find((n) => n.id === tekst(zoekParams.notitie)) ?? null
  const terug = pad(laag, { plek })
  const kop = (
    <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={open ? open.titel : `Notities ${PLEK_LABEL[plek]}`}>
      <p className="ff-hero-sub">{open ? PLEK_LABEL[open.plek] : ONDERDEEL.notities.perLaag[laag]}</p>
    </FfHero>
  )

  if (zoekParams.nieuw === '1' || (open && zoekParams.wijzig === '1')) {
    return <TestSchil laag={laag} actief="notities">{kop}<NotitieFormulier bestaand={open ?? undefined} plekken={plekken} plek={open?.plek ?? plek} terug={open ? pad(laag, { plek: open.plek, notitie: open.id }) : terug} /></TestSchil>
  }

  if (open) {
    return (
      <TestSchil laag={laag} actief="notities">
        {kop}
        <nav className="pa-rij" aria-label="Acties">
          <Link className="ptd-chip" href={pad(laag, { plek: open.plek })}>Terug naar {PLEK_LABEL[open.plek]}</Link>
          <Link className="ptd-chip" href={pad(laag, { plek: open.plek, notitie: open.id, wijzig: '1' })}>Wijzigen</Link>
          <VastzetKnop id={open.id} vastgezet={open.vastgezet} />
        </nav>
        <article className="pa-paneel pa-protocol">
          <p className="ptd-meta">Bijgewerkt {dagKort(open.bijgewerktOp.slice(0, 10))} {klok(open.bijgewerktOp)}{open.door ? ` door ${open.door}` : ''}</p>
          {open.inhoud ? <Alineas inhoud={open.inhoud} /> : <p className="ptd-hint">Nog geen tekst.</p>}
        </article>
        {magVerwijderen(laag) ? <WegKnop onderdeel="notities" actie="weg" id={open.id} label="Notitie verwijderen" vraag={`"${open.titel}" verwijderen? Dit kan niet terug.`} /> : null}
      </TestSchil>
    )
  }

  const hier = sorteer(zoek(alles.filter((n) => n.plek === plek), vraag))
  return (
    <TestSchil laag={laag} actief="notities">
      {kop}
      {plekken.length > 1 ? (
        <nav className="ptd-keuzes" aria-label="Notitieboek">
          {plekken.map((p) => (
            <Link key={p} className="ptd-chip" href={pad(laag, { plek: p })} aria-current={p === plek ? 'true' : undefined}>
              {PLEK_LABEL[p]} <small>{alles.filter((n) => n.plek === p).length}</small>
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="pa-rij pa-notitie-balk">
        <form className="pa-zoek" role="search" action="/testomgeving/notities">
          <input type="hidden" name="plek" value={plek} />
          {laag !== 'regio' ? <input type="hidden" name="als" value={laag} /> : null}
          <input className="ptd-invoer" type="search" name="q" defaultValue={vraag} placeholder={`Zoeken in ${PLEK_LABEL[plek]}`} aria-label="Zoeken in notities" />
        </form>
        <Link className="ptd-knop ptd-knop--primair" href={pad(laag, { plek, nieuw: '1' })}>Nieuwe notitie</Link>
      </div>
      {hier.length === 0 ? (
        <section className="pa-leeg">
          <h2>{vraag ? 'Niets gevonden' : 'Nog geen notities'}</h2>
          <p>{vraag ? `Geen notitie met "${vraag}" in ${PLEK_LABEL[plek]}.` : 'Zet hier wat iedereen in de club moet kunnen terugvinden: codes, leveranciers, afspraken, overdracht.'}</p>
        </section>
      ) : (
        <ul className="pa-notities">
          {hier.map((n) => (
            <li key={n.id}>
              <Link className="pa-notitie" href={pad(laag, { plek, notitie: n.id })}>
                <span className="pa-notitie-kop">
                  {n.vastgezet ? <Pin aria-label="Vastgezet" size={16} className="pa-status-open" /> : <StickyNote aria-hidden size={16} />}
                  <strong>{n.titel}</strong>
                </span>
                {n.inhoud ? <span className="pa-notitie-tekst">{voorbeeld(n.inhoud)}</span> : null}
                <small>{dagKort(n.bijgewerktOp.slice(0, 10))}{n.door ? ` · ${n.door}` : ''}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </TestSchil>
  )
}
