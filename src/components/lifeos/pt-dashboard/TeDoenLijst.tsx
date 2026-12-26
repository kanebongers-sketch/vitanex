'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, CalendarClock, Check, ClipboardList, Gift, Handshake, PhoneOff, UserPlus, X } from 'lucide-react'
import { STAP_LABEL, type Lead } from '@/lib/lifeos/leads/leads'
import type { PtKlant } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { DOSSIER_SIGNAAL_LABEL, dossierTaakTekst } from '@/lib/lifeos/pt-dashboard/dossier-agenda'
import { dagKort, geleden, relatief } from '@/lib/lifeos/pt-dashboard/datum'
import { teDoenSleutel, type TeDoen } from '@/lib/lifeos/pt-dashboard/te-doen'
import { stopSignaalTekst } from '@/lib/lifeos/pt-dashboard/stopsignaal'
import { GEEN_GEHOOR, MAX_POGINGEN_REEKS, volgendePoging, wachtTekst } from '@/lib/lifeos/leads/opvolgreeks'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ContactActies } from './velden'
import { leesLeeg, ptApi } from './api'

// Home: alles wat vandaag aandacht vraagt in een lijst (regels in te-doen.ts).
// Per regel een duidelijke actie. Bij een lead is "Geen gehoor" een tik: het
// contactmoment gaat in het logboek en de volgende poging staat vanzelf gepland
// volgens de opvolgreeks (opvolgreeks.ts); de 5e keer sluit de lead af met de
// reden "Geen reactie". Kennismaking: Geweest of Niet gekomen in een tik.
// Referral: de vriend meteen als lead vastleggen, en de aanbrenger bedanken
// zodra die vriend klant is.

export function TeDoenLijst({ code, vandaag, lijst }: { code: string; vandaag: string; lijst: readonly TeDoen[] }) {
  return (
    <section className="ptd-sectie" aria-labelledby="tedoen-kop">
      <div className="ptd-sectiekop">
        <h2 id="tedoen-kop">Te doen</h2>
        <span>{lijst.length === 0 ? 'alles bij' : `${lijst.length} open`}</span>
      </div>
      {lijst.length === 0 ? (
        <p className="ptd-leeg">Niets open. Geef open leads een opvolgdatum, dan verschijnen ze hier op tijd.</p>
      ) : (
        <ul className="ptd-lijst">
          {lijst.map((t) => (
            <li key={teDoenSleutel(t)} className="ptd-rij">
              {t.soort === 'lead' ? (
                <LeadRegel code={code} vandaag={vandaag} lead={t.lead} wanneer={t.wanneer} />
              ) : t.soort === 'kennismaking' ? (
                <KennismakingRegel code={code} vandaag={vandaag} lead={t.lead} />
              ) : t.soort === 'bedank' ? (
                <BedankRegel code={code} t={t} />
              ) : t.soort === 'referral' ? (
                <ReferralRegel code={code} klant={t.klant} />
              ) : (
                <KlantRegel code={code} t={t} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function LeadRegel({ code, vandaag, lead: l, wanneer }: { code: string; vandaag: string; lead: Lead; wanneer: 'te_laat' | 'vandaag' | 'zonder_plan' }) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const laatste = l.logboek?.[0]
  const wat = l.volgendeStap ? STAP_LABEL[l.volgendeStap] : 'Opvolgen'
  const volgende = volgendePoging(l)
  const knop =
    volgende.soort === 'afsluiten'
      ? `Geen gehoor, ${MAX_POGINGEN_REEKS}e keer: afsluiten`
      : `Geen gehoor${volgende.poging > 1 ? ` (${volgende.poging}e keer)` : ''}, ${wachtTekst(volgende.wachtDagen)} weer`

  async function geenGehoor() {
    if (bezig) return
    if (volgende.soort === 'afsluiten' && !window.confirm(`${l.naam} afsluiten als geen klant, reden Geen reactie?`)) return
    setBezig(true)
    setFout(null)
    const body =
      volgende.soort === 'afsluiten'
        ? { tekst: `${GEEN_GEHOOR} (${volgende.poging}e keer), afgesloten`, status: 'geen_klant', geenKlantReden: 'geen_reactie' }
        : { tekst: GEEN_GEHOOR, status: l.status, opvolgdatum: plusDagen(vandaag, volgende.wachtDagen), opvolgtijd: l.opvolgtijd }
    const uit = await ptApi(code, `leads/${l.id}/notities`, 'POST', body, leesLeeg)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.refresh()
  }

  return (
    <>
      <div className="ptd-rij-kop">
        <span className="ptd-naam">{l.naam}</span>
        {wanneer === 'zonder_plan' ? (
          <span className="ptd-badge">Geen volgende stap</span>
        ) : (
          <span className={wanneer === 'te_laat' ? 'ptd-badge ptd-badge--let-op' : 'ptd-badge ptd-badge--accent'}>
            <CalendarClock size={13} aria-hidden /> {wat}{l.opvolgdatum ? ` · ${relatief(l.opvolgdatum, vandaag)}${l.opvolgtijd ? ` ${l.opvolgtijd}` : ''}` : ''}
          </span>
        )}
      </div>
      {laatste ? (
        <p className="ptd-tekst ptd-kort">{geleden(laatste.datum, vandaag)}{laatste.door ? ` · ${laatste.door}` : ''}: {laatste.tekst}</p>
      ) : l.notitie ? (
        <p className="ptd-tekst ptd-kort">{l.notitie}</p>
      ) : null}
      <div className="ptd-acties ptd-acties--rij">
        <ContactActies contact={l.contact} naam={l.naam} />
        {wanneer === 'zonder_plan' ? null : (
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void geenGehoor()} disabled={bezig}>
            <PhoneOff size={14} aria-hidden /> {bezig ? 'Bezig…' : knop}
          </button>
        )}
        <Link className="ptd-knop ptd-knop--klein ptd-knop--primair" href={`/${code}/lead?open=${l.id}#lead-${l.id}`}>
          {wanneer === 'zonder_plan' ? 'Plan opvolging' : 'Gesproken'}
        </Link>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </>
  )
}

function KlantRegel({ code, t }: { code: string; t: Extract<TeDoen, { soort: 'stil' | 'dossier' | 'verleng' }> }) {
  if (t.soort === 'stil') {
    const { klant } = t.signaal
    return (
      <>
        <div className="ptd-rij-kop">
          <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${klant.id}`}>{klant.naam}</Link>
          <span className="ptd-badge ptd-badge--let-op">Komt minder</span>
        </div>
        <p className="ptd-meta"><span><Activity size={13} aria-hidden /> {stopSignaalTekst(t.signaal)}</span></p>
        <div className="ptd-acties ptd-acties--rij"><ContactActies contact={klant.contact} naam={klant.naam} /></div>
      </>
    )
  }
  if (t.soort === 'dossier') {
    const { klant, moment, signalen } = t.taak
    const tab = signalen.includes('intake_ontbreekt') ? 'intake' : 'metingen'
    const label = moment ? (moment.soort === 'eind' ? 'Eindevaluatie' : moment.soort === 'check' ? 'Check' : moment.soort === 'test' ? 'Test' : 'Intake') : 'Dossier'
    return (
      <>
        <div className="ptd-rij-kop">
          <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${klant.id}?tab=${tab}`}>{klant.naam}</Link>
          <span className="ptd-badge ptd-badge--accent">{label}</span>
        </div>
        <p className="ptd-meta">
          <span><ClipboardList size={13} aria-hidden /> {dossierTaakTekst(t.taak)}</span>
          {signalen.map((s) => <span key={s} className="ptd-badge ptd-badge--let-op">{DOSSIER_SIGNAAL_LABEL[s]}</span>)}
        </p>
      </>
    )
  }
  return (
      <>
        <div className="ptd-rij-kop">
          <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${t.klant.id}?tab=metingen`}>{t.klant.naam}</Link>
          <span className="ptd-badge ptd-badge--accent">Verlenggesprek</span>
        </div>
        <p className="ptd-meta"><span><CalendarClock size={13} aria-hidden /> Vaste periode loopt af op {dagKort(t.einde)}: eindmeting en doorgaan bespreken</span></p>
      </>
    )
}

/** Hook voor een knop die een POST doet en daarna Home vernieuwt. */
function useActie(code: string) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  async function doe(pad: string, body: unknown): Promise<boolean> {
    if (bezig) return false
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, pad, 'POST', body, leesLeeg)
    setBezig(false)
    if (!uit.ok) {
      setFout(uit.fout)
      return false
    }
    router.refresh()
    return true
  }
  return { bezig, fout, doe }
}

function KennismakingRegel({ code, vandaag, lead: l }: { code: string; vandaag: string; lead: Lead }) {
  const { bezig, fout, doe } = useActie(code)
  const router = useRouter()
  const [advies, setAdvies] = useState(false)
  const tijd = l.kennismakingTijd ? ` ${l.kennismakingTijd}` : ''
  const wanneer = l.kennismakingOp === vandaag ? `vandaag${tijd}` : `${geleden(l.kennismakingOp ?? vandaag, vandaag)}${tijd}`

  // Geweest: meteen de uitkomst in een tik. Klant geworden opent het klantformulier
  // met deze lead al gekoppeld (de lead gaat dan vanzelf op klant).
  async function geweest(uitkomst: 'klant' | 'denkt_na' | 'geen_klant') {
    if (!(await doe(`leads/${l.id}/kennismaking`, { uitkomst: 'geweest' }))) return
    if (uitkomst === 'klant') return router.push(`/${code}/klanten?vanLead=${l.id}`)
    const body =
      uitkomst === 'denkt_na'
        ? { tekst: 'Advies gegeven, denkt erover na', status: 'opvolgen', opvolgdatum: plusDagen(vandaag, 2), opvolgtijd: null }
        : { tekst: 'Advies gegeven, geen klant geworden', status: 'geen_klant' }
    await doe(`leads/${l.id}/notities`, body)
  }

  return (
    <>
      <div className="ptd-rij-kop">
        <span className="ptd-naam">{l.naam}</span>
        <span className="ptd-badge ptd-badge--accent"><CalendarClock size={13} aria-hidden /> Kennismaking · {wanneer}</span>
      </div>
      <p className="ptd-tekst ptd-kort">
        {advies
          ? 'Wat is het geworden?'
          : l.kennismakingOp === vandaag
            ? 'Doel bespreken, korte test, en sluit af met een concreet advies.'
            : 'Hoe ging de kennismaking?'}
      </p>
      {advies ? (
        <div className="ptd-acties ptd-acties--rij">
          <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" onClick={() => void geweest('klant')} disabled={bezig}>Klant geworden</button>
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void geweest('denkt_na')} disabled={bezig}>Denkt erover na</button>
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void geweest('geen_klant')} disabled={bezig}>Geen klant</button>
          <button type="button" className="ptd-tekstknop" onClick={() => setAdvies(false)} disabled={bezig}>Terug</button>
        </div>
      ) : (
        <div className="ptd-acties ptd-acties--rij">
          <ContactActies contact={l.contact} naam={l.naam} />
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void doe(`leads/${l.id}/kennismaking`, { uitkomst: 'niet_gekomen' })} disabled={bezig}>
            <X size={14} aria-hidden /> Niet gekomen
          </button>
          <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" onClick={() => setAdvies(true)} disabled={bezig}>
            <Check size={14} aria-hidden /> Geweest
          </button>
        </div>
      )}
      {fout ? <Foutmelding bericht={fout} /> : null}
    </>
  )
}

function BedankRegel({ code, t }: { code: string; t: Extract<TeDoen, { soort: 'bedank' }> }) {
  const { bezig, fout, doe } = useActie(code)
  return (
    <>
      <div className="ptd-rij-kop">
        <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${t.klant.id}`}>{t.klant.naam}</Link>
        <span className="ptd-badge ptd-badge--accent">Bedanken</span>
      </div>
      <p className="ptd-meta"><span><Gift size={13} aria-hidden /> {t.lead.naam} is via {t.klant.naam} klant geworden. Bedank {t.klant.naam}.</span></p>
      <div className="ptd-acties ptd-acties--rij">
        <ContactActies contact={t.klant.contact} naam={t.klant.naam} />
        <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" onClick={() => void doe(`leads/${t.lead.id}/bedankt`, {})} disabled={bezig}>
          <Check size={14} aria-hidden /> {bezig ? 'Bezig…' : 'Bedankt'}
        </button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </>
  )
}

function ReferralRegel({ code, klant }: { code: string; klant: PtKlant }) {
  const { bezig, fout, doe } = useActie(code)
  const [open, setOpen] = useState(false)
  const [naam, setNaam] = useState('')
  const [contact, setContact] = useState('')
  return (
    <>
      <div className="ptd-rij-kop">
        <Link className="ptd-naam ptd-link" href={`/${code}/klanten/${klant.id}`}>{klant.naam}</Link>
        <span className="ptd-badge">Vriend meenemen</span>
      </div>
      <p className="ptd-meta"><span><Handshake size={13} aria-hidden /> Vraag of {klant.naam} iemand kent die een keer gratis mee wil trainen.</span></p>
      {open ? (
        <form
          className="ptd-vriend"
          onSubmit={(e) => {
            e.preventDefault()
            void doe(`klanten/${klant.id}/vriend`, { naam, contact })
          }}
        >
          <label className="ptd-veld">
            <span>Naam vriend</span>
            <input className="ptd-invoer" value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={120} required autoFocus />
          </label>
          <label className="ptd-veld">
            <span>Telefoon of e-mail</span>
            <input className="ptd-invoer" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} inputMode="tel" />
          </label>
          <div className="ptd-acties ptd-acties--rij">
            <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => setOpen(false)}>Annuleren</button>
            <button type="submit" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig || !naam.trim()}>{bezig ? 'Bezig…' : 'Opslaan als lead'}</button>
          </div>
        </form>
      ) : (
        <div className="ptd-acties ptd-acties--rij">
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void doe(`klanten/${klant.id}/vriend`, { kentNiemand: true })} disabled={bezig}>
            Kent niemand
          </button>
          <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" onClick={() => setOpen(true)}>
            <UserPlus size={14} aria-hidden /> Vriend toevoegen
          </button>
        </div>
      )}
      {fout ? <Foutmelding bericht={fout} /> : null}
    </>
  )
}
