import Link from 'next/link'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { bijzonder, trajectBeeld, trajectTekst, wieTekst, type Traject } from '@/lib/personeel/trajecten'
import { VESTIGING_LABEL, vestigingenVanClub, type Vestiging } from '@/lib/personeel/vestigingen'

// De lopende PT-trajecten voor clubmanager en regiomanager, per PT'er.
// Zonder bedragen (die staan ook niet in de gegevens die hier binnenkomen).

function Rij({ t, vandaag, metPt }: { t: Traject; vandaag: string; metPt?: boolean }) {
  const extra = bijzonder(t, vandaag)
  return (
    <li className="pa-mens">
      <div className="pa-mens-tekst">
        <strong>{wieTekst(t)}</strong>
        <span>{trajectTekst(t, vandaag)}{metPt ? ` · ${t.pt}` : ''}</span>
        {extra ? <small>{extra}</small> : null}
      </div>
    </li>
  )
}

export function Trajecten({ trajecten, vestiging, vandaag, naarClub }: { trajecten: readonly Traject[]; vestiging: Vestiging | null; vandaag: string; naarClub: (v: Vestiging) => string }) {
  const b = trajectBeeld(trajecten, vandaag)
  const samen = vestiging === 'boschdijk' || vestiging === 'tongelre'
  return (
    <>
      <div className="ptd-tegels">
        <Tegel getal={String(b.lopend)} label="Lopende trajecten" uitleg={`${b.personen} ${b.personen === 1 ? 'klant' : 'klanten'}, een duo telt als twee`} accent />
        <Tegel getal={String(b.bevroren)} label="Nu bevroren" uitleg="telt mee als lopend" />
        <Tegel getal={String(b.opgezegd)} label="Opgezegd" uitleg="loopt nog door tot de laatste dag" />
      </div>
      {samen ? <p className="ptd-hint">In de PT-app zijn Boschdijk en Tongelre samen Eindhoven. Je ziet hier de trajecten van allebei.</p> : null}

      {vestiging === null ? (
        <section className="ptd-sectie" aria-labelledby="pa-traj-club">
          <div className="ptd-sectiekop"><h2 id="pa-traj-club">Per club</h2><span>kies een club voor de klanten</span></div>
          <ul className="pa-mensen pa-mensen--klein">
            {b.perClub.map((c) => (
              <li key={c.club} className="pa-mens">
                <div className="pa-mens-tekst"><strong>{c.label}</strong><span>{c.aantal} {c.aantal === 1 ? 'lopend traject' : 'lopende trajecten'}</span></div>
                {vestigingenVanClub(c.club).slice(0, 1).map((v) => <Link key={v} className="ptd-knop ptd-knop--klein" href={naarClub(v)} aria-label={`Trajecten ${c.label} bekijken`}>Bekijken</Link>)}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          <section className="ptd-sectie" aria-labelledby="pa-traj-kop">
            <div className="ptd-sectiekop"><h2 id="pa-traj-kop">Welke trajecten</h2><span>{b.soorten.map((s) => `${s.label} (${s.aantal})`).join(', ')}</span></div>
            {b.lopend === 0 ? <p className="ptd-hint">Er lopen nu geen PT-trajecten bij {VESTIGING_LABEL[vestiging]}.</p> : b.perPt.map((p) => (
              <div key={p.pt} className="pa-traject-pt">
                <h3 className="pa-tussenkop">{p.pt} ({p.trajecten.length})</h3>
                <ul className="pa-mensen pa-mensen--klein">{p.trajecten.map((t) => <Rij key={t.id} t={t} vandaag={vandaag} />)}</ul>
              </div>
            ))}
          </section>
          {b.straks.length > 0 ? (
            <section className="ptd-sectie" aria-labelledby="pa-traj-straks">
              <div className="ptd-sectiekop"><h2 id="pa-traj-straks">Start binnenkort</h2><span>telt nog niet mee</span></div>
              <ul className="pa-mensen pa-mensen--klein">{b.straks.map((t) => <Rij key={t.id} t={t} vandaag={vandaag} metPt />)}</ul>
            </section>
          ) : null}
        </>
      )}
    </>
  )
}
