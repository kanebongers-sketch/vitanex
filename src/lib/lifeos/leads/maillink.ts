// ─── PT-app: maillink aanmaken en gebruiken (SERVER-ONLY) ───────────────────
// Regels en mailtekst in maillink-regels.ts. In de database staat alleen de
// sha256 van het token (tabel pt_wachtwoord_links, migratie 510).

import type { SupabaseClient } from '@supabase/supabase-js'
import { LINK_GELDIG_MS, MAX_LINKS_PER_UUR } from './maillink-regels'
import { nieuwSessieToken, tokenHash } from './pin'
import { zetWachtwoord, type InlogUitkomst, type LeadLink } from './links'

export type Aanvraag = { staat: 'mail'; email: string; token: string; eerste: boolean } | { staat: 'niets' } | { staat: 'db' }

/**
 * Een nieuwe link voor deze persoon, als er een e-mailadres staat en de rem
 * (MAX_LINKS_PER_UUR) niet bereikt is. Oudere links van deze persoon vervallen.
 * Nooit voor een beheerder (die logt in via zijn hoofdaccount).
 */
export async function maakMaillink(admin: SupabaseClient, link: LeadLink, nu: Date): Promise<Aanvraag> {
  if (link.rol === 'beheerder' || !link.email) return { staat: 'niets' }
  const sinds = new Date(nu.getTime() - 60 * 60_000).toISOString()
  const { count, error } = await admin
    .from('pt_wachtwoord_links')
    .select('token_hash', { count: 'exact', head: true })
    .eq('persoon_id', link.persoonId)
    .gte('aangemaakt_op', sinds)
  if (error) return { staat: 'db' }
  if ((count ?? 0) >= MAX_LINKS_PER_UUR) return { staat: 'niets' }
  // Alleen de nieuwste link werkt: ouder dan een uur weg, de rest verloopt nu
  // (die rijen blijven staan zodat ze meetellen voor de rem).
  await admin.from('pt_wachtwoord_links').delete().eq('persoon_id', link.persoonId).lt('aangemaakt_op', sinds)
  await admin.from('pt_wachtwoord_links').update({ verloopt_op: nu.toISOString() }).eq('persoon_id', link.persoonId)
  const token = nieuwSessieToken()
  const { error: fout } = await admin.from('pt_wachtwoord_links').insert({
    token_hash: tokenHash(token),
    persoon_id: link.persoonId,
    verloopt_op: new Date(nu.getTime() + LINK_GELDIG_MS).toISOString(),
    aangemaakt_op: nu.toISOString(),
  })
  if (fout) return { staat: 'db' }
  return { staat: 'mail', email: link.email, token, eerste: !link.wachtwoord }
}

/**
 * Met een geldige link een wachtwoord zetten: de link wordt eerst opgebruikt
 * (hij verloopt meteen, zodat twee verzoeken tegelijk niet allebei slagen),
 * daarna is het wachtwoord actief, elk ander toestel uitgelogd en dit toestel ingelogd.
 */
export async function gebruikMaillink(admin: SupabaseClient, link: LeadLink, token: string, nieuw: string, nu: Date): Promise<InlogUitkomst | { staat: 'link_ongeldig' }> {
  if (link.rol === 'beheerder') return { staat: 'geen_pincode' }
  const { data, error } = await admin
    .from('pt_wachtwoord_links')
    .update({ verloopt_op: new Date(0).toISOString() })
    .eq('token_hash', tokenHash(token))
    .eq('persoon_id', link.persoonId)
    .gt('verloopt_op', nu.toISOString())
    .select('token_hash')
  if (error) return { staat: 'db' }
  if (!Array.isArray(data) || data.length !== 1) return { staat: 'link_ongeldig' }
  return zetWachtwoord(admin, link, nieuw, nu)
}
