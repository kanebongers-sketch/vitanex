import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ImportWizard } from '@/components/lifeos/pt-financials/ImportWizard'
import { KoppelLijst, type KoppelKlant } from '@/components/lifeos/pt-financials/KoppelLijst'
import { euro } from '@/lib/lifeos/pt-financials/geld'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/import — Sportivity-import, importhistorie en klant-PT-koppelingen.

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const TABS = [
  { sleutel: 'importeren', label: 'Importeren' },
  { sleutel: 'historie', label: 'Importhistorie' },
  { sleutel: 'koppelen', label: "Klanten en PT'ers" },
] as const

export default async function ImportPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const t = await finPagina(pt)
  if (!t) return null
  const tab = TABS.find((x) => x.sleutel === zoek.tab)?.sleutel ?? 'importeren'
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return <Foutmelding bericht="De gegevens konden niet geladen worden. Vernieuw de pagina." />
  const vestigingen = Object.fromEntries(meta.vestigingen.map((v) => [v.id, v.naam]))

  return (
    <>
      <div className="finx-tabs" role="tablist">
        {TABS.map((x) => (
          <Link key={x.sleutel} role="tab" aria-selected={tab === x.sleutel} href={`/${t.link.code}/financials/import?tab=${x.sleutel}`}>{x.label}</Link>
        ))}
      </div>
      {tab === 'importeren' ? <ImportWizard code={t.link.code} vestigingen={vestigingen} /> : null}
      {tab === 'historie' ? <Historie admin={t.admin} userId={t.link.userId} /> : null}
      {tab === 'koppelen' ? <Koppelen admin={t.admin} userId={t.link.userId} code={t.link.code} pts={meta.medewerkers.map((m) => ({ id: m.id, naam: m.naam }))} /> : null}
    </>
  )
}

async function Historie({ admin, userId }: { admin: import('@supabase/supabase-js').SupabaseClient; userId: string }) {
  const { data, error } = await admin.from('pt_fin_imports').select('id, bestandsnaam, geupload_op, geupload_door, regels, nieuw, dubbel, overgeslagen, omzet_incl, fouten').eq('user_id', userId).order('geupload_op', { ascending: false }).limit(200)
  if (error) return <Foutmelding bericht="De importhistorie kon niet geladen worden." />
  if (!data || data.length === 0) return <p className="ptd-leeg">Nog geen imports.</p>
  return (
    <section className="ptd-sectie" aria-labelledby="hist-kop">
      <div className="ptd-sectiekop"><h2 id="hist-kop">Importhistorie</h2><span>{data.length} imports</span></div>
      <div className="ptd-scroll">
        <table className="ptd-tabel finx-tabel">
          <thead><tr><th>Bestand</th><th>Geüpload</th><th>Door</th><th>Regels</th><th>Nieuw</th><th>Dubbel</th><th>Telt niet</th><th>Omzet (incl. btw)</th><th>Fouten</th></tr></thead>
          <tbody>
            {data.map((i) => {
              const fouten = Array.isArray(i.fouten) ? (i.fouten as { regel: number; klant: string; reden: string }[]) : []
              return (
                <tr key={i.id}>
                  <th scope="row">{i.bestandsnaam}</th>
                  <td>{new Date(i.geupload_op).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td>{i.geupload_door}</td>
                  <td>{i.regels}</td>
                  <td>{i.nieuw}</td>
                  <td>{i.dubbel}</td>
                  <td>{i.overgeslagen}</td>
                  <td>{euro(Number(i.omzet_incl))}</td>
                  <td>
                    {fouten.length === 0 ? '–' : (
                      <details><summary>{fouten.length}</summary><ul className="finx-foutlijst">{fouten.slice(0, 50).map((f, n) => <li key={n}>Regel {f.regel}: {f.klant || 'onbekend'}, {f.reden}</li>)}</ul></details>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

async function Koppelen({ admin, userId, code, pts }: { admin: import('@supabase/supabase-js').SupabaseClient; userId: string; code: string; pts: { id: string; naam: string }[] }) {
  const [tr, kop] = await Promise.all([
    admin.from('pt_fin_transacties').select('klant_sleutel, klant_naam, datum, bedrag_incl').eq('user_id', userId).order('datum'),
    admin.from('pt_fin_koppelingen').select('klant_sleutel, persoon_id, bron').eq('user_id', userId).is('geldig_tot', null),
  ])
  if (tr.error || kop.error) return <Foutmelding bericht="De klanten konden niet geladen worden." />
  const open = new Map((kop.data ?? []).map((k) => [k.klant_sleutel, k]))
  const perKlant = new Map<string, KoppelKlant>()
  for (const r of tr.data ?? []) {
    const k = perKlant.get(r.klant_sleutel) ?? { sleutel: r.klant_sleutel, naam: r.klant_naam, omzetIncl: 0, eersteDatum: r.datum, persoonId: open.get(r.klant_sleutel)?.persoon_id ?? null, bron: open.get(r.klant_sleutel)?.bron ?? null }
    k.omzetIncl += Number(r.bedrag_incl)
    perKlant.set(r.klant_sleutel, k)
  }
  const klanten = [...perKlant.values()].sort((a, b) => Number(a.persoonId !== null) - Number(b.persoonId !== null) || a.naam.localeCompare(b.naam, 'nl'))
  const zonder = klanten.filter((k) => !k.persoonId).length
  return (
    <section className="ptd-sectie" aria-labelledby="kop-kop">
      <div className="ptd-sectiekop"><h2 id="kop-kop">Klanten en PT&apos;ers</h2><span>{zonder === 0 ? 'iedereen gekoppeld' : `${zonder} nog niet gekoppeld`}</span></div>
      <KoppelLijst code={code} klanten={klanten} pts={pts} />
    </section>
  )
}
