import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FactuurControle, type ControleFactuur } from '@/components/lifeos/pt-financials/FactuurControle'
import { FactuurUpload } from '@/components/lifeos/pt-financials/FactuurUpload'
import { STATUS_LABEL, watOntbreekt } from '@/lib/lifeos/pt-financials/factuur'
import { factuurAiActief } from '@/lib/lifeos/pt-financials/factuur-ai'
import { haalFacturen, type FactuurRij } from '@/lib/lifeos/pt-financials/factuur-opslag'
import { euro } from '@/lib/lifeos/pt-financials/geld'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { haalTerugkerend } from '@/lib/lifeos/pt-financials/terugkerend-opslag'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/facturen — upload, controle en goedkeuring van inkoopfacturen.
// Alleen een goedgekeurde factuur telt mee in de cijfers.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const TABS = [
  { sleutel: 'controle', label: 'Te controleren' },
  { sleutel: 'goedgekeurd', label: 'Goedgekeurd' },
  { sleutel: 'handmatig', label: 'Zonder bestand toevoegen' },
] as const

const LEEG: ControleFactuur = {
  id: null, status: 'nieuw', heeftBestand: false, bestandsnaam: null, aiVoorstel: null, leverancier: null, factuurnummer: null, factuurdatum: null, vervaldatum: null,
  excl: null, btwBp: 2100, btw: null, incl: null, omschrijving: null, categorieId: null, soort: 'algemeen', vestigingId: null, btwAftrekbaar: true, terugkerend: 'eenmalig',
}

export default async function FacturenPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const t = await finPagina(pt)
  if (!t) return null
  const tab = TABS.find((x) => x.sleutel === zoek.tab)?.sleutel ?? 'controle'
  const [meta, facturen, posten] = await Promise.all([laadMeta(t.admin, t.link.userId), haalFacturen(t.admin, t.link.userId), haalTerugkerend(t.admin, t.link.userId)])
  if (!meta || !facturen || !posten) return <Foutmelding bericht="De facturen konden niet geladen worden. Vernieuw de pagina." />
  const cats = meta.categorieen.filter((c) => c.actief).map((c) => ({ id: c.id, naam: c.naam }))
  const ves = meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))
  const actievePosten = posten.filter((p) => p.actief && !p.eind).map((p) => ({ id: p.id, omschrijving: p.omschrijving }))
  const catNaam = new Map(meta.categorieen.map((c) => [c.id, c.naam]))
  const teControleren = facturen.filter((f) => f.status !== 'goedgekeurd')
  const goedgekeurd = facturen.filter((f) => f.status === 'goedgekeurd').sort((a, b) => (b.factuurdatum ?? '').localeCompare(a.factuurdatum ?? ''))
  const ai = factuurAiActief()

  const kaart = (f: FactuurRij) => (
    <li key={f.id} className="ptd-rij">
      <details open={tab === 'controle' && teControleren.length <= 3}>
        <summary className="finx-medewerker-kop">
          <span className="ptd-naam">{f.leverancier ?? f.bestandsnaam ?? 'Factuur'}</span>
          <span className="ptd-badge">{STATUS_LABEL[f.status]}</span>
          <span className="finx-meta">
            {[f.factuurnummer, f.factuurdatum, f.incl !== null ? euro(f.incl) : null, f.categorieId ? catNaam.get(f.categorieId) : null].filter(Boolean).join(' · ')}
            {f.status !== 'goedgekeurd' && watOntbreekt(f).length > 0 ? ` · nog in te vullen: ${watOntbreekt(f).join(', ')}` : ''}
            {f.status === 'goedgekeurd' ? ` · goedgekeurd door ${f.goedgekeurdDoor}` : ''}
          </span>
        </summary>
        <FactuurControle code={t.link.code} f={f} categorieen={cats} vestigingen={ves} posten={actievePosten} />
      </details>
    </li>
  )

  return (
    <>
      <div className="finx-tabs" role="tablist">
        {TABS.map((x) => (
          <Link key={x.sleutel} role="tab" aria-selected={tab === x.sleutel} href={`/${t.link.code}/financials/facturen?tab=${x.sleutel}`}>
            {x.label}{x.sleutel === 'controle' && teControleren.length > 0 ? ` (${teControleren.length})` : ''}
          </Link>
        ))}
      </div>

      {tab === 'controle' ? (
        <>
          <section className="ptd-sectie" aria-labelledby="fac-up-kop">
            <div className="ptd-sectiekop"><h2 id="fac-up-kop">Facturen uploaden</h2></div>
            <FactuurUpload code={t.link.code} aiAan={ai} />
            <p className="ptd-hint">
              {ai
                ? 'Na het uploaden worden leverancier, nummer, datums, bedragen, btw en categorie automatisch uitgelezen. Dat is een voorstel: controleer en keur zelf goed.'
                : 'Automatisch uitlezen staat uit; na het uploaden vul je de gegevens zelf in. Het originele bestand wordt altijd bewaard.'}{' '}
              Een bestand dat al eerder is geüpload wordt geweigerd, en een factuur met hetzelfde nummer van dezelfde leverancier ook.
            </p>
          </section>
          <section className="ptd-sectie" aria-labelledby="fac-ctl-kop">
            <div className="ptd-sectiekop"><h2 id="fac-ctl-kop">Te controleren</h2><span>{teControleren.length}</span></div>
            {teControleren.length === 0 ? <p className="ptd-leeg">Niets te controleren.</p> : <ul className="ptd-lijst">{teControleren.map(kaart)}</ul>}
          </section>
        </>
      ) : null}

      {tab === 'goedgekeurd' ? (
        <section className="ptd-sectie" aria-labelledby="fac-ok-kop">
          <div className="ptd-sectiekop"><h2 id="fac-ok-kop">Goedgekeurd</h2><span>{goedgekeurd.length} · {euro(goedgekeurd.reduce((s, f) => s + (f.excl ?? 0), 0))} excl. btw</span></div>
          {goedgekeurd.length === 0 ? <p className="ptd-leeg">Nog geen goedgekeurde facturen.</p> : <ul className="ptd-lijst">{goedgekeurd.map(kaart)}</ul>}
        </section>
      ) : null}

      {tab === 'handmatig' ? (
        <section className="ptd-sectie" aria-labelledby="fac-hand-kop">
          <div className="ptd-sectiekop"><h2 id="fac-hand-kop">Factuur zonder bestand</h2></div>
          <p className="ptd-hint">Voor een bon of factuur die je niet als bestand hebt. Daarna staat hij bij Te controleren om goed te keuren.</p>
          <FactuurControle code={t.link.code} f={LEEG} categorieen={cats} vestigingen={ves} posten={actievePosten} />
        </section>
      ) : null}
    </>
  )
}
