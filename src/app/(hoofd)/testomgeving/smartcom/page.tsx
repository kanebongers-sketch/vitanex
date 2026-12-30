import Link from 'next/link'
import type { Metadata } from 'next'
import { BookOpen, CircleAlert } from 'lucide-react'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, SMARTCOM_HOOFDSTUKKEN, zietOnderdeel } from '@/lib/personeel/lagen'
import { haalProtocollen, type Protocol } from '@/lib/personeel/smartcom-opslag'
import { haalTeam } from '@/lib/personeel/rooster-opslag'
import { klok, dagKort } from '@/lib/personeel/taken-weergave'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ProtocolFormulier } from '@/components/personeel/smartcom/ProtocolFormulier'
import { GelezenKnop } from '@/components/personeel/smartcom/GelezenKnop'
import { WegKnop } from '@/components/personeel/inrichten/WegKnop'

// /testomgeving/[club/]smartcom: de protocollen van Fit Factory per hoofdstuk.
// Regiomanager schrijft, wijzigt en publiceert (met versies); iedereen leest
// gepubliceerde protocollen en bevestigt dat hij een nieuwe versie gelezen heeft.

export const metadata: Metadata = { title: 'Smartcom' }

const tekst = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

function Alineas({ inhoud }: { inhoud: string }) {
  return <div className="pa-protocol-tekst">{inhoud.split(/\n\s*\n/).map((a, i) => <p key={i}>{a}</p>)}</div>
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
  // In een club alleen de mensen van die club, ook bij wie wat gelezen heeft.
  const mensen = team.filter((m) => m.laag !== 'eigenaar' && (!vestiging || m.vestigingen.includes(vestiging)))
  const hoofdstuk = (SMARTCOM_HOOFDSTUKKEN as readonly string[]).includes(tekst(zoek.hoofdstuk)) ? tekst(zoek.hoofdstuk) : null
  const open = protocollen.find((p) => p.id === tekst(zoek.protocol)) ?? null
  const schrijven = schrijft && (zoek.nieuw === '1' || (open !== null && zoek.wijzig === '1'))
  const terug = pad(hoofdstuk ? { hoofdstuk } : {})

  const kop = (
    <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={open?.titel ?? hoofdstuk ?? 'Smartcom'}>
      <p className="ff-hero-sub">{open ? open.hoofdstuk : ONDERDEEL.smartcom.kort}</p>
    </FfHero>
  )

  if (schrijven) {
    return <Schil toegang={toegang} actief="smartcom" club={club}>{kop}<ProtocolFormulier bestaand={open ?? undefined} hoofdstuk={hoofdstuk ?? undefined} terug={terug} /></Schil>
  }

  if (open) {
    const gelezen = new Set(open.gelezenDoor)
    return (
      <Schil toegang={toegang} actief="smartcom" club={club}>
        {kop}
        <nav className="pa-rij" aria-label="Terug">
          <Link className="ptd-chip" href={pad({ hoofdstuk: open.hoofdstuk })}>Terug naar {open.hoofdstuk}</Link>
          {schrijft ? <Link className="ptd-chip" href={pad({ protocol: open.id, wijzig: '1' })}>Wijzigen</Link> : null}
        </nav>
        <article className="pa-paneel pa-protocol">
          <p className="ptd-meta">Versie {open.versie} · bijgewerkt {dagKort(open.bijgewerktOp.slice(0, 10))} {klok(open.bijgewerktOp)}{open.gepubliceerd ? '' : ' · concept, alleen jij ziet dit'}</p>
          {open.inhoud ? <Alineas inhoud={open.inhoud} /> : <p className="ptd-hint">Nog geen inhoud.</p>}
        </article>
        {open.gepubliceerd ? (
          laag === 'regio' || laag === 'clubmanager' ? (
            <section className="ptd-sectie" aria-labelledby="pa-gelezen-kop">
              <div className="ptd-sectiekop"><h2 id="pa-gelezen-kop">Gelezen</h2><span>{mensen.filter((m) => gelezen.has(m.id)).length} van {mensen.length} hebben versie {open.versie} gelezen</span></div>
              <ul className="pa-mensen pa-mensen--klein">
                {mensen.map((m) => (
                  <li key={m.id} className="pa-mens"><div className="pa-mens-tekst"><strong>{m.naam}</strong></div>
                    <span className={gelezen.has(m.id) ? 'pa-status-af' : 'pa-zacht'}>{gelezen.has(m.id) ? 'Gelezen' : 'Nog niet'}</span></li>
                ))}
              </ul>
            </section>
          ) : <GelezenKnop id={open.id} mensen={mensen.filter((m) => !gelezen.has(m.id) && (laag !== 'trainer' || sessie.test || m.id === sessie.id)).map((m) => ({ id: m.id, naam: m.naam }))} />
        ) : null}
        {schrijft ? <WegKnop onderdeel="smartcom" actie="weg" id={open.id} label="Protocol verwijderen" vraag={`"${open.titel}" verwijderen? Dit kan niet terug.`} /> : null}
      </Schil>
    )
  }

  const inHoofdstuk = (h: string) => protocollen.filter((p) => p.hoofdstuk === h)
  const belangrijk = protocollen.filter((p) => p.belangrijk && p.gepubliceerd)
  const lijst = (items: Protocol[]) => (
    <ul className="pa-protocollen">
      {items.map((p) => (
        <li key={p.id}>
          <Link href={pad({ protocol: p.id })} className="pa-protocol-rij">
            {p.belangrijk ? <CircleAlert aria-label="Belangrijk" size={18} className="pa-status-open" /> : <BookOpen aria-hidden size={18} />}
            <span><strong>{p.titel}</strong><small>{p.gepubliceerd ? `Versie ${p.versie}` : 'Concept'}</small></span>
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <Schil toegang={toegang} actief="smartcom" club={club}>
      {kop}
      {schrijft ? (
        <nav className="pa-rij" aria-label="Acties"><Link className="ptd-knop ptd-knop--primair" href={pad({ nieuw: '1', ...(hoofdstuk ? { hoofdstuk } : {}) })}>Nieuw protocol</Link></nav>
      ) : null}
      {protocollen.length === 0 ? (
        <section className="pa-leeg">
          <h2>Nog geen protocollen</h2>
          <p>{schrijft ? 'Zodra de eigenaar de protocollen aanlevert, zet je ze hier per hoofdstuk. Begin met Nieuw protocol.' : 'De protocollen van Fit Factory komen hier zodra ze er zijn.'}</p>
        </section>
      ) : null}
      {hoofdstuk ? (
        <section className="ptd-sectie">
          <nav className="pa-rij" aria-label="Terug"><Link className="ptd-chip" href={pad({})}>Alle hoofdstukken</Link></nav>
          {inHoofdstuk(hoofdstuk).length > 0 ? lijst(inHoofdstuk(hoofdstuk)) : <p className="ptd-hint">Nog geen protocollen in dit hoofdstuk.</p>}
        </section>
      ) : (
        <>
          {belangrijk.length > 0 ? (
            <section className="ptd-sectie" aria-labelledby="pa-bel-kop"><div className="ptd-sectiekop"><h2 id="pa-bel-kop">Belangrijk</h2><span>iedereen moet dit kennen</span></div>{lijst(belangrijk)}</section>
          ) : null}
          <section className="ptd-sectie" aria-labelledby="pa-hfd-kop">
            <div className="ptd-sectiekop"><h2 id="pa-hfd-kop">Hoofdstukken</h2><span>{protocollen.length} protocollen</span></div>
            <ul className="pa-kaarten pa-kaarten--klein">
              {SMARTCOM_HOOFDSTUKKEN.map((h) => (
                <li key={h}><Link href={pad({ hoofdstuk: h })} className="pa-kaart"><strong>{h}</strong><small>{inHoofdstuk(h).length} protocollen</small></Link></li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Schil>
  )
}
