import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FilterBalk } from '@/components/lifeos/pt-financials/FilterBalk'
import { MaandGrafiek, VestigingGrafiek } from '@/components/lifeos/pt-financials/Grafieken'
import { Kpi, Ontbreekt, VestigingTabel, Waarschuwingen } from '@/components/lifeos/pt-financials/Onderdelen'
import { finContext } from '@/lib/lifeos/pt-financials/context'
import { leesWaarschuwingRegels, maandReeks, rangschik, waarschuwingen } from '@/lib/lifeos/pt-financials/dashboard'
import { filterZoek } from '@/lib/lifeos/pt-financials/filters'
import { euro, procent } from '@/lib/lifeos/pt-financials/geld'
import { maandLabel, vorigePeriode } from '@/lib/lifeos/pt-financials/periode'
import { bereken, DEFINITIES } from '@/lib/lifeos/pt-financials/resultaat'

// /<naam>/financials — het dashboard. Alles rekent op de server via `bereken`.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const WINST_LABEL = { bruto: 'Brutowinst', operationeel: 'Operationeel resultaat', netto: 'Nettowinst' } as const

export default async function FinDashboard({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const u = await finContext(pt, zoek)
  if (u.staat === 'uitgelogd') return null
  if (u.staat === 'fout') return <Foutmelding bericht="De financiële gegevens konden niet geladen worden. Vernieuw de pagina." />
  const { meta, filters: f, invoer, reeks, link, admin } = u.ctx

  const basisFilter = { vestiging: f.vestiging, persoonId: f.pt, categorieId: f.categorie }
  const r = bereken(invoer, { ...basisFilter, periode: f.periode })
  const winst = f.winst === 'bruto' ? r.brutowinst : f.winst === 'operationeel' ? r.operationeel : r.netto
  const winstMarge = r.marges[f.winst]
  const omzetTonen = f.btw === 'incl' ? r.omzet.incl : r.omzet.excl
  const overig = r.kosten.operationeel + r.kosten.netto + r.vasteVestigingskosten
  const abonnementen = f.pt ? (meta.abonnementen.perPt[f.pt] ?? 0) : f.vestiging ? (meta.abonnementen.perVestiging[f.vestiging] ?? 0) : meta.abonnementen.totaal
  const ptsMetOmzet = new Set(invoer.transacties.filter((t) => t.persoonId && t.datum >= f.periode.van && t.datum <= f.periode.tot).map((t) => t.persoonId)).size

  const punten = maandReeks(invoer, reeks, basisFilter).map((p) => ({ label: maandLabel(p.maand), omzet: p.omzet, kosten: p.kosten, winst: p.winst, personeel: p.personeel }))
  const actieveVestigingen = meta.vestigingen.filter((v) => v.actief)
  const perVestiging = rangschik(actieveVestigingen, invoer, { periode: f.periode, persoonId: f.pt, categorieId: f.categorie }, 'vestiging', meta.abonnementen.perVestiging)
  const vorige = vorigePeriode(f.periode)
  const vorigeMap = new Map(actieveVestigingen.map((v) => [v.id, bereken(invoer, { periode: vorige, vestiging: v.id })]))
  const { data: inst } = await admin.from('pt_fin_instellingen').select('waarschuwingen').eq('user_id', link.userId).maybeSingle()
  const meldingen = waarschuwingen(perVestiging, vorigeMap, leesWaarschuwingRegels(inst?.waarschuwingen))
  const geenData = r.omzet.transacties === 0 && r.totaleKosten === 0

  return (
    <>
      <FilterBalk
        vestigingen={actieveVestigingen.map((v) => ({ id: v.id, naam: v.naam }))}
        pts={meta.medewerkers.map((m) => ({ id: m.id, naam: m.naam }))}
        categorieen={meta.categorieen.filter((c) => c.actief).map((c) => ({ id: c.id, naam: c.naam }))}
        jaar={Number(f.periode.van.slice(0, 4))}
      />
      <p className="finx-periode">
        {f.periode.label}
        {meta.afgesloten.includes(f.periode.van.slice(0, 7)) && f.periode.soort === 'maand' ? <span className="ptd-badge">Afgesloten</span> : null}
        <Link className="ptd-knop ptd-knop--primair" href={`/${link.code}/financials/kwartaal`}>Kwartaal invoeren</Link>
        <span className="finx-meta">Laatste Sportivity-import: {meta.laatsteImport ? new Date(meta.laatsteImport).toLocaleDateString('nl-NL') : 'nog geen'}</span>
      </p>

      {geenData ? (
        <section className="ptd-sectie">
          <p className="ptd-leeg">
            Er zijn in deze periode nog geen geïncasseerde bedragen of kosten. Begin met een <Link className="ptd-link" href={`/${link.code}/financials/import`}>Sportivity-import</Link> en stel de <Link className="ptd-link" href={`/${link.code}/financials/medewerkers`}>tarieven van de PT-medewerkers</Link> in.
          </p>
        </section>
      ) : null}

      <Ontbreekt r={r} code={link.code} />

      <section className="finx-kpis" aria-label="Kerncijfers">
        <Kpi label={`Geïncasseerde omzet (${f.btw === 'incl' ? 'incl.' : 'excl.'} btw)`} waarde={euro(omzetTonen)} sub={`${r.omzet.transacties} incasso's`} accent />
        <Kpi label="Personeelskosten" waarde={euro(r.personeel.totaal)} sub={`${Math.round(((r.personeel.minutenBinnen + r.personeel.minutenBuiten) / 60) * 10) / 10} PT-uur`} />
        <Kpi label="Bonuskosten" waarde={euro(r.personeel.bonus)} />
        <Kpi label="Overige kosten" waarde={euro(overig)} sub="exclusief btw" />
        <Kpi label="Operationeel resultaat" waarde={euro(r.operationeel)} negatief={r.operationeel < 0} />
        <Kpi label={`Marge (${WINST_LABEL[f.winst].toLowerCase()})`} waarde={procent(winstMarge)} negatief={winstMarge !== null && winstMarge < 0} />
        <Kpi label="Actieve PT-abonnementen" waarde={String(abonnementen)} sub="nu, uit de PT-app" />
        <Kpi label="Omzet per abonnement" waarde={abonnementen > 0 ? euro(Math.round(r.omzet.excl / abonnementen)) : '–'} sub="excl. btw, deze periode" />
        <Kpi label="Omzet per PT-medewerker" waarde={ptsMetOmzet > 0 ? euro(Math.round(r.omzet.excl / ptsMetOmzet)) : '–'} sub={`${ptsMetOmzet} met gekoppelde klanten`} />
        <Kpi label={`${WINST_LABEL[f.winst]} na alle kosten`} waarde={euro(winst)} negatief={winst < 0} accent />
      </section>

      <section className="ptd-sectie" aria-labelledby="fin-btw-kop">
        <div className="ptd-sectiekop">
          <h2 id="fin-btw-kop">Btw</h2>
          <span>geen omzet en geen winst</span>
        </div>
        <dl className="finx-rij3">
          <div><dt>Ontvangen btw</dt><dd>{euro(r.btw.ontvangen)}</dd></div>
          <div><dt>Aftrekbare voorbelasting</dt><dd>{euro(r.btw.voorbelasting)}</dd></div>
          <div><dt>Af te dragen</dt><dd>{euro(r.btw.afdragen)}</dd></div>
        </dl>
      </section>

      <Waarschuwingen lijst={meldingen} />

      <section className="ptd-sectie" aria-labelledby="fin-maand-kop">
        <div className="ptd-sectiekop">
          <h2 id="fin-maand-kop">Ontwikkeling per maand</h2>
          <span>twaalf maanden, excl. btw</span>
        </div>
        <MaandGrafiek data={punten} winstLabel="Nettowinst" />
      </section>

      {!f.vestiging ? (
        <section className="ptd-sectie" aria-labelledby="fin-ves-kop">
          <div className="ptd-sectiekop">
            <h2 id="fin-ves-kop">Vestigingen</h2>
            <span>gerangschikt op operationeel resultaat</span>
          </div>
          <VestigingGrafiek data={perVestiging.map((v) => ({ naam: v.naam, omzet: v.r.omzet.excl, personeel: v.r.personeel.totaal, marge: v.r.marges.operationeel }))} />
          <VestigingTabel rijen={perVestiging} code={link.code} zoek={filterZoek(f)} />
          <p className="ptd-hint">Algemene kosten horen niet bij een vestiging en staan daarom niet in deze vergelijking; ze tellen wel mee in de nettowinst van het geheel.</p>
        </section>
      ) : null}

      <details className="ptd-sectie finx-definities">
        <summary>Hoe wordt er gerekend?</summary>
        <dl>
          {DEFINITIES.map((d) => (
            <div key={d.term}><dt>{d.term}</dt><dd>{d.uitleg}</dd></div>
          ))}
        </dl>
      </details>
    </>
  )
}
