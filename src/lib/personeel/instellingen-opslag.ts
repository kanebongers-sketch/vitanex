// ─── Personeelsapp: instellingen per club lezen (SERVER-ONLY) ───────────────

import { cache } from 'react'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { leesUit, type UitPerClub } from './instellingen'

/** Wat er per club uit staat. Lukt lezen niet, dan staat alles aan: dit is een voorkeur, geen beveiliging. */
export const haalUit = cache(async (): Promise<UitPerClub> => {
  const { data, error } = await createLifeosAdminClient().from('pa_vestigingen').select('vestiging, onderdelen_uit').eq('user_id', lifeosUserId())
  return error || !Array.isArray(data) ? {} : leesUit(data)
})
