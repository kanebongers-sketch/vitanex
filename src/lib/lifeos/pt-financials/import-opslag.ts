// ─── PT Financials — Sportivity-import verwerken (SERVER-ONLY) ──────────────
// Twee stappen: `analyseer` (niets opslaan, alleen laten zien wat er gebeurt)
// en `bevestig` (origineel bewaren, import en transacties opslaan). Dubbel is
// dubbel op twee niveaus: hetzelfde bestand (sha256) en dezelfde regel
// (vingerafdruk, uniek in de database). Een regel in een afgesloten maand wordt
// overgeslagen en gemeld. Koppelingen aan PT'ers: alleen een unieke, exacte
// naam uit de PT-app wordt automatisch gekoppeld; de rest handmatig.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { XlsxFout } from '@/lib/club/leden/import/xlsx'
import { ruweCsv, ruweXlsx } from './tabel-lezen'
import { logAudit } from './audit'
import type { Vestiging } from './opslag'
import { bestandHash, herkenKolommen, klantSleutel, leesRegels, vestigingVan, zoekKopregel, type Kolommen, type Opties, type Regel, type Tabel } from './sportivity'

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024
const BUCKET = 'pt-financials'

export type LeesUitslag = { ok: true; tabel: Tabel } | { ok: false; fout: string }

export async function leesBestand(naam: string, bytes: Uint8Array): Promise<LeesUitslag> {
  if (bytes.length > MAX_IMPORT_BYTES) return { ok: false, fout: 'Dit bestand is groter dan 10 MB.' }
  try {
    if (/\.xls$/i.test(naam)) return { ok: false, fout: 'Een oud .xls-bestand kan niet worden gelezen. Open het in Excel en sla het op als .xlsx (of CSV), en upload dat.' }
    if (/\.xlsx$/i.test(naam)) {
      const t = await ruweXlsx(bytes)
      return { ok: true, tabel: zoekKopregel(t.rijen, t.regels) }
    }
    if (/\.(csv|txt)$/i.test(naam)) {
      const t = ruweCsv(bytes)
      return { ok: true, tabel: zoekKopregel(t.rijen, t.regels) }
    }
    return { ok: false, fout: 'Kies een .xlsx- of .csv-bestand.' }
  } catch (e) {
    return { ok: false, fout: e instanceof XlsxFout ? e.message : 'Het bestand kon niet worden gelezen.' }
  }
}

export interface Analyse {
  sha256: string
  alGeimporteerd: { op: string; door: string } | null
  koppen: string[]
  kolommen: Kolommen
  regels: (Regel & { staat: 'nieuw' | 'bestaat' | 'niet' | 'afgesloten'; vestigingId: string | null })[]
  totaal: { regels: number; nieuw: number; bestaat: number; niet: number; afgesloten: number; omzetNieuw: number }
  statussen: string[]
}

export async function analyseer(
  admin: SupabaseClient,
  userId: string,
  bytes: Uint8Array,
  tabel: Tabel,
  kolommen: Kolommen | null,
  opties: Opties,
  vestigingen: readonly Vestiging[],
  afgesloten: readonly string[],
): Promise<Analyse | null> {
  const sha256 = bestandHash(bytes)
  const k = kolommen ?? herkenKolommen(tabel.koppen)
  const regels = leesRegels(tabel, k, opties)
  const vingers = regels.map((r) => r.vingerafdruk).filter((v): v is string => v !== null)
  const [eerder, bestaand] = await Promise.all([
    admin.from('pt_fin_imports').select('geupload_op, geupload_door').eq('user_id', userId).eq('sha256', sha256).maybeSingle(),
    vingers.length > 0 ? admin.from('pt_fin_transacties').select('vingerafdruk').eq('user_id', userId).in('vingerafdruk', vingers) : Promise.resolve({ data: [], error: null }),
  ])
  if (eerder.error || bestaand.error) return null
  const al = new Set((bestaand.data ?? []).map((r: { vingerafdruk: string }) => r.vingerafdruk))
  const dicht = new Set(afgesloten)
  const uit = regels.map((r) => {
    const vestigingId = vestigingVan(r.vestigingTekst, vestigingen)
    const staat: Analyse['regels'][number]['staat'] = !r.telt ? 'niet' : r.vingerafdruk && al.has(r.vingerafdruk) ? 'bestaat' : r.datum && dicht.has(r.datum.slice(0, 7)) ? 'afgesloten' : 'nieuw'
    return { ...r, staat, vestigingId }
  })
  const nieuw = uit.filter((r) => r.staat === 'nieuw')
  return {
    sha256,
    alGeimporteerd: eerder.data ? { op: eerder.data.geupload_op, door: eerder.data.geupload_door } : null,
    koppen: tabel.koppen,
    kolommen: k,
    regels: uit,
    totaal: {
      regels: uit.length,
      nieuw: nieuw.length,
      bestaat: uit.filter((r) => r.staat === 'bestaat').length,
      niet: uit.filter((r) => r.staat === 'niet').length,
      afgesloten: uit.filter((r) => r.staat === 'afgesloten').length,
      omzetNieuw: nieuw.reduce((s, r) => s + (r.bedragIncl ?? 0), 0),
    },
    statussen: [...new Set(regels.map((r) => r.status).filter((s): s is string => !!s))].sort(),
  }
}

export type BevestigUitslag = { ok: true; importId: string; nieuw: number; dubbel: number; gekoppeld: number } | { ok: false; fout: string; status: number }

export async function bevestig(admin: SupabaseClient, link: LeadLink, naam: string, bytes: Uint8Array, a: Analyse): Promise<BevestigUitslag> {
  if (a.alGeimporteerd) return { ok: false, fout: `Dit bestand is al geïmporteerd op ${new Date(a.alGeimporteerd.op).toLocaleDateString('nl-NL')} door ${a.alGeimporteerd.door}.`, status: 409 }
  const ext = /\.([a-z0-9]+)$/i.exec(naam)?.[1]?.toLowerCase() ?? 'bin'
  const pad = `${link.userId}/imports/${a.sha256}.${ext}`
  const opslag = await admin.storage.from(BUCKET).upload(pad, bytes, { upsert: false, contentType: ext === 'csv' ? 'text/csv' : 'application/octet-stream' })
  if (opslag.error && !/exists|duplicate/i.test(opslag.error.message)) return { ok: false, fout: 'Het originele bestand kon niet worden bewaard. Er is niets geïmporteerd.', status: 502 }

  const fouten = a.regels.filter((r) => r.staat === 'niet' || r.staat === 'afgesloten').slice(0, 500).map((r) => ({ regel: r.regel, klant: r.klantNaam, reden: r.staat === 'afgesloten' ? 'Periode is afgesloten' : r.reden }))
  const imp = await admin
    .from('pt_fin_imports')
    .insert({ user_id: link.userId, bestandsnaam: naam.slice(0, 200), pad, sha256: a.sha256, grootte: bytes.length, geupload_door: link.naam, regels: a.totaal.regels, kolommen: a.kolommen, fouten })
    .select('id')
    .single()
  if (imp.error || !imp.data) return { ok: false, fout: imp.error && /duplicate|unique/i.test(imp.error.message) ? 'Dit bestand is al geïmporteerd.' : 'De import kon niet worden opgeslagen.', status: imp.error && /duplicate|unique/i.test(imp.error.message) ? 409 : 502 }
  const importId = imp.data.id as string

  const nieuw = a.regels.filter((r) => r.staat === 'nieuw' && r.vingerafdruk && r.datum && r.bedragIncl !== null)
  let ingevoegd = 0
  let omzet = 0
  for (let i = 0; i < nieuw.length; i += 500) {
    const stuk = nieuw.slice(i, i + 500)
    const { data, error } = await admin
      .from('pt_fin_transacties')
      .upsert(
        stuk.map((r) => ({
          user_id: link.userId, import_id: importId, vingerafdruk: r.vingerafdruk, datum: r.datum, klant_naam: r.klantNaam.slice(0, 200), klant_sleutel: r.klantSleutel,
          abonnement: r.abonnement?.slice(0, 200) ?? null, vestiging_id: r.vestigingId, vestiging_tekst: r.vestigingTekst?.slice(0, 200) ?? null,
          bedrag_incl: r.bedragIncl, btw_bp: r.btwBp, status: r.status?.slice(0, 80) ?? null,
        })),
        { onConflict: 'user_id,vingerafdruk', ignoreDuplicates: true },
      )
      .select('bedrag_incl')
    if (error) return { ok: false, fout: 'Een deel van de regels kon niet worden opgeslagen. Controleer de importhistorie.', status: 502 }
    ingevoegd += (data ?? []).length
    omzet += (data ?? []).reduce((s: number, r: { bedrag_incl: number }) => s + Number(r.bedrag_incl), 0)
  }
  const dubbel = a.totaal.bestaat + (nieuw.length - ingevoegd)
  await admin.from('pt_fin_imports').update({ nieuw: ingevoegd, dubbel, overgeslagen: a.totaal.niet + a.totaal.afgesloten, omzet_incl: omzet }).eq('id', importId).eq('user_id', link.userId)
  const gekoppeld = await koppelVanuitPtApp(admin, link, [...new Set(nieuw.map((r) => r.klantSleutel))], nieuw)
  await logAudit(admin, link, 'import_bevestigd', `Sportivity-import ${naam}`, importId, { regels: a.totaal.regels, nieuw: ingevoegd, dubbel, omzet_incl: omzet, gekoppeld })
  return { ok: true, importId, nieuw: ingevoegd, dubbel, gekoppeld }
}

/**
 * Automatisch koppelen, alleen als het zeker is: de klantnaam komt precies
 * (genormaliseerd) een keer voor bij de klanten in de PT-app. Twijfel = niet koppelen.
 */
async function koppelVanuitPtApp(admin: SupabaseClient, link: LeadLink, sleutels: readonly string[], regels: readonly Regel[]): Promise<number> {
  if (sleutels.length === 0) return 0
  const [open, klanten] = await Promise.all([
    admin.from('pt_fin_koppelingen').select('klant_sleutel').eq('user_id', link.userId).is('geldig_tot', null).in('klant_sleutel', [...sleutels]),
    admin.from('pt_klanten').select('naam, persoon_id').eq('user_id', link.userId),
  ])
  if (open.error || klanten.error) return 0
  const alGekoppeld = new Set((open.data ?? []).map((r: { klant_sleutel: string }) => r.klant_sleutel))
  const perNaam = new Map<string, Set<string>>()
  for (const k of klanten.data ?? []) {
    const s = klantSleutel(k.naam, null)
    perNaam.set(s, new Set([...(perNaam.get(s) ?? []), k.persoon_id]))
  }
  const rijen: Record<string, unknown>[] = []
  for (const sleutel of sleutels) {
    if (alGekoppeld.has(sleutel)) continue
    const naamSleutel = sleutel.startsWith('naam:') ? sleutel : klantSleutel(regels.find((r) => r.klantSleutel === sleutel)?.klantNaam ?? '', null)
    const pts = perNaam.get(naamSleutel)
    if (!pts || pts.size !== 1) continue
    const eerste = regels.filter((r) => r.klantSleutel === sleutel && r.datum).map((r) => r.datum as string).sort()[0]
    rijen.push({ user_id: link.userId, klant_sleutel: sleutel, persoon_id: [...pts][0], geldig_vanaf: eerste ?? '2000-01-01', bron: 'pt-app', door: link.naam })
  }
  if (rijen.length === 0) return 0
  const { data, error } = await admin.from('pt_fin_koppelingen').insert(rijen).select('id')
  return error ? 0 : (data ?? []).length
}

export type KoppelUitslag = { ok: true } | { ok: false; fout: string; status: number }

/**
 * Een klant (opnieuw) aan een PT'er koppelen vanaf een datum. Een bestaande
 * koppeling wordt afgesloten op de dag ervoor, nooit gewist: de historie blijft.
 */
export async function koppel(admin: SupabaseClient, link: LeadLink, klantSleutelWaarde: string, persoonId: string | null, vanaf: string): Promise<KoppelUitslag> {
  const { data: open, error } = await admin.from('pt_fin_koppelingen').select('id, persoon_id, geldig_vanaf').eq('user_id', link.userId).eq('klant_sleutel', klantSleutelWaarde).is('geldig_tot', null).maybeSingle()
  if (error) return { ok: false, fout: 'De koppeling kon niet worden gelezen.', status: 502 }
  if (open && open.persoon_id === persoonId) return { ok: true }
  if (open) {
    if (vanaf <= open.geldig_vanaf) {
      // Correctie vanaf het begin: de oude koppeling krijgt een einde op zijn eigen begindag en de nieuwe neemt het over.
      const tot = open.geldig_vanaf
      const r = await admin.from('pt_fin_koppelingen').update({ geldig_tot: tot }).eq('id', open.id).eq('user_id', link.userId)
      if (r.error) return { ok: false, fout: 'De oude koppeling kon niet worden afgesloten.', status: 502 }
      vanaf = open.geldig_vanaf
    } else {
      const dagErvoor = new Date(Date.parse(`${vanaf}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
      const r = await admin.from('pt_fin_koppelingen').update({ geldig_tot: dagErvoor }).eq('id', open.id).eq('user_id', link.userId)
      if (r.error) return { ok: false, fout: 'De oude koppeling kon niet worden afgesloten.', status: 502 }
    }
  }
  if (persoonId) {
    const r = await admin.from('pt_fin_koppelingen').insert({ user_id: link.userId, klant_sleutel: klantSleutelWaarde, persoon_id: persoonId, geldig_vanaf: vanaf, bron: 'handmatig', door: link.naam })
    if (r.error) return { ok: false, fout: 'De koppeling kon niet worden opgeslagen.', status: 502 }
  }
  await logAudit(admin, link, open ? 'koppeling_gecorrigeerd' : 'koppeling_gemaakt', `Klant ${klantSleutelWaarde.replace(/^(naam|nr):/, '')}`, null, { van: open?.persoon_id ?? null, naar: persoonId, vanaf })
  return { ok: true }
}
