// ─── Personeelsapp: melding als een lesrooster blijft hangen (SERVER-ONLY) ──
// Opdracht Kane 31-12-2026: een mail aan Kane als een groepslesrooster langer
// dan een dag niet is bijgewerkt, en hetzelfde voor de clubinfo van de website.
// Een keer per storing, alles in een mail.

import type { SupabaseClient } from '@supabase/supabase-js'
import { PT_DOMEIN } from '@/lib/fit-factory/domein'
import { MELD_NA, lessenMelding } from './lessen'
import { appPad } from './paden'
import { isVestiging } from './vestigingen'
import { isWebsleutel, webMelding } from './webinfo'

const TERUGVAL_AFZENDER = 'Fit Factory <onboarding@resend.dev>'

interface Bron<T extends string> {
  tabel: string
  kolom: string
  geldig: (v: unknown) => v is T
  mail: (namen: readonly T[]) => { onderwerp: string; tekst: string }
}

async function meld<T extends string>(admin: SupabaseClient, userId: string, { tabel, kolom, geldig, mail }: Bron<T>, nu: Date): Promise<void> {
  const sleutel = process.env.RESEND_API_KEY?.trim()
  if (!sleutel) return
  // Eerst claimen, zodat twee schermen niet allebei mailen.
  const { data, error } = await admin.from(tabel).update({ gemeld_op: nu.toISOString() })
    .eq('user_id', userId).is('gemeld_op', null).lte('mislukt_sinds', new Date(nu.getTime() - MELD_NA).toISOString()).select(kolom)
  const namen = ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => r[kolom]).filter(geldig)
  if (error || namen.length === 0) return
  try {
    const [{ Resend }, { ontvanger }] = await Promise.all([import('resend'), import('@/lib/lifeos/pt-coaching/verslag-mail')])
    const { onderwerp, tekst } = mail(namen)
    const r = await new Resend(sleutel).emails.send({ from: process.env.PT_MAIL_VAN?.trim() || TERUGVAL_AFZENDER, to: ontvanger(), subject: onderwerp, text: tekst })
    if (r.error) throw new Error(r.error.name)
  } catch (e) {
    console.error(`[personeel] melding over ${tabel} mislukt:`, e instanceof Error ? e.message : 'onbekend')
    // Niet gelukt: de claim los, dan probeert de volgende poging het opnieuw.
    await admin.from(tabel).update({ gemeld_op: null }).eq('user_id', userId).in(kolom, namen)
  }
}

export function meldVastgelopen(admin: SupabaseClient, userId: string, nu = new Date()): Promise<void> {
  return meld(admin, userId, { tabel: 'pa_lesroosters', kolom: 'vestiging', geldig: isVestiging, mail: (v) => lessenMelding(v, `https://${PT_DOMEIN}${appPad('lessen', null)}`) }, nu)
}

export function meldWebinfo(admin: SupabaseClient, userId: string, nu = new Date()): Promise<void> {
  return meld(admin, userId, { tabel: 'pa_webinfo', kolom: 'sleutel', geldig: isWebsleutel, mail: (s) => webMelding(s, `https://${PT_DOMEIN}${appPad('clubinfo', null)}`) }, nu)
}
