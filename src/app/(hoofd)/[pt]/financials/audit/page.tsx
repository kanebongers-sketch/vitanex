import Link from 'next/link'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { AUDIT_LABEL, type AuditActie } from '@/lib/lifeos/pt-financials/audit'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/audit — elke wijziging met financiele gevolgen: wie, wat,
// wanneer, met de gegevens van voor en na. De database staat wijzigen en
// wissen van regels niet toe (migratie 507).

interface Props {
  params: Promise<{ pt: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const PER_PAGINA = 50

function een(v: string | string[] | undefined): string | undefined {
  return typeof v === 'string' ? v : Array.isArray(v) ? v[0] : undefined
}

function details(d: unknown): string | null {
  if (typeof d !== 'object' || d === null || Object.keys(d).length === 0) return null
  const t = JSON.stringify(d, null, 2)
  return t.length > 4000 ? `${t.slice(0, 4000)}\n…` : t
}

export default async function AuditPagina({ params, searchParams }: Props) {
  const [{ pt }, zoek] = await Promise.all([params, searchParams])
  const t = await finPagina(pt)
  if (!t) return null
  const actieRuw = een(zoek.actie)
  const actie = actieRuw && actieRuw in AUDIT_LABEL ? (actieRuw as AuditActie) : null
  const pagina = Math.max(1, Math.min(1000, Number(een(zoek.pagina)) || 1))

  let q = t.admin.from('pt_fin_audit').select('id, wie, rol, actie, onderwerp, details, op', { count: 'exact' }).eq('user_id', t.link.userId)
  if (actie) q = q.eq('actie', actie)
  const { data, count, error } = await q.order('op', { ascending: false }).range((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA - 1)
  if (error) return <Foutmelding bericht="Het auditlog kon niet geladen worden." />
  const totaal = count ?? 0
  const basis = `/${t.link.code}/financials/audit`
  const link = (p: number) => `${basis}?${new URLSearchParams({ ...(actie ? { actie } : {}), pagina: String(p) })}`

  return (
    <section className="ptd-sectie" aria-labelledby="audit-kop">
      <div className="ptd-sectiekop"><h2 id="audit-kop">Auditlog</h2><span>{totaal} regels</span></div>
      <form className="finx-filters" method="get" action={basis}>
        <label className="finx-veld"><span>Soort wijziging</span>
          <select name="actie" defaultValue={actie ?? ''}>
            <option value="">Alles</option>
            {(Object.keys(AUDIT_LABEL) as AuditActie[]).map((a) => <option key={a} value={a}>{AUDIT_LABEL[a]}</option>)}
          </select>
        </label>
        <button type="submit" className="ptd-knop">Toon</button>
      </form>
      <ul className="ptd-lijst ptd-lijst--rij">
        {(data ?? []).length === 0 ? <li className="ptd-leeg">Nog niets gelogd.</li> : null}
        {(data ?? []).map((r) => {
          const d = details(r.details)
          return (
            <li key={r.id} className="ptd-rij">
              <div className="ptd-rij-kop">
                <span className="ptd-naam">{AUDIT_LABEL[r.actie as AuditActie] ?? r.actie}</span>
                <span className="finx-meta">{new Date(r.op).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' })}</span>
              </div>
              <p className="ptd-meta"><span>{r.onderwerp}</span><span>{r.wie} ({r.rol})</span></p>
              {d ? <details className="finx-sub-details"><summary>Gegevens</summary><pre className="finx-pre">{d}</pre></details> : null}
            </li>
          )
        })}
      </ul>
      {totaal > PER_PAGINA ? (
        <nav className="ptd-acties" aria-label="Pagina's">
          {pagina > 1 ? <Link className="ptd-knop" href={link(pagina - 1)}>Nieuwer</Link> : null}
          <span className="finx-meta">Pagina {pagina} van {Math.ceil(totaal / PER_PAGINA)}</span>
          {pagina * PER_PAGINA < totaal ? <Link className="ptd-knop" href={link(pagina + 1)}>Ouder</Link> : null}
        </nav>
      ) : null}
    </section>
  )
}
