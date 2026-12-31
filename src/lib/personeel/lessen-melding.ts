// ─── Personeelsapp: melding als een lesrooster blijft hangen (SERVER-ONLY) ──
// Opdracht Kane 31-12-2026: een mail aan Kane als een groepslesrooster langer
// dan een dag niet is bijgewerkt. Een keer per storing, alle clubs in een mail.

import type { SupabaseClient } from '@supabase/supabase-js'
import { PT_DOMEIN } from '@/lib/fit-factory/domein'
import { MELD_NA, lessenMelding } from './lessen'
import { appPad } from './paden'
import { isVestiging } from './vestigingen'

const TERUGVAL_AFZENDER = 'Fit Factory <onboarding@resend.dev>'

export async function meldVastgelopen(admin: SupabaseClient, userId: string, nu = new Date()): Promise<void> {
  const sleutel = process.env.RESEND_API_KEY?.trim()
  if (!sleutel) return
  // Eerst claimen, zodat twee schermen niet allebei mailen.
  const { data, error } = await admin.from('pa_lesroosters').update({ gemeld_op: nu.toISOString() })
    .eq('user_id', userId).is('gemeld_op', null).lte('mislukt_sinds', new Date(nu.getTime() - MELD_NA).toISOString()).select('vestiging')
  const clubs = (data ?? []).map((r) => r.vestiging).filter(isVestiging)
  if (error || clubs.length === 0) return
  try {
    const [{ Resend }, { ontvanger }] = await Promise.all([import('resend'), import('@/lib/lifeos/pt-coaching/verslag-mail')])
    const mail = lessenMelding(clubs, `https://${PT_DOMEIN}${appPad('lessen', null)}`)
    const r = await new Resend(sleutel).emails.send({ from: process.env.PT_MAIL_VAN?.trim() || TERUGVAL_AFZENDER, to: ontvanger(), subject: mail.onderwerp, text: mail.tekst })
    if (r.error) throw new Error(r.error.name)
  } catch (e) {
    console.error('[personeel] melding over het lesrooster mislukt:', e instanceof Error ? e.message : 'onbekend')
    // Niet gelukt: de claim los, dan probeert de volgende poging het opnieuw.
    await admin.from('pa_lesroosters').update({ gemeld_op: null }).eq('user_id', userId).in('vestiging', clubs)
  }
}
