import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FactuurUpload } from '@/components/lifeos/pt-financials/FactuurUpload'
import { ImportWizard } from '@/components/lifeos/pt-financials/ImportWizard'
import { KwartaalDoorzetten } from '@/components/lifeos/pt-financials/KwartaalDoorzetten'
import { KwartaalUren, type UrenRijWeergave } from '@/components/lifeos/pt-financials/KwartaalUren'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { factuurAiActief } from '@/lib/lifeos/pt-financials/factuur-ai'
import { euro } from '@/lib/lifeos/pt-financials/geld'
import { haalKwartaal } from '@/lib/lifeos/pt-financials/kwartaal-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { STANDAARD_BONUS, tariefOp } from '@/lib/lifeos/pt-financials/personeel'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'
import { isKwartaal, kwartaalLabel, maandenVan, standaardKwartaal } from '@/lib/lifeos/pt-financials/uren'

// /<naam>/financials/kwartaal — een keer per kwartaal alles invoeren op een
// pagina: uren per PT'er (meteen opgeslagen), de Sportivity-export, de
// facturen, en dan doorzetten naar de cijfers van dat kwartaal.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const bedrag = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','))
const uren = (min: number) => (min === 0 ? '' : String(Math.round((min / 60) * 100) / 100).replace('.', ','))

function vorigeKwartalen(vanaf: string, n: number): string[] {
  const uit: string[] = []
  let [j, q] = [Number(vanaf.slice(0, 4)), Number(vanaf.slice(6))]
  for (let i = 0; i < n; i++) {
    uit.push(`${j}-Q${q}`)
    if (--q === 0) [j, q] = [j - 1, 4]
  }
  return uit
}

export default async function KwartaalPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const t = await finPagina(pt)
  if (!t) return null
  const vandaag = dagSleutelNl(new Date())
  const standaard = standaardKwartaal(vandaag)
  const kwartaal = isKwartaal(zoek.q) && zoek.q <= standaard ? zoek.q : standaard
  const maanden = maandenVan(kwartaal)
  const van = `${maanden[0]}-01`
  const tot = `${maanden[2]}-31`

  const [meta, k, trans, fac] = await Promise.all([
    laadMeta(t.admin, t.link.userId),
    haalKwartaal(t.admin, t.link.userId, kwartaal),
    t.admin.from('pt_fin_transacties').select('bedrag_incl', { count: 'exact' }).eq('user_id', t.link.userId).gte('datum', van).lte('datum', tot).limit(5000),
    t.admin.from('pt_fin_facturen').select('status, factuurdatum').eq('user_id', t.link.userId).neq('status', 'verwijderd').limit(5000),
  ])
  if (!meta || !k || trans.error || fac.error) return <Foutmelding bericht="De gegevens konden niet geladen worden. Vernieuw de pagina." />

  const dicht = maanden.some((m) => meta.afgesloten.includes(m))
  const opPersoon = new Map(k.uren.map((u) => [u.persoonId, u]))
  const rijen: UrenRijWeergave[] = meta.medewerkers.map((m) => {
    const u = opPersoon.get(m.id)
    const tr = tariefOp(m.tarieven, van)
    return {
      persoonId: m.id,
      naam: m.naam,
      vestigingId: u?.vestigingId ?? (m.vestigingen.length === 1 ? m.vestigingen[0] : ''),
      vestigingUitKlanten: m.vestigingUitKlanten,
      binnen: uren(u?.minutenBinnen ?? 0),
      buiten: uren(u?.minutenBuiten ?? 0),
      uurloon: bedrag(tr?.uurloon),
      bonus: bedrag(tr?.bonusPerUur ?? STANDAARD_BONUS),
      opgeslagen: u?.bijgewerktOp ?? null,
    }
  })
  const ingevuld = k.uren.filter((u) => u.minutenBinnen + u.minutenBuiten > 0).length
  const omzet = (trans.data ?? []).reduce((s, r) => s + Number(r.bedrag_incl), 0)
  const inKwartaal = (fac.data ?? []).filter((f) => f.factuurdatum && f.factuurdatum >= van && f.factuurdatum <= tot)
  const teControleren = (fac.data ?? []).filter((f) => f.status === 'geupload' || f.status === 'te_controleren').length
  const goedgekeurd = inKwartaal.filter((f) => f.status === 'goedgekeurd').length

  const open: string[] = []
  if (ingevuld < meta.medewerkers.length) open.push(`${meta.medewerkers.length - ingevuld} PT'ers zonder uren`)
  if ((trans.count ?? 0) === 0) open.push('geen Sportivity-gegevens in dit kwartaal')
  if (teControleren > 0) open.push(`${teControleren} facturen nog te controleren`)

  const [jaar, q] = [kwartaal.slice(0, 4), kwartaal.slice(6)]
  const basis = `/${t.link.code}/financials`
  const vestigingen = meta.vestigingen.filter((v) => v.actief).map((v) => ({ id: v.id, naam: v.naam }))

  return (
    <>
      <form className="finx-filters" method="get" action={`${basis}/kwartaal`}>
        <label><span>Kwartaal</span>
          <select name="q" defaultValue={kwartaal}>
            {vorigeKwartalen(standaard, 6).map((x) => <option key={x} value={x}>{kwartaalLabel(x)}</option>)}
          </select>
        </label>
        <button type="submit" className="ptd-knop">Open</button>
      </form>
      <p className="finx-periode">
        {kwartaalLabel(kwartaal)}
        {k.doorgezet ? <span className="ptd-badge">Doorgezet {new Date(k.doorgezet.op).toLocaleDateString('nl-NL')} door {k.doorgezet.door}</span> : null}
        {dicht ? <span className="ptd-badge">Afgesloten</span> : null}
      </p>

      <section className="ptd-sectie" aria-labelledby="kw-1">
        <div className="ptd-sectiekop"><h2 id="kw-1">1. Uren per PT&apos;er</h2><span>{ingevuld} van {meta.medewerkers.length} ingevuld · alles wordt meteen opgeslagen</span></div>
        {dicht ? <p className="ptd-hint">Dit kwartaal is (deels) afgesloten. Heropen de maand bij <Link className="ptd-link" href={`${basis}/rapportages`}>Rapportages</Link> om iets te wijzigen.</p> : null}
        <KwartaalUren code={t.link.code} instellingen={`${basis}/instellingen`} kwartaal={kwartaal} rijen={rijen} vestigingen={vestigingen} dicht={dicht} />
        <p className="ptd-hint">Binnen: alleen bonus. Buiten: loon plus bonus. Loon en bonus per PT&apos;er stel je een keer in bij <Link className="ptd-link" href={`${basis}/instellingen`}>Instellingen</Link>. Deze uren zijn de enige bron voor de personeelskosten; ze staan los van de sessies in de PT-app. Alleen de vestiging is vooraf ingevuld (waar de klanten van de PT&apos;er zitten).</p>
      </section>

      <section className="ptd-sectie" aria-labelledby="kw-2">
        <div className="ptd-sectiekop"><h2 id="kw-2">2. Sportivity-export (inkomsten)</h2><span>{trans.count ?? 0} incasso&apos;s · {euro(omzet)} incl. btw in dit kwartaal</span></div>
        <ImportWizard code={t.link.code} vestigingen={Object.fromEntries(meta.vestigingen.map((v) => [v.id, v.naam]))} />
      </section>

      <section className="ptd-sectie" aria-labelledby="kw-3">
        <div className="ptd-sectiekop"><h2 id="kw-3">3. Facturen en kosten</h2><span>{goedgekeurd} goedgekeurd in dit kwartaal</span></div>
        <FactuurUpload code={t.link.code} aiAan={factuurAiActief()} />
        {teControleren > 0 ? <p className="ptd-hint">{teControleren} {teControleren === 1 ? 'factuur wacht' : 'facturen wachten'} op controle: <Link className="ptd-link" href={`${basis}/facturen`}>controleren en goedkeuren</Link>. Vaste kosten (huur, software) voer je een keer in bij <Link className="ptd-link" href={`${basis}/kosten`}>Kostenoverzicht</Link>.</p> : <p className="ptd-hint">Vaste kosten (huur, software) voer je een keer in bij <Link className="ptd-link" href={`${basis}/kosten`}>Kostenoverzicht</Link>; die tellen vanzelf elke maand mee.</p>}
      </section>

      <section className="ptd-sectie" aria-labelledby="kw-4">
        <div className="ptd-sectiekop"><h2 id="kw-4">4. Doorzetten</h2></div>
        <p className="ptd-hint">{open.length ? `Nog open: ${open.join(', ')}.` : 'Alles is ingevuld.'} Doorzetten opent de cijfers van {kwartaalLabel(kwartaal)}.</p>
        <KwartaalDoorzetten code={t.link.code} kwartaal={kwartaal} naar={`${basis}?periode=kwartaal&jaar=${jaar}&kwartaal=${q}`} open={open} />
      </section>
    </>
  )
}
