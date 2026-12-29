// ─── PT Financials — auditlog (SERVER-ONLY) ─────────────────────────────────
// Elke wijziging met financiële gevolgen: wie, wat, wanneer. Alleen toevoegen;
// de database weigert wijzigen en wissen (trigger, migratie 507). Een mislukte
// logregel stopt de actie niet, maar komt wel in het serverlog.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'

export type AuditActie =
  | 'import_geupload' | 'import_bevestigd'
  | 'koppeling_gemaakt' | 'koppeling_gecorrigeerd'
  | 'tarief_gewijzigd' | 'medewerker_gewijzigd' | 'werktijden_gewijzigd'
  | 'vestiging_toegevoegd' | 'vestiging_gewijzigd'
  | 'factuur_geupload' | 'factuur_gewijzigd' | 'factuur_goedgekeurd' | 'factuur_verwijderd'
  | 'categorie_gewijzigd' | 'terugkerend_gewijzigd'
  | 'periode_afgesloten' | 'periode_heropend'
  | 'instellingen_gewijzigd' | 'export_gemaakt'
  | 'uren_gewijzigd' | 'kwartaal_doorgezet'

export const AUDIT_LABEL: Record<AuditActie, string> = {
  import_geupload: 'Sportivity-bestand geüpload',
  import_bevestigd: 'Sportivity-import bevestigd',
  koppeling_gemaakt: 'Klant aan PT\'er gekoppeld',
  koppeling_gecorrigeerd: 'Koppeling klant en PT\'er gecorrigeerd',
  tarief_gewijzigd: 'Tarief gewijzigd',
  medewerker_gewijzigd: 'Medewerker gewijzigd',
  werktijden_gewijzigd: 'Werktijden gewijzigd',
  vestiging_toegevoegd: 'Vestiging toegevoegd',
  vestiging_gewijzigd: 'Vestiging gewijzigd',
  factuur_geupload: 'Factuur geüpload',
  factuur_gewijzigd: 'Factuur aangepast',
  factuur_goedgekeurd: 'Factuur goedgekeurd',
  factuur_verwijderd: 'Factuur verwijderd',
  categorie_gewijzigd: 'Kostencategorie gewijzigd',
  terugkerend_gewijzigd: 'Terugkerende kosten gewijzigd',
  periode_afgesloten: 'Periode afgesloten',
  periode_heropend: 'Periode heropend',
  instellingen_gewijzigd: 'Instellingen gewijzigd',
  export_gemaakt: 'Export gemaakt',
  uren_gewijzigd: 'Kwartaaluren ingevuld',
  kwartaal_doorgezet: 'Kwartaal doorgezet',
}

export async function logAudit(
  admin: SupabaseClient,
  link: Pick<LeadLink, 'userId' | 'naam' | 'rol'>,
  actie: AuditActie,
  onderwerp: string,
  onderwerpId: string | null,
  details: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await admin.from('pt_fin_audit').insert({
    user_id: link.userId, wie: link.naam, rol: link.rol, actie, onderwerp, onderwerp_id: onderwerpId, details,
  })
  if (error) console.error('[pt-fin-audit] logregel mislukt', actie, error.message)
}
