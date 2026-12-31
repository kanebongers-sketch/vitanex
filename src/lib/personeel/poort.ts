// ─── Personeelsapp: wie mag wat opslaan (SERVER-ONLY) ───────────────────────
// Besluit Kane 30-12-2026: "elke club moet goed afgeschermd zijn". Elke
// schrijfactie gaat eerst hierlangs. De poort kijkt naar de laag, de club in de
// invoer en de club van het bestaande record in de database. Geen regel, geen
// record of een leesfout = weigeren. De regiomanager mag alles met een regel.

import type { SupabaseClient } from '@supabase/supabase-js'
import { magAfhandelen, zichtbarePlekken, zichtbareVestigingen, type Sessie } from './afscherming'
import { isId } from './invoer'
import type { Laag } from './lagen'
import { isVestiging, type Vestiging } from './vestigingen'

export interface PoortContext {
  admin: SupabaseClient
  userId: string
  sessie: Sessie
}

type Invoer = Record<string, unknown>
type Rij = Record<string, unknown>
type Eis = (c: PoortContext, b: Invoer) => boolean | Promise<boolean>

interface Regel {
  lagen: readonly Laag[]
  eisen: readonly Eis[]
}

const REGIO: readonly Laag[] = ['regio']
const LEIDING: readonly Laag[] = ['regio', 'clubmanager']
const TEAM: readonly Laag[] = ['regio', 'clubmanager', 'trainer']
const VLOER: readonly Laag[] = ['regio', 'clubmanager', 'trainer', 'clubcomputer']

const mijn = (c: PoortContext, v: unknown): boolean => isVestiging(v) && zichtbareVestigingen(c.sessie).includes(v)
const vestigingenVan = (r: Rij): Vestiging[] => (Array.isArray(r.vestigingen) ? r.vestigingen.filter(isVestiging) : [])

async function rijen(c: PoortContext, tabel: string, kolommen: string, ids: readonly unknown[]): Promise<Rij[] | null> {
  const uniek = [...new Set(ids)]
  if (uniek.length === 0 || !uniek.every(isId)) return null
  const uit: Rij[] = []
  // In stukken: een lange lijst past niet in een adres van de database.
  for (let i = 0; i < uniek.length; i += 100) {
    const { data, error } = await c.admin.from(tabel).select(kolommen).eq('user_id', c.userId).in('id', uniek.slice(i, i + 100))
    if (error || !Array.isArray(data)) return null
    uit.push(...(data as unknown as Rij[]))
  }
  return uit.length === uniek.length ? uit : null
}

/** De club in de invoer is een eigen club. */
const clubInInvoer: Eis = (c, b) => mijn(c, b.vestiging)

/** Elk genoemd record staat in de database bij een eigen club. */
function recordVanClub(tabel: string, veld = 'id'): Eis {
  return async (c, b) => {
    const ids = Array.isArray(b[veld]) ? (b[veld] as unknown[]) : [b[veld]]
    const gevonden = await rijen(c, tabel, 'id, vestiging', ids)
    return gevonden !== null && gevonden.every((r) => mijn(c, r.vestiging))
  }
}

async function haalMedewerker(c: PoortContext, id: unknown): Promise<Rij | null> {
  return (await rijen(c, 'pa_medewerkers', 'id, laag, vestigingen', [id]))?.[0] ?? null
}

/** Een trainer handelt alleen namens zichzelf; in "Bekijk als" kiest Kane wie de trainer is. */
function isZelf(s: Sessie, medewerkerId: unknown): boolean {
  return s.laag !== 'trainer' || s.test === true || (s.id !== undefined && s.id === medewerkerId)
}

/** De medewerker in de invoer werkt in een eigen club. Leeg mag alleen met `magLeeg`. */
function medewerkerVanClub(magLeeg = false): Eis {
  return async (c, b) => {
    if (b.medewerkerId === null || b.medewerkerId === undefined || b.medewerkerId === '') return magLeeg
    if (!isZelf(c.sessie, b.medewerkerId)) return false
    const m = await haalMedewerker(c, b.medewerkerId)
    return m !== null && vestigingenVan(m).some((v) => mijn(c, v))
  }
}

/** Als `medewerkerVanClub`, maar wie al op deze dienst staat (een invaller uit een andere club) mag blijven staan. */
const medewerkerOpDienst: Eis = async (c, b) => {
  if (await medewerkerVanClub(true)(c, b)) return true
  const dienst = (await rijen(c, 'pa_diensten', 'id, medewerker_id', [b.id]))?.[0]
  return dienst !== undefined && dienst.medewerker_id === b.medewerkerId
}

/** Uren doorgeven: een trainer alleen de eigen dienst. */
const eigenDienst: Eis = async (c, b) => {
  const dienst = (await rijen(c, 'pa_diensten', 'id, medewerker_id', [b.id]))?.[0]
  return dienst !== undefined && isZelf(c.sessie, dienst.medewerker_id)
}

/** Een echte trainer geeft ook uren door als die in een andere club inviel; verder alleen de eigen club. */
const urenVanDienst: Eis = async (c, b) => {
  if (!(await eigenDienst(c, b))) return false
  return (c.sessie.laag === 'trainer' && c.sessie.test !== true) || recordVanClub('pa_diensten')(c, b)
}

/** De melding of aanvraag hoort bij iemand uit een eigen club. */
const afwezigheidVanClub: Eis = async (c, b) => {
  const a = (await rijen(c, 'pa_afwezigheid', 'id, medewerker_id', [b.id]))?.[0]
  const m = a ? await haalMedewerker(c, a.medewerker_id) : null
  return m !== null && vestigingenVan(m).some((v) => mijn(c, v))
}

/** Ziek melden is altijd bellen (besluit Kane 29-12-2026): een trainer vraagt alleen verlof aan. */
const ziekAlleenLeiding: Eis = (c, b) => c.sessie.laag !== 'trainer' || b.soort === 'verlof'

const ruilVanClub: Eis = async (c, b) => {
  const r = (await rijen(c, 'pa_ruilverzoeken', 'id, dienst_id', [b.id]))?.[0]
  return r !== undefined && recordVanClub('pa_diensten')(c, { id: r.dienst_id })
}

/** Een trainer trekt alleen het eigen aanbod in. */
const eigenRuil: Eis = async (c, b) => {
  const r = (await rijen(c, 'pa_ruilverzoeken', 'id, van_medewerker', [b.id]))?.[0]
  return r !== undefined && isZelf(c.sessie, r.van_medewerker)
}

/** Een trainer trekt alleen de eigen aanvraag in. */
const eigenAfwezigheid: Eis = async (c, b) => {
  const a = (await rijen(c, 'pa_afwezigheid', 'id, medewerker_id', [b.id]))?.[0]
  return a !== undefined && isZelf(c.sessie, a.medewerker_id)
}

const isVloerLaag = (v: unknown): boolean => v === 'trainer' || v === 'pt'

/** Een clubmanager voegt alleen trainers en PT'ers toe, alleen in de eigen club. */
const nieuwTeamlid: Eis = (c, b) => isVloerLaag(b.laag) && Array.isArray(b.vestigingen) && b.vestigingen.length > 0 && b.vestigingen.every((v) => mijn(c, v))

/** Wie ook ergens anders werkt, beheert alleen de regiomanager: anders kan de ene club bij de gegevens van de andere. */
const alleenHierInDienst: Eis = async (c, b) => {
  const m = await haalMedewerker(c, b.id)
  const waar = m ? vestigingenVan(m) : []
  return m !== null && isVloerLaag(m.laag) && waar.length > 0 && waar.every((v) => mijn(c, v))
}

const plekInInvoer: Eis = (c, b) => (zichtbarePlekken(c.sessie) as readonly unknown[]).includes(b.plek)
const notitieVanPlek: Eis = async (c, b) => {
  const n = (await rijen(c, 'pa_notities', 'id, plek', [b.id]))?.[0]
  return n !== undefined && (zichtbarePlekken(c.sessie) as readonly unknown[]).includes(n.plek)
}

/** Wie een soort clubzaak afhandelt doet dat voor alle clubs (opdracht Kane 29-12-2026). */
const handeltAf: Eis = async (c, b) => {
  const zaak = (await rijen(c, 'pa_clubzaken', 'id, soort', [b.id]))?.[0]
  if (!zaak) return false
  const { data, error } = await c.admin.from('pa_clubzaak_routes').select('behandelaars').eq('user_id', c.userId).eq('soort', zaak.soort).maybeSingle()
  const lijst = (data as { behandelaars?: unknown } | null)?.behandelaars
  return !error && magAfhandelen(c.sessie, Array.isArray(lijst) ? lijst.map(String) : [])
}

const dienst = recordVanClub('pa_diensten')
const taak = recordVanClub('pa_taken')

export const REGELS: Readonly<Record<string, Readonly<Record<string, Regel>>>> = {
  rooster: {
    nieuw: { lagen: LEIDING, eisen: [clubInInvoer, medewerkerVanClub(true)] },
    wijzig: { lagen: LEIDING, eisen: [clubInInvoer, dienst, medewerkerOpDienst] },
    verwijder: { lagen: LEIDING, eisen: [dienst] },
    neem: { lagen: TEAM, eisen: [dienst, medewerkerVanClub()] },
    kopieerWeek: { lagen: LEIDING, eisen: [clubInInvoer] },
    notitie: { lagen: LEIDING, eisen: [clubInInvoer, medewerkerVanClub(true)] },
    notitieWeg: { lagen: LEIDING, eisen: [recordVanClub('pa_rooster_notities')] },
    ruilAanbieden: { lagen: TEAM, eisen: [recordVanClub('pa_diensten', 'dienstId'), medewerkerVanClub()] },
    ruilOvernemen: { lagen: TEAM, eisen: [ruilVanClub, medewerkerVanClub()] },
    ruilBeslis: { lagen: LEIDING, eisen: [ruilVanClub] },
    ruilIntrekken: { lagen: TEAM, eisen: [ruilVanClub, eigenRuil] },
  },
  uren: {
    doorgeven: { lagen: TEAM, eisen: [urenVanDienst] },
    terug: { lagen: REGIO, eisen: [] },
    verwerkt: { lagen: REGIO, eisen: [] },
  },
  afwezig: {
    melden: { lagen: TEAM, eisen: [ziekAlleenLeiding, medewerkerVanClub()] },
    beter: { lagen: LEIDING, eisen: [afwezigheidVanClub] },
    beslis: { lagen: LEIDING, eisen: [afwezigheidVanClub] },
    intrekken: { lagen: TEAM, eisen: [afwezigheidVanClub, eigenAfwezigheid] },
    annuleer: { lagen: LEIDING, eisen: [afwezigheidVanClub] },
    ziekWeg: { lagen: LEIDING, eisen: [afwezigheidVanClub] },
  },
  team: {
    nieuw: { lagen: LEIDING, eisen: [nieuwTeamlid] },
    wijzig: { lagen: LEIDING, eisen: [alleenHierInDienst, nieuwTeamlid] },
    uitDienst: { lagen: LEIDING, eisen: [alleenHierInDienst] },
  },
  taken: {
    nieuw: { lagen: LEIDING, eisen: [clubInInvoer] },
    wijzig: { lagen: LEIDING, eisen: [clubInInvoer, taak] },
    weg: { lagen: LEIDING, eisen: [taak] },
    afvinken: { lagen: VLOER, eisen: [recordVanClub('pa_taken', 'taakId'), medewerkerVanClub(true)] },
    notitie: { lagen: VLOER, eisen: [clubInInvoer] },
    notitieWeg: { lagen: VLOER, eisen: [recordVanClub('pa_taak_notities')] },
    afsluitronde: { lagen: VLOER, eisen: [clubInInvoer, medewerkerVanClub(true)] },
  },
  smartcom: {
    nieuw: { lagen: REGIO, eisen: [] },
    wijzig: { lagen: REGIO, eisen: [] },
    weg: { lagen: REGIO, eisen: [] },
    // Zonder medewerker = met een eigen login; de actie vult die zelf in.
    gelezen: { lagen: VLOER, eisen: [medewerkerVanClub(true)] },
  },
  inrichten: {
    vestiging: { lagen: REGIO, eisen: [] },
    takenKopieren: { lagen: REGIO, eisen: [] },
  },
  beheer: {
    uitnodigen: { lagen: LEIDING, eisen: [alleenHierInDienst] },
    clubcomputer: { lagen: REGIO, eisen: [] },
    uitloggen: { lagen: LEIDING, eisen: [alleenHierInDienst] },
  },
  instellingen: {
    onderdeel: { lagen: LEIDING, eisen: [clubInInvoer] },
    teller: { lagen: LEIDING, eisen: [clubInInvoer, recordVanClub('pa_taken', 'ids')] },
  },
  notities: {
    nieuw: { lagen: VLOER, eisen: [plekInInvoer] },
    wijzig: { lagen: VLOER, eisen: [notitieVanPlek] },
    vastzetten: { lagen: VLOER, eisen: [notitieVanPlek] },
    weg: { lagen: LEIDING, eisen: [notitieVanPlek] },
  },
  clubzaken: {
    nieuw: { lagen: LEIDING, eisen: [clubInInvoer] },
    route: { lagen: REGIO, eisen: [] },
    status: { lagen: VLOER, eisen: [handeltAf] },
    weg: { lagen: LEIDING, eisen: [recordVanClub('pa_clubzaken')] },
  },
}

/** Mag deze sessie deze actie op deze gegevens uitvoeren? */
export async function magActie(c: PoortContext, onderdeel: string, actie: string, b: Invoer): Promise<boolean> {
  const groep = Object.hasOwn(REGELS, onderdeel) ? REGELS[onderdeel] : undefined
  const regel = groep && Object.hasOwn(groep, actie) ? groep[actie] : undefined
  if (!regel || !regel.lagen.includes(c.sessie.laag)) return false
  if (c.sessie.laag === 'regio') return true
  for (const eis of regel.eisen) if (!(await eis(c, b))) return false
  return regel.eisen.length > 0
}
