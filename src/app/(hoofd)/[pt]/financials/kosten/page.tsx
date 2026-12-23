import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FilterBalk } from '@/components/lifeos/pt-financials/FilterBalk'
import { Kpi } from '@/components/lifeos/pt-financials/Onderdelen'
import { TerugkerendBeheer } from '@/components/lifeos/pt-financials/TerugkerendBeheer'
import { finContext } from '@/lib/lifeos/pt-financials/context'
import { haalFacturen } from '@/lib/lifeos/pt-financials/factuur-opslag'
import { euro } from '@/lib/lifeos/pt-financials/geld'
import { SOORT_LABEL } from '@/lib/lifeos/pt-financials/kosten'
import { inPeriode } from '@/lib/lifeos/pt-financials/periode'
import { bereken } from '@/lib/lifeos/pt-financials/resultaat'
import { haalTerugkerend } from '@/lib/lifeos/pt-financials/terugkerend-opslag'

// /<naam>/financials/kosten — alle kostenposten van de periode (goedgekeurde
// facturen en terugkerende kosten), per categorie, plus het beheer van
// terugkerende kosten. Personeelskosten staan op PT-medewerkers.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function KostenPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const u = await finContext(pt, zoek)
  if (u.staat === 'uitgelogd') return null
  if (u.staat === 'fout') return <Foutmelding bericht="De kosten konden niet geladen worden. Vernieuw de pagina." />
  const { meta, filters: f, invoer, link, admin, vandaag } = u.ctx
  const [facturen, terugkerend] = await Promise.all([haalFacturen(admin, link.userId), haalTerugkerend(admin, link.userId)])
  if (!facturen || !terugkerend) return <Foutmelding bericht="De kosten konden niet geladen worden. Vernieuw de pagina." />

  const r = bereken(invoer, { periode: f.periode, vestiging: f.vestiging, categorieId: f.categorie })
  const factuurOp = new Map(facturen.map((x) => [x.id, x]))
  const postOp = new Map(terugkerend.map((x) => [x.id, x]))
  const cats = new Map(meta.categorieen.map((c) => [c.id, c.naam]))
  const vest = new Map(meta.vestigingen.map((v) => [v.id, v.naam]))
  const posten = invoer.kosten
    .filter((k) => inPeriode(k.datum, f.periode) && (!f.categorie || k.categorieId === f.categorie) && (!f.vestiging || (k.soort === 'vestiging' && k.vestiging === f.vestiging)))
    .sort((a, b) => b.datum.localeCompare(a.datum) || b.excl - a.excl)
    .map((k) => {
      const factuur = k.id.startsWith('f-') ? factuurOp.get(k.id.slice(2)) : undefined
      const post = k.id.startsWith('t-') ? postOp.get(k.id.slice(2, 38)) : undefined
      const wat = factuur ? `${factuur.leverancier ?? 'Factuur'}${factuur.factuurnummer ? ` · ${factuur.factuurnummer}` : ''}` : post ? post.omschrijving : 'Vastgelegd bij afsluiten'
      return { ...k, wat, bron: factuur ? 'Factuur' : post ? 'Terugkerend' : 'Afgesloten maand' }
    })
  const perCategorie = Object.entries(r.kosten.perCategorie).sort((a, b) => b[1] - a[1])
  const overig = r.kosten.operationeel + r.kosten.netto
  const teControleren = facturen.filter((x) => x.status === 'geupload' || x.status === 'te_controleren').length

  return (
    <>
      <FilterBalk
        vestigingen={meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))}
        pts={[]}
        categorieen={meta.categorieen.filter((c) => c.actief).map((c) => ({ id: c.id, naam: c.naam }))}
        jaar={Number(f.periode.van.slice(0, 4))}
        toon={{ pt: false, categorie: true, winst: false }}
      />
      <p className="finx-periode">{f.periode.label}</p>

      {teControleren > 0 ? (
        <section className="finx-ontbreekt">
          <p>{teControleren} {teControleren === 1 ? 'factuur wacht' : 'facturen wachten'} op controle en {teControleren === 1 ? 'telt' : 'tellen'} nog niet mee. <Link className="ptd-link" href={`/${link.code}/financials/facturen`}>Naar facturen</Link></p>
        </section>
      ) : null}

      <section className="finx-kpis" aria-label="Kosten in deze periode">
        <Kpi label="Kosten (facturen en terugkerend)" waarde={euro(overig)} sub="exclusief btw" accent />
        <Kpi label="Telt in operationeel resultaat" waarde={euro(r.kosten.operationeel)} />
        <Kpi label="Telt alleen in nettowinst" waarde={euro(r.kosten.netto)} />
        <Kpi label="Vaste vestigingskosten" waarde={euro(r.vasteVestigingskosten)} sub="ingesteld per vestiging" />
        <Kpi label="Aftrekbare voorbelasting" waarde={euro(r.btw.voorbelasting)} />
        <Kpi label="Niet meegeteld" waarde={euro(r.kosten.uitgesloten)} sub="categorie op niet meetellen" />
      </section>

      <section className="ptd-sectie" aria-labelledby="kos-cat-kop">
        <div className="ptd-sectiekop"><h2 id="kos-cat-kop">Per categorie</h2><span>excl. btw</span></div>
        <div className="ptd-scroll">
          <table className="ptd-tabel finx-tabel">
            <caption className="sr-only">Kosten per categorie</caption>
            <thead><tr><th scope="col">Categorie</th><th scope="col" data-getal="">Bedrag</th><th scope="col" data-getal="">Deel</th></tr></thead>
            <tbody>
              {perCategorie.length === 0 ? <tr><td colSpan={3} className="ptd-leeg">Geen kosten in deze periode.</td></tr> : null}
              {perCategorie.map(([id, bedrag]) => (
                <tr key={id}><th scope="row">{id === 'zonder' ? 'Zonder categorie' : (cats.get(id) ?? 'Onbekend')}</th><td data-getal="">{euro(bedrag)}</td><td data-getal="">{overig > 0 ? `${Math.round((bedrag * 1000) / overig) / 10}%` : '–'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ptd-hint">Per soort: {(['algemeen', 'vestiging', 'personeel'] as const).map((s) => `${SOORT_LABEL[s]} ${euro(r.kosten.perSoort[s])}`).join(' · ')}. Personeelskosten van PT-uren staan bij <Link className="ptd-link" href={`/${link.code}/financials/medewerkers`}>PT-medewerkers</Link>; het loon per PT&apos;er stel je in bij <Link className="ptd-link" href={`/${link.code}/financials/instellingen`}>Instellingen</Link>.</p>
      </section>

      <section className="ptd-sectie" aria-labelledby="kos-post-kop">
        <div className="ptd-sectiekop"><h2 id="kos-post-kop">Alle kostenposten</h2><span>{posten.length} posten</span></div>
        <div className="ptd-scroll">
          <table className="ptd-tabel finx-tabel">
            <caption className="sr-only">Kostenposten</caption>
            <thead><tr><th scope="col">Datum</th><th scope="col">Omschrijving</th><th scope="col">Bron</th><th scope="col">Categorie</th><th scope="col">Waar</th><th scope="col" data-getal="">Excl. btw</th><th scope="col" data-getal="">Btw</th></tr></thead>
            <tbody>
              {posten.length === 0 ? <tr><td colSpan={7} className="ptd-leeg">Geen kostenposten in deze periode.</td></tr> : null}
              {posten.map((k) => (
                <tr key={k.id} data-onder={k.teltIn === 'uitsluiten' || undefined}>
                  <td>{new Date(k.datum).toLocaleDateString('nl-NL')}</td>
                  <th scope="row">{k.wat}</th>
                  <td>{k.bron}</td>
                  <td>{k.categorieId ? (cats.get(k.categorieId) ?? 'Onbekend') : 'Zonder'}</td>
                  <td>{k.soort === 'vestiging' ? (vest.get(k.vestiging ?? '') ?? 'Vestiging') : SOORT_LABEL[k.soort]}</td>
                  <td data-getal="">{euro(k.excl)}</td>
                  <td data-getal="">{euro(k.btw)}{k.btwAftrekbaar ? '' : ' (niet aftrekbaar)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ptd-sectie" aria-labelledby="kos-terug-kop">
        <div className="ptd-sectiekop"><h2 id="kos-terug-kop">Terugkerende kosten</h2><span>telt vanzelf elke maand of elk jaar mee</span></div>
        <TerugkerendBeheer
          code={link.code}
          posten={terugkerend}
          categorieen={meta.categorieen.filter((c) => c.actief).map((c) => ({ id: c.id, naam: c.naam }))}
          vestigingen={meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))}
          vandaag={vandaag}
        />
      </section>
    </>
  )
}
