// ─── Personeelsapp: lopende PT-trajecten per club (PUUR) ────────────────────
// Opdracht Kane 31-12-2026: de clubmanager ziet bij PT hoeveel trajecten er op
// de club lopen en welke. De gegevens komen uit de PT-app; bedragen, contact,
// notities en stopredenen gaan nooit mee (die kolommen worden niet gelezen).

import { ABONNEMENT, isAbonnement, isKlantStatus, isLopend, laatsteDag, type PtKlant } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { bevriesLabel, isBevrorenOp } from '@/lib/lifeos/pt-dashboard/bevriezen'
import { CLUB_LABEL, CLUBS, isClub, type Club } from '@/lib/lifeos/pt-dashboard/clubs'

export interface Traject extends Pick<PtKlant, 'id' | 'naam' | 'duoPartner' | 'club' | 'abonnement' | 'startdatum' | 'status' | 'opgezegdOp' | 'bevrorenVan' | 'bevrorenTot'> {
  /** De naam van de PT'er. */
  pt: string
}

const tekst = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** Een rij uit pt_klanten met de namen van de PT'ers ernaast; null = onleesbaar. */
export function trajectUit(r: Record<string, unknown>, namen: ReadonlyMap<string, string>): Traject | null {
  const [id, naam, startdatum] = [tekst(r.id), tekst(r.naam), tekst(r.startdatum)]
  if (!id || !naam || !startdatum || !isClub(r.locatie) || !isAbonnement(r.abonnement) || !isKlantStatus(r.status)) return null
  return {
    id, naam, startdatum, club: r.locatie, abonnement: r.abonnement, status: r.status,
    duoPartner: tekst(r.duo_partner), opgezegdOp: tekst(r.opgezegd_op),
    bevrorenVan: tekst(r.bevroren_van), bevrorenTot: tekst(r.bevroren_tot),
    pt: namen.get(String(r.persoon_id)) ?? 'Onbekende PT\'er',
  }
}

/** "12 jan", met het jaar erbij als dat een ander jaar is dan nu. */
function dag(d: string, vandaag: string): string {
  return new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric', month: 'short', timeZone: 'UTC', ...(d.slice(0, 4) === vandaag.slice(0, 4) ? {} : { year: 'numeric' }),
  }).format(new Date(`${d}T00:00:00Z`))
}

/** "Jan en Piet" bij een duo, anders de klant. */
export const wieTekst = (t: Traject): string => (t.duoPartner ? `${t.naam} en ${t.duoPartner}` : t.naam)

/** "1x per week, sinds 12 jan 2026" of "1x per week, start 12 jan". */
export function trajectTekst(t: Traject, vandaag: string): string {
  return `${ABONNEMENT[t.abonnement].label}, ${t.startdatum > vandaag ? 'start' : 'sinds'} ${dag(t.startdatum, vandaag)}`
}

/** Wat er bijzonder aan is: opgezegd met de laatste dag, of bevroren. Null = loopt gewoon. */
export function bijzonder(t: Traject, vandaag: string): string | null {
  if (t.status === 'opgezegd' && t.opgezegdOp) return `Opgezegd, loopt tot en met ${dag(laatsteDag(t.startdatum, t.opgezegdOp), vandaag)}`
  return bevriesLabel(t, vandaag)
}

export interface TrajectBeeld {
  /** Lopende trajecten, met de bevroren en opgezegde die nog doorlopen. */
  lopend: number
  /** Klanten in die trajecten; een duo telt als twee. */
  personen: number
  bevroren: number
  opgezegd: number
  soorten: { label: string; aantal: number }[]
  perPt: { pt: string; trajecten: Traject[] }[]
  perClub: { club: Club; label: string; aantal: number }[]
  /** Startdatum nog in de toekomst; telt nog niet mee. */
  straks: Traject[]
}

const opNaam = (a: Traject, b: Traject) => a.naam.localeCompare(b.naam, 'nl')

export function trajectBeeld(alle: readonly Traject[], vandaag: string): TrajectBeeld {
  const lopend = alle.filter((t) => isLopend(t, vandaag)).sort(opNaam)
  const tel = (label: string) => lopend.filter((t) => ABONNEMENT[t.abonnement].label === label).length
  return {
    lopend: lopend.length,
    personen: lopend.reduce((n, t) => n + (ABONNEMENT[t.abonnement].duo ? 2 : 1), 0),
    bevroren: lopend.filter((t) => isBevrorenOp(t, vandaag)).length,
    opgezegd: lopend.filter((t) => t.status === 'opgezegd').length,
    soorten: [...new Set(Object.values(ABONNEMENT).map((a) => a.label))].map((label) => ({ label, aantal: tel(label) })).filter((s) => s.aantal > 0),
    perPt: [...new Set(lopend.map((t) => t.pt))].sort((a, b) => a.localeCompare(b, 'nl')).map((pt) => ({ pt, trajecten: lopend.filter((t) => t.pt === pt) })),
    perClub: CLUBS.map((club) => ({ club, label: CLUB_LABEL[club], aantal: lopend.filter((t) => t.club === club).length })),
    straks: alle.filter((t) => t.startdatum > vandaag && (t.status === 'actief' || t.status === 'bevroren')).sort((a, b) => a.startdatum.localeCompare(b.startdatum) || opNaam(a, b)),
  }
}
