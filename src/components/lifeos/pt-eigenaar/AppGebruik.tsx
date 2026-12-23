import type { SupabaseClient } from '@supabase/supabase-js'
import { gebruikOverzicht, STIL_DAGEN } from '@/lib/lifeos/pt-dashboard/app-gebruik'

// Voor Kane en de eigenaren (besluit Kane 23-12-2026): wie gebruikt de app, en
// wie al een week of langer niet? Langst niet actief bovenaan. Leesfout: het
// blok valt weg (de rest van het teamoverzicht werkt gewoon door).

export async function AppGebruik({ admin, userId, team }: { admin: SupabaseClient; userId: string; team: readonly { id: string; naam: string }[] }) {
  const ids = team.map((p) => p.id)
  if (ids.length === 0) return null
  const { data, error } = await admin.from('pt_lead_links').select('persoon_id, laatst_actief_op').eq('user_id', userId).eq('rol', 'pt').in('persoon_id', ids)
  if (error) return null
  const laatst = new Map(((data ?? []) as Array<{ persoon_id: string; laatst_actief_op: string | null }>).map((r) => [r.persoon_id, r.laatst_actief_op]))
  const rijen = gebruikOverzicht(
    team.filter((p) => laatst.has(p.id)).map((p) => ({ id: p.id, naam: p.naam, laatstActiefOp: laatst.get(p.id) ?? null })),
    new Date(),
  )
  if (rijen.length === 0) return null
  const stil = rijen.filter((r) => r.stil).length
  return (
    <section className="ptd-sectie" aria-labelledby="gebruik-kop">
      <div className="ptd-sectiekop">
        <h2 id="gebruik-kop">App-gebruik</h2>
        <span>{stil === 0 ? 'iedereen actief' : `${stil} niet actief (${STIL_DAGEN}+ dagen)`}</span>
      </div>
      <ul className="ptd-lijst">
        {rijen.map((r) => (
          <li key={r.id} className="ptd-rij">
            <div className="ptd-rij-kop">
              <span className="ptd-naam">{r.naam}</span>
              <span className={`ptd-badge${r.stil ? ' ptd-badge--let-op' : ''}`}>{r.label}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="ptd-hint">Laatst in de app gezien. Het bijhouden begon eind december 2026; daarvoor is er niets bekend.</p>
    </section>
  )
}
