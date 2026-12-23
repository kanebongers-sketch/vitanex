import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FilterBalk } from '@/components/lifeos/pt-financials/FilterBalk'
import { Kpi } from '@/components/lifeos/pt-financials/Onderdelen'
import { finContext } from '@/lib/lifeos/pt-financials/context'
import { rangschik } from '@/lib/lifeos/pt-financials/dashboard'
import { euro, procent } from '@/lib/lifeos/pt-financials/geld'
import { bereken } from '@/lib/lifeos/pt-financials/resultaat'

// /<naam>/financials/medewerkers — PT-rendement per medewerker, personeelskosten
// (loon per PT'er staat bij Instellingen, uren bij Kwartaal invoeren).

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const uren = (min: number) => `${Math.round((min / 60) * 10) / 10} u`

export default async function MedewerkersPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const u = await finContext(pt, zoek)
  if (u.staat === 'uitgelogd') return null
  if (u.staat === 'fout') return <Foutmelding bericht="De gegevens konden niet geladen worden. Vernieuw de pagina." />
  const { meta, filters: f, invoer } = u.ctx
  const totaal = bereken(invoer, { periode: f.periode, vestiging: f.vestiging })
  const rang = rangschik(meta.medewerkers, invoer, { periode: f.periode, vestiging: f.vestiging }, 'persoonId', meta.abonnementen.perPt)

  return (
    <>
      <FilterBalk vestigingen={meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))} pts={[]} categorieen={[]} jaar={Number(f.periode.van.slice(0, 4))} toon={{ pt: false, categorie: false, winst: false }} />
      <p className="finx-periode">{f.periode.label}</p>

      <section className="finx-kpis" aria-label="Personeelskosten">
        <Kpi label="Totale personeelskosten" waarde={euro(totaal.personeel.totaal)} accent />
        <Kpi label="Bonuskosten" waarde={euro(totaal.personeel.bonus)} />
        <Kpi label="Reguliere loonkosten" waarde={euro(totaal.personeel.loon)} sub="uren buiten" />
        <Kpi label="Werkgeverslasten en overig" waarde={euro(totaal.personeel.lasten + totaal.personeel.extra)} />
        <Kpi label="Uren binnen" waarde={euro(totaal.personeel.binnenKosten)} sub={uren(totaal.personeel.minutenBinnen)} />
        <Kpi label="Uren buiten" waarde={euro(totaal.personeel.buitenKosten)} sub={uren(totaal.personeel.minutenBuiten)} />
      </section>

      <section className="ptd-sectie" aria-labelledby="pt-rend-kop">
        <div className="ptd-sectiekop"><h2 id="pt-rend-kop">PT-rendement</h2><span>gerangschikt op winstbijdrage</span></div>
        <div className="ptd-scroll">
          <table className="ptd-tabel finx-tabel">
            <thead>
              <tr><th>#</th><th>Medewerker</th><th>Omzet klanten</th><th>Bonus</th><th>Loon</th><th>Personeel totaal</th><th>Winstbijdrage</th><th>Marge</th><th>Actieve klanten</th><th>Omzet per klant</th><th>Break-even omzet</th></tr>
            </thead>
            <tbody>
              {rang.map((m, i) => (
                <tr key={m.id}>
                  <td>{i + 1}</td>
                  <th scope="row">{m.naam}</th>
                  <td>{euro(m.r.omzet.excl)}</td>
                  <td>{euro(m.r.personeel.bonus)}</td>
                  <td>{euro(m.r.personeel.loon)}</td>
                  <td>{euro(m.r.personeel.totaal)}</td>
                  <td className={m.r.brutowinst < 0 ? 'finx-neg' : undefined}>{euro(m.r.brutowinst)}</td>
                  <td>{procent(m.r.marges.bruto)}</td>
                  <td>{m.abonnementen}</td>
                  <td>{m.abonnementen > 0 ? euro(Math.round(m.r.omzet.excl / m.abonnementen)) : '–'}</td>
                  <td>{euro(m.r.breakEven.personeel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ptd-hint">Omzet = geïncasseerde bedragen (excl. btw) van klanten die in Sportivity aan deze medewerker gekoppeld zijn. Winstbijdrage = die omzet min zijn personeelskosten. Break-even = de omzet die nodig is om zijn personeelskosten terug te verdienen.</p>
      </section>

    </>
  )
}
