'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, CalendarClock, ClipboardList, Handshake, PhoneOff } from 'lucide-react'
import { STAP_LABEL, type Lead } from '@/lib/lifeos/leads/leads'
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
// reden "Geen reactie".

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
              {t.soort === 'lead' ? <LeadRegel code={code} vandaag={vandaag} lead={t.lead} wanneer={t.wanneer} /> : <KlantRegel code={code} t={t} />}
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

function KlantRegel({ code, t }: { code: string; t: Exclude<TeDoen, { soort: 'lead' }> }) {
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
  if (t.soort === 'verleng') {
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
  return (
    <>
      <div className="ptd-rij-kop">
        <Link className="ptd-naam ptd-link" href={`/${code}/klanten`}>{t.klant.naam}</Link>
        <span className="ptd-badge">Referral</span>
      </div>
      <p className="ptd-meta"><span><Handshake size={13} aria-hidden /> Vraag of ze iemand kennen. Vink daarna &quot;Om een referral gevraagd&quot; aan bij de klant.</span></p>
    </>
  )
}
