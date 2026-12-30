import Link from 'next/link'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Pin, StickyNote } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { zichtbarePlekken } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { PLEK_LABEL, magVerwijderen, sorteer, voorbeeld, zoek, type Notitie, type Plek } from '@/lib/personeel/notities'
import { haalNotities } from '@/lib/personeel/notities-opslag'
import { klok, dagKort } from '@/lib/personeel/taken-weergave'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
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
              {laatste ? <small>Laatst: {laatste.titel}, {dagKort(laatste.bijgewerktOp.slice(0, 10))}</small> : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default async function TestNotities(props: PaginaProps) {
  const { laag, sessie, club, zoek: zoekParams } = await openPagina(props, 'notities')
  if (!zietOnderdeel(laag, 'notities')) return <GeenToegang laag={laag} onderdeel="notities" club={club} />
  const plekken = zichtbarePlekken(sessie)
  const alles = await haalNotities(createLifeosAdminClient(), lifeosUserId(), plekken)
  if (!alles) return <TestSchil laag={laag} actief="notities" club={club}><Foutmelding bericht="De notities konden niet geladen worden. Vernieuw de pagina." /></TestSchil>

  if (club === null) {
    return (
      <TestSchil laag={laag} actief="notities" club={null}>
        <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Notities">
          <p className="ff-hero-sub">{ONDERDEEL.notities.perLaag[laag]}</p>
        </FfHero>
        <Boeken alles={alles} plekken={plekken} href={(p) => appPad('notities', laag, p)} />
      </TestSchil>
    )
  }

  const plek = club
  const pad = (p: Plek, vraag: Record<string, string> = {}) => appPad('notities', laag, p, vraag)
  // De regiomanager kiest de club bovenaan; hier alleen dit boek en dat van PT.
  const boeken = laag === 'regio' ? plekken.filter((p) => p === plek || p === 'pt') : plekken
  const vraag = tekst(zoekParams.q).slice(0, 100)
  const open = alles.find((n) => n.id === tekst(zoekParams.notitie)) ?? null
  // Verplaatst naar een ander boek dat deze laag ziet: daar openen, niet hier.
  if (open && open.plek !== plek) redirect(pad(open.plek, { notitie: open.id }))
  const terug = pad(plek)
  const kop = (
    <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={open ? open.titel : `Notities ${PLEK_LABEL[plek]}`}>
      <p className="ff-hero-sub">{open ? PLEK_LABEL[open.plek] : ONDERDEEL.notities.kort}</p>
    </FfHero>
  )

  if (zoekParams.nieuw === '1' || (open && zoekParams.wijzig === '1')) {
    return <TestSchil laag={laag} actief="notities" club={club}>{kop}<NotitieFormulier bestaand={open ?? undefined} plekken={plekken} plek={open?.plek ?? plek} terug={open ? pad(plek, { notitie: open.id }) : terug} /></TestSchil>
  }

  if (open) {
    return (
      <TestSchil laag={laag} actief="notities" club={club}>
        {kop}
        <nav className="pa-rij" aria-label="Acties">
          <Link className="ptd-chip" href={pad(plek)}>Terug naar {PLEK_LABEL[open.plek]}</Link>
          <Link className="ptd-chip" href={pad(plek, { notitie: open.id, wijzig: '1' })}>Wijzigen</Link>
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
    <TestSchil laag={laag} actief="notities" club={club}>
      {kop}
      {boeken.length > 1 ? (
        <nav className="ptd-keuzes" aria-label="Notitieboek">
          {boeken.map((p) => (
            <Link key={p} className="ptd-chip" href={pad(p)} aria-current={p === plek ? 'true' : undefined}>
              {PLEK_LABEL[p]} <small>{alles.filter((n) => n.plek === p).length}</small>
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="pa-rij pa-notitie-balk">
        <form className="pa-zoek" role="search" action={appPad('notities', 'regio', plek)}>
          {laag !== 'regio' ? <input type="hidden" name="als" value={laag} /> : null}
          <input className="ptd-invoer" type="search" name="q" defaultValue={vraag} placeholder={`Zoeken in ${PLEK_LABEL[plek]}`} aria-label="Zoeken in notities" />
        </form>
        <Link className="ptd-knop ptd-knop--primair" href={pad(plek, { nieuw: '1' })}>Nieuwe notitie</Link>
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
              <Link className="pa-notitie" href={pad(plek, { notitie: n.id })}>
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
