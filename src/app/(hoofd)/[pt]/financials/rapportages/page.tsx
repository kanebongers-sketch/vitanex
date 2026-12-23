import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FilterBalk } from '@/components/lifeos/pt-financials/FilterBalk'
import { PeriodeBeheer, type PeriodeWeergave } from '@/components/lifeos/pt-financials/PeriodeBeheer'
import { RapportTabel } from '@/components/lifeos/pt-financials/RapportTabel'
import { finContext } from '@/lib/lifeos/pt-financials/context'
import { filterZoek } from '@/lib/lifeos/pt-financials/filters'
import { maandenIn } from '@/lib/lifeos/pt-financials/periode'
import { periodeOverzicht } from '@/lib/lifeos/pt-financials/periode-opslag'
import { kanAfsluiten, maandenVanKwartaal } from '@/lib/lifeos/pt-financials/periodes'
import { maandVol, RAPPORTEN, rapportage } from '@/lib/lifeos/pt-financials/rapportage'

// /<naam>/financials/rapportages — alle rapportages met de filters uit de
// adresbalk, de Excel-export (exact dezelfde werkbladen) en het afsluiten van periodes.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function laatsteMaanden(vandaag: string, n: number): string[] {
  const [j, m] = vandaag.split('-').map(Number)
  const start = new Date(Date.UTC(j, m - n, 1))
  return maandenIn({ van: start.toISOString().slice(0, 10), tot: vandaag })
}

export default async function RapportagesPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const u = await finContext(pt, zoek)
  if (u.staat === 'uitgelogd') return null
  if (u.staat === 'fout') return <Foutmelding bericht="De rapportages konden niet geladen worden. Vernieuw de pagina." />
  const { meta, filters: f, invoer, link, admin, vandaag } = u.ctx

  const bladen = rapportage(invoer, f, meta)
  const exportBasis = `/api/pt/${encodeURIComponent(link.code)}/financials/export?${filterZoek(f)}`

  const maanden = laatsteMaanden(vandaag, 12)
  const overzicht = await periodeOverzicht(admin, link.userId, maanden)
  const rijen: PeriodeWeergave[] = (overzicht ?? []).reverse().map((r) => ({
    maand: r.maand,
    label: maandVol(r.maand),
    kanDicht: kanAfsluiten(r.maand, vandaag),
    dicht: r.dicht ? { op: r.dicht.op, door: r.dicht.door, netto: r.dicht.resultaat.netto } : null,
    correctie: r.correctie,
    ontbreekt: r.ontbreekt,
  }))
  const jaar = Number(vandaag.slice(0, 4))
  const kwartalen = [jaar - 1, jaar]
    .flatMap((j) => [1, 2, 3, 4].map((k) => ({ label: `Q${k} ${j}`, maanden: maandenVanKwartaal(j, k) })))
    .filter((k) => k.maanden.every((m) => kanAfsluiten(m, vandaag)) && k.maanden.some((m) => !meta.afgesloten.includes(m)))
    .slice(-2)

  return (
    <>
      <FilterBalk
        vestigingen={meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))}
        pts={meta.medewerkers.map((m) => ({ id: m.id, naam: m.naam }))}
        categorieen={meta.categorieen.filter((c) => c.actief).map((c) => ({ id: c.id, naam: c.naam }))}
        jaar={Number(f.periode.van.slice(0, 4))}
      />
      <p className="finx-periode">{f.periode.label}</p>

      <div className="finx-rapport-acties">
        <a className="ptd-knop ptd-knop--primair" href={`${exportBasis}&rapport=alles`} download>Alles naar Excel</a>
        {RAPPORTEN.map((r) => <a key={r.sleutel} className="ptd-knop" href={`${exportBasis}&rapport=${r.sleutel}`} download>{r.label}</a>)}
      </div>
      <p className="ptd-hint">De export bevat precies wat hieronder staat, met dezelfde filters. Elk werkblad noemt de filters onderaan. Afgesloten maanden komen uit de vastgelegde cijfers.</p>

      {RAPPORTEN.map((r) => (
        <section key={r.sleutel} className="ptd-sectie" aria-labelledby={`rap-${r.sleutel}`}>
          <div className="ptd-sectiekop"><h2 id={`rap-${r.sleutel}`}>{r.label}</h2></div>
          <RapportTabel blad={bladen[r.sleutel]} />
        </section>
      ))}

      <section className="ptd-sectie" aria-labelledby="rap-periodes">
        <div className="ptd-sectiekop"><h2 id="rap-periodes">Periodes afsluiten</h2><span>de laatste twaalf maanden</span></div>
        <p className="ptd-hint">Een afgesloten maand ligt vast: nieuwe tarieven, werktijden, koppelingen of facturen veranderen de cijfers niet meer, en in die maand kun je niets meer goedkeuren of wijzigen. Komt er later iets bij, dan zie je dat bij Correcties. Heropenen kan altijd, met een reden.</p>
        {overzicht ? <PeriodeBeheer code={link.code} rijen={rijen} kwartalen={kwartalen} /> : <Foutmelding bericht="Het overzicht van de periodes kon niet geladen worden." />}
      </section>
    </>
  )
}
