import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { eigenMedewerker } from '@/lib/personeel/acties/eigen'
import { LAAG_LABEL, ONDERDEEL, SMARTCOM_HOOFDSTUKKEN, zietOnderdeel } from '@/lib/personeel/lagen'
import { zoek as zoekTekst } from '@/lib/personeel/notities'
import { haalProtocollen } from '@/lib/personeel/smartcom-opslag'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Verversen } from '@/components/personeel/Verversen'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ProtocolBlad } from '@/components/personeel/smartcom/ProtocolBlad'
import { ProtocolFormulier } from '@/components/personeel/smartcom/ProtocolFormulier'
import { ProtocolOverzicht } from '@/components/personeel/smartcom/ProtocolOverzicht'
import { WegKnop } from '@/components/personeel/inrichten/WegKnop'

// /testomgeving/[club/]smartcom: de protocollen van Fit Factory per hoofdstuk.
// Regiomanager schrijft, wijzigt en publiceert (met versies); iedereen leest en
// doorzoekt gepubliceerde protocollen en bevestigt dat hij een versie las.

export const metadata: Metadata = { title: 'Smartcom' }

const tekst = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

function Zoeken({ actie, vraag }: { actie: string; vraag: string }) {
  return (
    <form className="pa-zoek" role="search" action={actie}>
      <input className="ptd-invoer" type="search" name="q" defaultValue={vraag} maxLength={100} placeholder="Zoeken in de protocollen" aria-label="Zoeken in de protocollen" />
      <button type="submit" className="ptd-knop">Zoeken</button>
    </form>
  )
}

export default async function TestSmartcom(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging, zoek } = await openPagina(props, 'smartcom')
  const pad = (vraag: Record<string, string>) => appPad('smartcom', vestiging, vraag)
  if (!zietOnderdeel(laag, 'smartcom')) return <GeenToegang toegang={toegang} onderdeel="smartcom" club={club} />
  const schrijft = laag === 'regio'
  const admin = createLifeosAdminClient()
  const [protocollen, team] = await Promise.all([haalProtocollen(admin, lifeosUserId(), schrijft), haalTeam(admin, lifeosUserId())])
  if (!protocollen || !team) {
    return <Schil toegang={toegang} actief="smartcom" club={club}><Foutmelding bericht="Smartcom kon niet geladen worden. Vernieuw de pagina." /></Schil>
  }
  const hoofdstuk = (SMARTCOM_HOOFDSTUKKEN as readonly string[]).includes(tekst(zoek.hoofdstuk)) ? tekst(zoek.hoofdstuk) : null
  const open = protocollen.find((p) => p.id === tekst(zoek.protocol)) ?? null
  const kop = (
    <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={open?.titel ?? hoofdstuk ?? 'Smartcom'}>
      <p className="ff-hero-sub">{open ? open.hoofdstuk : ONDERDEEL.smartcom.kort}</p>
    </FfHero>
  )

  if (schrijft && (zoek.nieuw === '1' || (open !== null && zoek.wijzig === '1'))) {
    const terug = pad(open ? { protocol: open.id } : hoofdstuk ? { hoofdstuk } : {})
    return <Schil toegang={toegang} actief="smartcom" club={club}>{kop}<ProtocolFormulier key={open?.id ?? 'nieuw'} bestaand={open ?? undefined} hoofdstuk={hoofdstuk ?? undefined} terug={terug} /></Schil>
  }

  if (open) {
    // In een club alleen de mensen van die club, ook bij wie wat gelezen heeft.
    const mensen = team.filter((m) => m.laag !== 'eigenaar' && (!vestiging || m.vestigingen.includes(vestiging)))
    return (
      <Schil toegang={toegang} actief="smartcom" club={club}>
        {kop}
        <Verversen />
        <nav className="pa-rij" aria-label="Terug">
          <Link className="ptd-chip" href={pad({ hoofdstuk: open.hoofdstuk })}>Terug naar {open.hoofdstuk}</Link>
          {schrijft ? <Link className="ptd-chip" href={pad({ protocol: open.id, wijzig: '1' })}>Wijzigen</Link> : null}
        </nav>
        <ProtocolBlad p={open} mensen={mensen} leiding={schrijft || laag === 'clubmanager'} eigenId={schrijft ? null : eigenMedewerker(sessie)} />
        {schrijft ? <WegKnop onderdeel="smartcom" actie="weg" id={open.id} label="Protocol verwijderen" vraag={`"${open.titel}" verwijderen? Dit kan niet terug.`} /> : null}
      </Schil>
    )
  }

  const vraag = tekst(zoek.q).trim().slice(0, 100)
  return (
    <Schil toegang={toegang} actief="smartcom" club={club}>
      {kop}
      <Verversen />
      {schrijft || protocollen.length > 0 ? (
        <div className="pa-rij pa-notitie-balk">
          {protocollen.length > 0 ? <Zoeken actie={pad({})} vraag={vraag} /> : null}
          {schrijft ? <Link className="ptd-knop ptd-knop--primair" href={pad({ nieuw: '1', ...(hoofdstuk ? { hoofdstuk } : {}) })}>Nieuw protocol</Link> : null}
        </div>
      ) : null}
      {protocollen.length === 0 ? (
        <section className="pa-leeg">
          <h2>Nog geen protocollen</h2>
          <p>{schrijft ? 'Zet de protocollen hier per hoofdstuk zodra de eigenaar ze aanlevert. Begin met Nieuw protocol.' : 'De regiomanager zet hier de protocollen van Fit Factory. Vraag tot die tijd je clubmanager.'}</p>
        </section>
      ) : null}
      <ProtocolOverzicht protocollen={protocollen} gevonden={vraag ? zoekTekst(protocollen, vraag) : null} vraag={vraag} hoofdstuk={hoofdstuk} schrijft={schrijft} pad={pad} />
    </Schil>
  )
}
