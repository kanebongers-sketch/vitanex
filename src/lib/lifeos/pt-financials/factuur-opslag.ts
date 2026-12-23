// ─── PT Financials — facturen opslaan en verwerken (SERVER-ONLY) ────────────
// Stappen: upload (origineel in de private bucket, dubbel bestand geweigerd)
// → AI-voorstel (alleen als de schakelaar aan staat) → controle en correctie
// → goedkeuring → telt mee. Een goedgekeurde factuur in een afgesloten maand
// verandert niet meer. Elke stap komt in het auditlog.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import { bestandSoort, leverancierSleutel, MAX_FACTUUR_BYTES, MIME, watOntbreekt, zoekDubbel, type AiVoorstel, type BestaandeFactuur, type FactuurStatus, type FactuurVelden } from './factuur'
import { leesFactuurMetAi, AI_REDEN } from './factuur-ai'
import { inAfgeslotenMaand, slotMelding } from './slot'
import { bestandHash } from './sportivity'
import { ruweXlsx } from './tabel-lezen'

const BUCKET = 'pt-financials'
export type Uitslag<T = Record<never, never>> = ({ ok: true } & T) | { ok: false; fout: string; status: number }
const DB = { ok: false as const, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }

export interface FactuurRij extends FactuurVelden {
  id: string
  status: FactuurStatus
  bestandsnaam: string | null
  mime: string | null
  heeftBestand: boolean
  aiVoorstel: AiVoorstel | null
  terugkerendId: string | null
  aangemaaktDoor: string
  aangemaaktOp: string
  goedgekeurdDoor: string | null
  goedgekeurdOp: string | null
}

const KOLOMMEN = 'id, status, pad, bestandsnaam, mime, leverancier, leverancier_sleutel, factuurnummer, factuurdatum, vervaldatum, excl, btw_bp, btw, incl, omschrijving, categorie_id, soort, vestiging_id, btw_aftrekbaar, terugkerend, terugkerend_id, ai_voorstel, aangemaakt_door, aangemaakt_op, goedgekeurd_door, goedgekeurd_op'

type Ruw = Record<string, unknown>
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

function naarRij(r: Ruw): FactuurRij {
  return {
    id: r.id as string, status: r.status as FactuurStatus, bestandsnaam: (r.bestandsnaam as string) ?? null, mime: (r.mime as string) ?? null, heeftBestand: !!r.pad,
    leverancier: (r.leverancier as string) ?? null, factuurnummer: (r.factuurnummer as string) ?? null, factuurdatum: (r.factuurdatum as string) ?? null, vervaldatum: (r.vervaldatum as string) ?? null,
    excl: num(r.excl), btwBp: num(r.btw_bp), btw: num(r.btw), incl: num(r.incl), omschrijving: (r.omschrijving as string) ?? null, categorieId: (r.categorie_id as string) ?? null,
    soort: r.soort as FactuurVelden['soort'], vestigingId: (r.vestiging_id as string) ?? null, btwAftrekbaar: r.btw_aftrekbaar !== false, terugkerend: r.terugkerend as FactuurVelden['terugkerend'],
    terugkerendId: (r.terugkerend_id as string) ?? null, aiVoorstel: (r.ai_voorstel as AiVoorstel) ?? null,
    aangemaaktDoor: r.aangemaakt_door as string, aangemaaktOp: r.aangemaakt_op as string, goedgekeurdDoor: (r.goedgekeurd_door as string) ?? null, goedgekeurdOp: (r.goedgekeurd_op as string) ?? null,
  }
}

export async function haalFacturen(admin: SupabaseClient, userId: string): Promise<FactuurRij[] | null> {
  const { data, error } = await admin.from('pt_fin_facturen').select(KOLOMMEN).eq('user_id', userId).neq('status', 'verwijderd').order('aangemaakt_op', { ascending: false }).limit(1000)
  if (error) {
    console.error('[pt-fin] facturen niet gelezen', error.message)
    return null
  }
  return (data ?? []).map(naarRij)
}

async function haalEen(admin: SupabaseClient, userId: string, id: string): Promise<(FactuurRij & { pad: string | null }) | null> {
  const { data } = await admin.from('pt_fin_facturen').select(KOLOMMEN).eq('user_id', userId).eq('id', id).neq('status', 'verwijderd').maybeSingle()
  return data ? { ...naarRij(data as Ruw), pad: ((data as Ruw).pad as string) ?? null } : null
}

async function bestaande(admin: SupabaseClient, userId: string): Promise<BestaandeFactuur[]> {
  const { data } = await admin.from('pt_fin_facturen').select('id, leverancier_sleutel, factuurnummer, factuurdatum, incl, status').eq('user_id', userId).neq('status', 'verwijderd').limit(5000)
  return (data ?? []).map((r: Ruw) => ({ id: r.id as string, leverancierSleutel: (r.leverancier_sleutel as string) ?? null, factuurnummer: (r.factuurnummer as string) ?? null, factuurdatum: (r.factuurdatum as string) ?? null, incl: num(r.incl), status: r.status as FactuurStatus }))
}

function veldenNaarDb(f: FactuurVelden): Ruw {
  return {
    leverancier: f.leverancier, leverancier_sleutel: f.leverancier ? leverancierSleutel(f.leverancier) : null, factuurnummer: f.factuurnummer,
    factuurdatum: f.factuurdatum, vervaldatum: f.vervaldatum, excl: f.excl, btw_bp: f.btwBp, btw: f.btw, incl: f.incl, omschrijving: f.omschrijving,
    categorie_id: f.categorieId, soort: f.soort, vestiging_id: f.vestigingId, btw_aftrekbaar: f.btwAftrekbaar, terugkerend: f.terugkerend,
  }
}

/** Een bestand uploaden. Met de AI-schakelaar aan staat er meteen een voorstel klaar om te controleren. */
export async function uploadFactuur(
  admin: SupabaseClient,
  link: LeadLink,
  naam: string,
  bytes: Uint8Array,
  categorieen: readonly { id: string; naam: string }[],
): Promise<Uitslag<{ id: string; aiMelding: string | null; dubbel: string | null }>> {
  if (bytes.length === 0) return { ok: false, fout: 'Het bestand is leeg.', status: 400 }
  if (bytes.length > MAX_FACTUUR_BYTES) return { ok: false, fout: 'Dit bestand is groter dan 10 MB.', status: 413 }
  const soort = bestandSoort(bytes)
  if (!soort) return { ok: false, fout: 'Kies een PDF, JPG, PNG of Excel-bestand (.xlsx).', status: 400 }
  const sha256 = bestandHash(bytes)
  const al = await admin.from('pt_fin_facturen').select('id, aangemaakt_op, aangemaakt_door').eq('user_id', link.userId).eq('sha256', sha256).neq('status', 'verwijderd').maybeSingle()
  if (al.error) return DB
  if (al.data) return { ok: false, fout: `Dit bestand is al geüpload op ${new Date(al.data.aangemaakt_op).toLocaleDateString('nl-NL')} door ${al.data.aangemaakt_door}.`, status: 409 }

  let excelTekst: string | null = null
  if (soort === 'xlsx') {
    try {
      excelTekst = (await ruweXlsx(bytes)).rijen.slice(0, 200).map((r) => r.join(' | ')).join('\n')
    } catch {
      return { ok: false, fout: 'Dit Excel-bestand kon niet worden gelezen. Sla het opnieuw op als .xlsx of upload een PDF.', status: 400 }
    }
  }
  const pad = `${link.userId}/facturen/${sha256}.${soort}`
  const opslag = await admin.storage.from(BUCKET).upload(pad, bytes, { upsert: false, contentType: MIME[soort] })
  if (opslag.error && !/exists|duplicate/i.test(opslag.error.message)) return { ok: false, fout: 'Het bestand kon niet worden bewaard. Probeer het opnieuw.', status: 502 }

  const ai = await leesFactuurMetAi(soort, bytes, excelTekst, categorieen)
  const v = ai.ok ? ai.voorstel : null
  const velden: Ruw = v && v.isFactuur
    ? {
        leverancier: v.leverancier, leverancier_sleutel: v.leverancier ? leverancierSleutel(v.leverancier) : null, factuurnummer: v.factuurnummer,
        factuurdatum: v.factuurdatum, vervaldatum: v.vervaldatum, excl: v.excl, btw_bp: v.btwBp, btw: v.btw, incl: v.incl, omschrijving: v.omschrijving,
        categorie_id: v.categorieId, terugkerend: v.terugkerend ?? 'eenmalig',
      }
    : {}
  const ins = await admin
    .from('pt_fin_facturen')
    .insert({ user_id: link.userId, status: v ? 'te_controleren' : 'geupload', pad, bestandsnaam: naam.slice(0, 200), mime: MIME[soort], sha256, aangemaakt_door: link.naam, ai_voorstel: v, ...velden })
    .select('id')
    .single()
  if (ins.error || !ins.data) {
    // Botst het voorgestelde nummer met een bestaande factuur? Dan zonder voorstel opslaan; de controle meldt het.
    if (ins.error && /duplicate|unique/i.test(ins.error.message) && v) {
      const opnieuw = await admin.from('pt_fin_facturen').insert({ user_id: link.userId, status: 'te_controleren', pad, bestandsnaam: naam.slice(0, 200), mime: MIME[soort], sha256, aangemaakt_door: link.naam, ai_voorstel: v }).select('id').single()
      if (opnieuw.error || !opnieuw.data) return DB
      await logAudit(admin, link, 'factuur_geupload', naam, opnieuw.data.id as string, { ai: true })
      return { ok: true, id: opnieuw.data.id as string, aiMelding: null, dubbel: `Er is al een factuur van ${v.leverancier} met nummer ${v.factuurnummer}. Controleer of dit dezelfde is.` }
    }
    return DB
  }
  const id = ins.data.id as string
  await logAudit(admin, link, 'factuur_geupload', naam, id, { ai: !!v })
  let dubbel: string | null = null
  if (v) {
    const d = zoekDubbel({ leverancier: v.leverancier, factuurnummer: v.factuurnummer, factuurdatum: v.factuurdatum, incl: v.incl }, id, await bestaande(admin, link.userId))
    if (d) dubbel = d.soort === 'zeker' ? 'Er bestaat al een factuur van deze leverancier met hetzelfde nummer.' : 'Er is al een factuur van deze leverancier met dezelfde datum en hetzelfde bedrag. Controleer of dit dezelfde is.'
  }
  return { ok: true, id, aiMelding: ai.ok ? (v && !v.isFactuur ? 'Dit lijkt geen factuur. Controleer het bestand.' : null) : AI_REDEN[ai.reden], dubbel }
}

/** Handmatig een factuur zonder bestand toevoegen (bijv. een bon die kwijt is). */
export async function nieuweHandmatig(admin: SupabaseClient, link: LeadLink, f: FactuurVelden): Promise<Uitslag<{ id: string }>> {
  const ins = await admin.from('pt_fin_facturen').insert({ user_id: link.userId, status: 'te_controleren', aangemaakt_door: link.naam, ...veldenNaarDb(f) }).select('id').single()
  if (ins.error || !ins.data) return ins.error && /duplicate|unique/i.test(ins.error.message) ? { ok: false, fout: 'Er is al een factuur van deze leverancier met dit nummer.', status: 409 } : DB
  await logAudit(admin, link, 'factuur_geupload', f.leverancier ?? 'Handmatige factuur', ins.data.id as string, { handmatig: true })
  return { ok: true, id: ins.data.id as string }
}

/** De gecontroleerde gegevens opslaan (status blijft of wordt: te controleren). */
export async function bewaarFactuur(admin: SupabaseClient, link: LeadLink, id: string, f: FactuurVelden, afgesloten: readonly string[]): Promise<Uitslag<{ dubbel: string | null }>> {
  const oud = await haalEen(admin, link.userId, id)
  if (!oud) return { ok: false, fout: 'Deze factuur bestaat niet.', status: 404 }
  if (oud.status === 'goedgekeurd') return { ok: false, fout: 'Deze factuur is goedgekeurd. Zet hem eerst terug naar controle.', status: 409 }
  if (f.factuurdatum && inAfgeslotenMaand(f.factuurdatum, afgesloten)) return { ok: false, fout: slotMelding(f.factuurdatum.slice(0, 7)), status: 409 }
  const { error } = await admin.from('pt_fin_facturen').update({ ...veldenNaarDb(f), status: 'te_controleren', bijgewerkt_op: new Date().toISOString() }).eq('user_id', link.userId).eq('id', id)
  if (error) return /duplicate|unique/i.test(error.message) ? { ok: false, fout: 'Er is al een factuur van deze leverancier met dit nummer.', status: 409 } : DB
  await logAudit(admin, link, 'factuur_gewijzigd', f.leverancier ?? oud.bestandsnaam ?? 'Factuur', id, { voor: { excl: oud.excl, btw: oud.btw, incl: oud.incl, datum: oud.factuurdatum }, na: { excl: f.excl, btw: f.btw, incl: f.incl, datum: f.factuurdatum } })
  const d = zoekDubbel(f, id, await bestaande(admin, link.userId))
  return { ok: true, dubbel: d ? (d.soort === 'zeker' ? 'Er bestaat al een factuur van deze leverancier met hetzelfde nummer.' : 'Er is al een factuur van deze leverancier met dezelfde datum en hetzelfde bedrag.') : null }
}

/**
 * Goedkeuren: alleen een volledige factuur, niet in een afgesloten maand en
 * niet zeker dubbel. `terugkerend`: koppel aan een bestaande terugkerende post
 * (die maand telt dan de factuur, niet de post) of maak er een nieuwe post van.
 */
export async function keurGoed(
  admin: SupabaseClient,
  link: LeadLink,
  id: string,
  afgesloten: readonly string[],
  terugkerend: { soort: 'geen' } | { soort: 'koppel'; postId: string } | { soort: 'nieuw' },
): Promise<Uitslag> {
  const f = await haalEen(admin, link.userId, id)
  if (!f) return { ok: false, fout: 'Deze factuur bestaat niet.', status: 404 }
  if (f.status === 'goedgekeurd') return { ok: true }
  const mist = watOntbreekt(f)
  if (mist.length > 0) return { ok: false, fout: `Nog niet compleet: ${mist.join(', ')}.`, status: 400 }
  if (inAfgeslotenMaand(f.factuurdatum as string, afgesloten)) return { ok: false, fout: slotMelding((f.factuurdatum as string).slice(0, 7)), status: 409 }
  const d = zoekDubbel(f, id, await bestaande(admin, link.userId))
  if (d?.soort === 'zeker') return { ok: false, fout: 'Er bestaat al een factuur van deze leverancier met hetzelfde nummer. Verwijder een van beide.', status: 409 }

  let postId: string | null = null
  if (terugkerend.soort === 'koppel') {
    const p = await admin.from('pt_fin_terugkerend').select('id').eq('user_id', link.userId).eq('id', terugkerend.postId).maybeSingle()
    if (p.error || !p.data) return { ok: false, fout: 'Deze terugkerende post bestaat niet.', status: 404 }
    postId = p.data.id as string
  } else if (terugkerend.soort === 'nieuw') {
    if (f.terugkerend === 'eenmalig') return { ok: false, fout: 'Kies eerst of de kosten maandelijks of jaarlijks terugkomen.', status: 400 }
    const p = await admin
      .from('pt_fin_terugkerend')
      .insert({ user_id: link.userId, omschrijving: (f.omschrijving ?? f.leverancier ?? 'Terugkerende kosten').slice(0, 200), leverancier: f.leverancier, excl: f.excl, btw: f.btw, btw_aftrekbaar: f.btwAftrekbaar, categorie_id: f.categorieId, soort: f.soort, vestiging_id: f.vestigingId, frequentie: f.terugkerend === 'jaarlijks' ? 'jaar' : 'maand', start: f.factuurdatum })
      .select('id')
      .single()
    if (p.error || !p.data) return DB
    postId = p.data.id as string
    await logAudit(admin, link, 'terugkerend_gewijzigd', `Terugkerende post van ${f.leverancier}`, postId, { vanuit_factuur: id })
  }
  const { error } = await admin
    .from('pt_fin_facturen')
    .update({ status: 'goedgekeurd', goedgekeurd_door: link.naam, goedgekeurd_op: new Date().toISOString(), terugkerend_id: postId, bijgewerkt_op: new Date().toISOString() })
    .eq('user_id', link.userId)
    .eq('id', id)
    .neq('status', 'goedgekeurd')
  if (error) return DB
  await logAudit(admin, link, 'factuur_goedgekeurd', `${f.leverancier} ${f.factuurnummer}`, id, { excl: f.excl, btw: f.btw, incl: f.incl, datum: f.factuurdatum, terugkerend: postId })
  return { ok: true }
}

/** Een goedgekeurde factuur terug naar controle (telt dan niet meer mee), behalve in een afgesloten maand. */
export async function zetTerug(admin: SupabaseClient, link: LeadLink, id: string, afgesloten: readonly string[]): Promise<Uitslag> {
  const f = await haalEen(admin, link.userId, id)
  if (!f) return { ok: false, fout: 'Deze factuur bestaat niet.', status: 404 }
  if (f.status !== 'goedgekeurd') return { ok: true }
  if (f.factuurdatum && inAfgeslotenMaand(f.factuurdatum, afgesloten)) return { ok: false, fout: slotMelding(f.factuurdatum.slice(0, 7)), status: 409 }
  const { error } = await admin.from('pt_fin_facturen').update({ status: 'te_controleren', goedgekeurd_door: null, goedgekeurd_op: null, bijgewerkt_op: new Date().toISOString() }).eq('user_id', link.userId).eq('id', id)
  if (error) return DB
  await logAudit(admin, link, 'factuur_gewijzigd', `${f.leverancier} ${f.factuurnummer} terug naar controle`, id)
  return { ok: true }
}

/** Verwijderen = status verwijderd (de rij en het bestand blijven voor de historie). */
export async function verwijderFactuur(admin: SupabaseClient, link: LeadLink, id: string, afgesloten: readonly string[]): Promise<Uitslag> {
  const f = await haalEen(admin, link.userId, id)
  if (!f) return { ok: false, fout: 'Deze factuur bestaat niet.', status: 404 }
  if (f.status === 'goedgekeurd' && f.factuurdatum && inAfgeslotenMaand(f.factuurdatum, afgesloten)) return { ok: false, fout: slotMelding(f.factuurdatum.slice(0, 7)), status: 409 }
  const { error } = await admin.from('pt_fin_facturen').update({ status: 'verwijderd', bijgewerkt_op: new Date().toISOString() }).eq('user_id', link.userId).eq('id', id)
  if (error) return DB
  await logAudit(admin, link, 'factuur_verwijderd', f.leverancier ?? f.bestandsnaam ?? 'Factuur', id, { status_was: f.status, incl: f.incl })
  return { ok: true }
}

/** Een tijdelijke link (2 minuten) naar het originele bestand. */
export async function bestandLink(admin: SupabaseClient, userId: string, id: string): Promise<string | null> {
  const f = await haalEen(admin, userId, id)
  if (!f?.pad) return null
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(f.pad, 120)
  return error ? null : data.signedUrl
}
