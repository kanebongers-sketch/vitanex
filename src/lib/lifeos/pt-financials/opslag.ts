// ─── PT Financials — gegevens laden voor de berekening (SERVER-ONLY) ────────
// Een plek die alles ophaalt wat `bereken` nodig heeft: transacties (met de
// PT'er volgens de koppeling op die dag), gegeven sessies met tarieven en
// werktijden, goedgekeurde facturen, terugkerende en vaste kosten. Elke query
// filtert op de LifeOS-gebruiker. Leesfout: null (het scherm zegt dat eerlijk).

import type { SupabaseClient } from '@supabase/supabase-js'
import { CLUBS, CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { isLopend, type PtKlant } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { haalPtTeamGegevens } from '@/lib/lifeos/pt-dashboard/team-opslag'
import { factuurPosten, STANDAARD_CATEGORIEEN, terugkerendePosten, type CategorieRij, type FactuurPost, type TerugkerendPost } from './kosten'
import { maandenIn } from './periode'
import { kwartaalVan, metKwartaalUren, vestigingUitKlanten, type KwartaalUren } from './uren'
import { leesMomentopname, metMomentopnamen, type Momentopname } from './periodes'
import { extraKostenMaand, kostenVanSessie, type Tarief } from './personeel'
import type { ExtraPersoneel, Invoer, KostenSoort, TeltIn, Transactie, VasteVestigingskost } from './resultaat'
import { leesBlokken, STANDAARD_WERKTIJDEN, type Blok, type WerktijdRegels } from './werktijden'

export interface Vestiging {
  id: string
  club: string | null
  naam: string
  actief: boolean
  vasteKostenMaand: number
  sportivityNamen: string[]
}

export interface Medewerker {
  id: string
  naam: string
  /** Ingesteld bij PT-medewerkers, anders de vestiging met de meeste klanten in de PT-app. */
  vestigingen: string[]
  vestigingUitKlanten: boolean
  tarieven: Tarief[]
}

export interface FinMeta {
  vestigingen: Vestiging[]
  medewerkers: Medewerker[]
  categorieen: CategorieRij[]
  werktijden: WerktijdRegels
  /** Actieve PT-abonnementen nu, per vestiging-id en per PT'er (uit de PT-app). */
  abonnementen: { totaal: number; perVestiging: Record<string, number>; perPt: Record<string, number> }
  laatsteImport: string | null
  afgesloten: string[]
}

type Uit<T> = T | null

function fout(wat: string, e: { message: string } | null): boolean {
  if (e) console.error(`[pt-fin] ${wat} niet gelezen`, e.message)
  return !!e
}

/** Zet de standaard klaar: elke club als vestiging, de standaardcategorieën. Idempotent. */
export async function zorgVoorStandaard(admin: SupabaseClient, userId: string): Promise<void> {
  await admin.from('pt_fin_vestigingen').upsert(
    CLUBS.map((club) => ({ user_id: userId, club, naam: CLUB_LABEL[club], sportivity_namen: [CLUB_LABEL[club].toLowerCase()] })),
    { onConflict: 'user_id,naam', ignoreDuplicates: true },
  )
  await admin.from('pt_fin_categorieen').upsert(
    STANDAARD_CATEGORIEEN.map((c) => ({ user_id: userId, naam: c.naam, telt_in: c.teltIn, standaard: true })),
    { onConflict: 'user_id,naam', ignoreDuplicates: true },
  )
}

export async function laadMeta(admin: SupabaseClient, userId: string): Promise<Uit<FinMeta & { klanten: Map<string, PtKlant[]> }>> {
  await zorgVoorStandaard(admin, userId)
  const [ves, cat, tar, mv, wt, imp, per, team] = await Promise.all([
    admin.from('pt_fin_vestigingen').select('id, club, naam, actief, vaste_kosten_maand, sportivity_namen').eq('user_id', userId).order('naam'),
    admin.from('pt_fin_categorieen').select('id, naam, telt_in, standaard, actief').eq('user_id', userId).order('naam'),
    admin.from('pt_fin_tarieven').select('persoon_id, geldig_vanaf, uurloon, bonus_per_uur, lasten_bp, extra_per_maand').eq('user_id', userId),
    admin.from('pt_fin_medewerker_vestigingen').select('persoon_id, vestiging_id').eq('user_id', userId),
    admin.from('pt_fin_werktijden').select('scope, sleutel, blokken').eq('user_id', userId),
    admin.from('pt_fin_imports').select('geupload_op').eq('user_id', userId).order('geupload_op', { ascending: false }).limit(1),
    admin.from('pt_fin_periodes').select('maand').eq('user_id', userId),
    haalPtTeamGegevens(admin, userId),
  ])
  if (fout('vestigingen', ves.error) || fout('categorieën', cat.error) || fout('tarieven', tar.error) || fout('medewerker-vestigingen', mv.error) || fout('werktijden', wt.error) || fout('imports', imp.error) || fout('periodes', per.error) || !team) return null

  const vestigingen: Vestiging[] = (ves.data ?? []).map((v) => ({ id: v.id, club: v.club, naam: v.naam, actief: v.actief, vasteKostenMaand: Number(v.vaste_kosten_maand), sportivityNamen: v.sportivity_namen ?? [] }))
  const tarieven = new Map<string, Tarief[]>()
  for (const t of tar.data ?? []) {
    tarieven.set(t.persoon_id, [...(tarieven.get(t.persoon_id) ?? []), { geldigVanaf: t.geldig_vanaf, uurloon: t.uurloon === null ? null : Number(t.uurloon), bonusPerUur: Number(t.bonus_per_uur), lastenBp: t.lasten_bp, extraPerMaand: Number(t.extra_per_maand) }])
  }
  const perPersoon = new Map<string, string[]>()
  for (const r of mv.data ?? []) perPersoon.set(r.persoon_id, [...(perPersoon.get(r.persoon_id) ?? []), r.vestiging_id])

  const werktijden: WerktijdRegels = { standaard: STANDAARD_WERKTIJDEN, perVestiging: {}, perMedewerker: {} }
  const perVestiging: Record<string, readonly Blok[]> = {}
  const perMedewerker: Record<string, readonly Blok[]> = {}
  for (const w of wt.data ?? []) {
    const b = leesBlokken(w.blokken)
    if (!b) continue
    if (w.scope === 'standaard') werktijden.standaard = b
    else if (w.scope === 'vestiging') perVestiging[w.sleutel] = b
    else perMedewerker[w.sleutel] = b
  }
  werktijden.perVestiging = perVestiging
  werktijden.perMedewerker = perMedewerker

  const vandaag = new Date().toISOString().slice(0, 10)
  const opClub = new Map(vestigingen.filter((v) => v.club).map((v) => [v.club as string, v.id]))
  const abonnementen = { totaal: 0, perVestiging: {} as Record<string, number>, perPt: {} as Record<string, number> }
  for (const [pid, ks] of team.klanten) {
    for (const k of ks) {
      if (!isLopend(k, vandaag)) continue
      abonnementen.totaal++
      abonnementen.perPt[pid] = (abonnementen.perPt[pid] ?? 0) + 1
      const v = opClub.get(k.club)
      if (v) abonnementen.perVestiging[v] = (abonnementen.perVestiging[v] ?? 0) + 1
    }
  }

  return {
    vestigingen,
    medewerkers: team.team.map((p) => {
      const ingesteld = perPersoon.get(p.id) ?? []
      const afgeleid = ingesteld.length ? null : vestigingUitKlanten((team.klanten.get(p.id) ?? []).map((k) => k.club), opClub)
      return { id: p.id, naam: p.naam, vestigingen: afgeleid ? [afgeleid] : ingesteld, vestigingUitKlanten: !!afgeleid, tarieven: (tarieven.get(p.id) ?? []).sort((a, b) => a.geldigVanaf.localeCompare(b.geldigVanaf)) }
    }),
    categorieen: (cat.data ?? []).map((c) => ({ id: c.id, naam: c.naam, teltIn: c.telt_in as TeltIn, standaard: c.standaard, actief: c.actief })),
    werktijden,
    abonnementen,
    laatsteImport: imp.data?.[0]?.geupload_op ?? null,
    afgesloten: (per.data ?? []).map((p) => p.maand).sort(),
    klanten: team.klanten,
  }
}

/** Alles voor `bereken` in een periode. */
export async function laadInvoer(admin: SupabaseClient, userId: string, meta: FinMeta & { klanten: Map<string, PtKlant[]> }, periode: { van: string; tot: string }, opties: { live?: boolean } = {}): Promise<Uit<Invoer>> {
  const kwartalen = [...new Set(maandenIn(periode).map((m) => kwartaalVan(`${m}-01`)))]
  const [tr, kop, ses, fac, ter, per, urn] = await Promise.all([
    admin.from('pt_fin_transacties').select('id, datum, bedrag_incl, btw_bp, vestiging_id, klant_sleutel').eq('user_id', userId).gte('datum', periode.van).lte('datum', periode.tot),
    // Nieuwste eerst: na een correctie gaat de nieuwe koppeling voor.
    admin.from('pt_fin_koppelingen').select('klant_sleutel, persoon_id, geldig_vanaf, geldig_tot').eq('user_id', userId).lte('geldig_vanaf', periode.tot).order('aangemaakt_op', { ascending: false }),
    admin.from('pt_sessies').select('persoon_id, klant_id, datum, begintijd, duur_min').eq('user_id', userId).eq('uitkomst', 'gegeven').gte('datum', periode.van).lte('datum', periode.tot),
    admin.from('pt_fin_facturen').select('id, factuurdatum, excl, btw, btw_aftrekbaar, soort, vestiging_id, categorie_id, terugkerend_id').eq('user_id', userId).eq('status', 'goedgekeurd').gte('factuurdatum', periode.van).lte('factuurdatum', periode.tot),
    admin.from('pt_fin_terugkerend').select('id, excl, btw, btw_aftrekbaar, soort, vestiging_id, categorie_id, frequentie, start, eind, actief').eq('user_id', userId),
    admin.from('pt_fin_periodes').select('maand, momentopname').eq('user_id', userId).gte('maand', periode.van.slice(0, 7)).lte('maand', periode.tot.slice(0, 7)),
    admin.from('pt_fin_uren').select('persoon_id, kwartaal, vestiging_id, minuten_binnen, minuten_buiten').eq('user_id', userId).in('kwartaal', kwartalen),
  ])
  if (fout('transacties', tr.error) || fout('koppelingen', kop.error) || fout('sessies', ses.error) || fout('facturen', fac.error) || fout('terugkerend', ter.error) || fout('periodes', per.error) || fout('uren', urn.error)) return null
  const opnamen = new Map<string, Momentopname>()
  for (const r of per.data ?? []) {
    const m = leesMomentopname(r.momentopname)
    if (opties.live) continue
    if (m) opnamen.set(r.maand, m)
    else console.error('[pt-fin] momentopname onleesbaar', r.maand)
  }

  const koppelingen = kop.data ?? []
  const ptOp = (sleutel: string, dag: string): string | null =>
    koppelingen.find((k) => k.klant_sleutel === sleutel && k.geldig_vanaf <= dag && (k.geldig_tot === null || k.geldig_tot >= dag))?.persoon_id ?? null
  const transacties: Transactie[] = (tr.data ?? []).map((t) => ({ id: t.id, datum: t.datum, bedragIncl: Number(t.bedrag_incl), btwBp: t.btw_bp, vestiging: t.vestiging_id, persoonId: ptOp(t.klant_sleutel, t.datum) }))

  const opClub = new Map(meta.vestigingen.filter((v) => v.club).map((v) => [v.club as string, v.id]))
  const klantClub = new Map<string, string>()
  for (const ks of meta.klanten.values()) for (const k of ks) klantClub.set(k.id, k.club)
  const tarieven = new Map(meta.medewerkers.map((m) => [m.id, m.tarieven]))
  const sessieKosten = (ses.data ?? []).map((s) =>
    kostenVanSessie(
      { persoonId: s.persoon_id, vestiging: opClub.get(klantClub.get(s.klant_id) ?? '') ?? null, datum: s.datum, start: s.begintijd, duurMin: s.duur_min },
      tarieven.get(s.persoon_id) ?? [],
      meta.werktijden,
    ),
  )
  // Kwartaaluren (Kwartaal invoeren) gaan voor de sessies van die PT'er in dat kwartaal.
  const vasteVestiging = new Map(meta.medewerkers.map((m) => [m.id, m.vestigingen.length === 1 ? m.vestigingen[0] : null]))
  const uren: KwartaalUren[] = (urn.data ?? []).map((u) => ({
    persoonId: u.persoon_id, kwartaal: u.kwartaal, vestiging: u.vestiging_id ?? vasteVestiging.get(u.persoon_id) ?? null, minutenBinnen: u.minuten_binnen, minutenBuiten: u.minuten_buiten,
  }))
  const personeel = metKwartaalUren(sessieKosten, uren, tarieven)

  const extra: ExtraPersoneel[] = []
  for (const m of meta.medewerkers) {
    for (const maand of maandenIn(periode)) {
      const e = extraKostenMaand(m.tarieven, maand)
      if (e.extra > 0) extra.push({ persoonId: m.id, maand, ...e })
    }
  }

  const cats = new Map(meta.categorieen.map((c) => [c.id, c]))
  const facturen: FactuurPost[] = (fac.data ?? []).map((f) => ({
    id: f.id, factuurdatum: f.factuurdatum, excl: Number(f.excl ?? 0), btw: Number(f.btw ?? 0), btwAftrekbaar: f.btw_aftrekbaar,
    soort: f.soort as KostenSoort, vestiging: f.vestiging_id, categorieId: f.categorie_id, terugkerendId: f.terugkerend_id,
  }))
  const terugkerend: TerugkerendPost[] = (ter.data ?? []).map((t) => ({
    id: t.id, excl: Number(t.excl), btw: Number(t.btw), btwAftrekbaar: t.btw_aftrekbaar, soort: t.soort as KostenSoort, vestiging: t.vestiging_id,
    categorieId: t.categorie_id, frequentie: t.frequentie as 'maand' | 'jaar', start: t.start, eind: t.eind, actief: t.actief,
  }))

  const vast: VasteVestigingskost[] = []
  for (const v of meta.vestigingen) {
    if (!v.actief || v.vasteKostenMaand <= 0) continue
    for (const maand of maandenIn(periode)) vast.push({ vestiging: v.id, maand, bedrag: v.vasteKostenMaand })
  }

  const liveInvoer: Invoer = {
    transacties,
    personeel,
    extra,
    kosten: [...factuurPosten(facturen, cats), ...terugkerendePosten(terugkerend, facturen, cats, periode)],
    vast,
  }
  // Afgesloten maanden: de momentopname van het afsluiten, nooit de actuele gegevens.
  return metMomentopnamen(liveInvoer, opnamen)
}

/** Zoals laadInvoer, maar zonder momentopnamen: wat de maand nu zou zijn (voor afsluiten en correcties). */
export async function laadLiveInvoer(admin: SupabaseClient, userId: string, meta: FinMeta & { klanten: Map<string, PtKlant[]> }, periode: { van: string; tot: string }): Promise<Uit<Invoer>> {
  return laadInvoer(admin, userId, meta, periode, { live: true })
}
