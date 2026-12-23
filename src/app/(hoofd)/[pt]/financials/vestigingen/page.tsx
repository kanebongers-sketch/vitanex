import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FilterBalk } from '@/components/lifeos/pt-financials/FilterBalk'
import { VestigingGrafiek } from '@/components/lifeos/pt-financials/Grafieken'
import { VestigingTabel } from '@/components/lifeos/pt-financials/Onderdelen'
import { VestigingBeheer } from '@/components/lifeos/pt-financials/VestigingBeheer'
import { finContext } from '@/lib/lifeos/pt-financials/context'
import { rangschik } from '@/lib/lifeos/pt-financials/dashboard'
import { filterZoek } from '@/lib/lifeos/pt-financials/filters'
import { euro } from '@/lib/lifeos/pt-financials/geld'

// /<naam>/financials/vestigingen — vergelijking en beheer van de vestigingen.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function VestigingenPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const u = await finContext(pt, zoek)
  if (u.staat === 'uitgelogd') return null
  if (u.staat === 'fout') return <Foutmelding bericht="De gegevens konden niet geladen worden. Vernieuw de pagina." />
  const { meta, filters: f, invoer, link } = u.ctx
  const actief = meta.vestigingen.filter((v) => v.actief)
  const rang = rangschik(actief, invoer, { periode: f.periode, persoonId: f.pt }, 'vestiging', meta.abonnementen.perVestiging)
  const medewerkersPer = new Map<string, string[]>()
  for (const m of meta.medewerkers) for (const v of m.vestigingen) medewerkersPer.set(v, [...(medewerkersPer.get(v) ?? []), m.naam])

  return (
    <>
      <FilterBalk vestigingen={[]} pts={meta.medewerkers.map((m) => ({ id: m.id, naam: m.naam }))} categorieen={[]} jaar={Number(f.periode.van.slice(0, 4))} toon={{ pt: true, categorie: false, winst: false }} />
      <p className="finx-periode">{f.periode.label}</p>
      <section className="ptd-sectie" aria-labelledby="ves-vergelijk-kop">
        <div className="ptd-sectiekop"><h2 id="ves-vergelijk-kop">Vergelijking</h2><span>meest winstgevend bovenaan</span></div>
        <VestigingGrafiek data={rang.map((v) => ({ naam: v.naam, omzet: v.r.omzet.excl, personeel: v.r.personeel.totaal, marge: v.r.marges.operationeel }))} />
        <VestigingTabel rijen={rang} code={link.code} zoek={filterZoek(f)} />
        <p className="ptd-hint">&quot;Ondermaats&quot; = verlies, of een marge die meer dan 10 procentpunt onder het midden van de vestigingen ligt. Klik op een vestiging voor zijn eigen dashboard.</p>
      </section>

      <section className="ptd-sectie" aria-labelledby="ves-beheer-kop">
        <div className="ptd-sectiekop"><h2 id="ves-beheer-kop">Vestigingen beheren</h2><span>{meta.vestigingen.length}</span></div>
        <ul className="ptd-lijst">
          {meta.vestigingen.map((v) => (
            <li key={v.id} className="ptd-rij">
              <details>
                <summary className="finx-medewerker-kop">
                  <span className="ptd-naam">{v.naam}</span>
                  {!v.actief ? <span className="ptd-badge">Gedeactiveerd</span> : null}
                  <span className="finx-meta">Vaste kosten {euro(v.vasteKostenMaand)}/maand · {(medewerkersPer.get(v.id) ?? []).join(', ') || 'geen PT\'ers gekoppeld'}</span>
                </summary>
                <VestigingBeheer code={link.code} v={{ id: v.id, naam: v.naam, actief: v.actief, vasteKostenMaand: v.vasteKostenMaand, sportivityNamen: v.sportivityNamen }} />
              </details>
            </li>
          ))}
          <li className="ptd-rij">
            <details>
              <summary className="finx-medewerker-kop"><span className="ptd-naam">Vestiging toevoegen</span></summary>
              <VestigingBeheer code={link.code} v={{ id: null, naam: '', actief: true, vasteKostenMaand: 0, sportivityNamen: [] }} />
            </details>
          </li>
        </ul>
        <p className="ptd-hint">PT-medewerkers koppel je aan vestigingen bij PT-medewerkers. Een gedeactiveerde vestiging telt niet meer mee in de vergelijking, maar zijn historie blijft bewaard.</p>
      </section>
    </>
  )
}
