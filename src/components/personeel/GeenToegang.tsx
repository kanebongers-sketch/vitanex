import { notFound } from 'next/navigation'
import { LAAG_LABEL, ONDERDEEL, type Onderdeel } from '@/lib/personeel/lagen'
import type { Plek } from '@/lib/personeel/notities'
import type { Toegang } from '@/lib/personeel/toegang'
import { Schil } from './Schil'

// Een laag die dit onderdeel niet ziet: een 404. Alleen Kane ziet bij "Bekijk
// als" waarom.

export function GeenToegang({ toegang, onderdeel, club }: { toegang: Toegang; onderdeel: Onderdeel; club: Plek | null }) {
  if (!toegang.kane) notFound()
  return (
    <Schil toegang={toegang} actief={null} club={club}>
      <section className="pa-leeg">
        <h1>{ONDERDEEL[onderdeel].titel}</h1>
        <p>Een {LAAG_LABEL[toegang.sessie.laag].toLowerCase()} ziet dit onderdeel niet{onderdeel === 'pt' ? ', alleen een personal trainer' : ''}. Een medewerker krijgt hier een 404.</p>
      </section>
    </Schil>
  )
}
