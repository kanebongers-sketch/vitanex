// ─── PT Financials — uren per kwartaal (PUUR) ───────────────────────────────
// Een keer per kwartaal vult de leiding per PT'er de uren binnen en buiten de
// vaste werktijden in. Binnen = alleen bonus, buiten = uurloon plus bonus,
// met het tarief dat gold (personeel.ts). De uren worden gelijk over de drie
// maanden verdeeld (de rest van de deling in de laatste maand), zodat de
// maandgrafiek en de maandrapportage blijven kloppen. Waar kwartaaluren staan,
// vervangen ze voor die PT'er en dat kwartaal de sessies uit de PT-app: nooit dubbel.

import type { SessieKosten, Tarief } from './personeel'
import { tariefOp } from './personeel'

export interface KwartaalUren {
  persoonId: string
  kwartaal: string
  vestiging: string | null
  minutenBinnen: number
  minutenBuiten: number
}

const KWARTAAL = /^(\d{4})-Q([1-4])$/

export function isKwartaal(k: unknown): k is string {
  return typeof k === 'string' && KWARTAAL.test(k)
}

export function maandenVan(kwartaal: string): string[] {
  const m = KWARTAAL.exec(kwartaal)
  if (!m) return []
  const eerste = (Number(m[2]) - 1) * 3 + 1
  return [0, 1, 2].map((i) => `${m[1]}-${String(eerste + i).padStart(2, '0')}`)
}

export function kwartaalVan(dag: string): string {
  return `${dag.slice(0, 4)}-Q${Math.floor((Number(dag.slice(5, 7)) - 1) / 3) + 1}`
}

/** Het kwartaal dat je nu invult: het lopende in de laatste maand ervan, anders het vorige. */
export function standaardKwartaal(vandaag: string): string {
  const k = kwartaalVan(vandaag)
  if (maandenVan(k)[2] === vandaag.slice(0, 7)) return k
  const [j, q] = [Number(k.slice(0, 4)), Number(k.slice(6))]
  return q === 1 ? `${j - 1}-Q4` : `${j}-Q${q - 1}`
}

export function kwartaalLabel(k: string): string {
  return `Q${k.slice(6)} ${k.slice(0, 4)}`
}

function verdeel(totaal: number): number[] {
  const deel = Math.floor(totaal / 3)
  return [deel, deel, totaal - 2 * deel]
}

/**
 * De kosten van kwartaaluren, als een regel per maand. Afronden gaat
 * cumulatief, zodat de drie maanden samen precies het kwartaalbedrag zijn.
 */
export function kostenVanUren(u: KwartaalUren, tarieven: readonly Tarief[]): SessieKosten[] {
  const binnen = verdeel(u.minutenBinnen)
  const buiten = verdeel(u.minutenBuiten)
  const som = { bonus: 0, loon: 0, lasten: 0 }
  const geteld = { bonus: 0, loon: 0, lasten: 0 }
  const stap = (k: keyof typeof som, exact: number) => {
    som[k] += exact
    const nu = Math.round(som[k]) - geteld[k]
    geteld[k] += nu
    return nu
  }
  return maandenVan(u.kwartaal).flatMap((maand, i): SessieKosten[] => {
    if (binnen[i] + buiten[i] === 0) return []
    const datum = `${maand}-01`
    const t = tariefOp(tarieven, datum)
    const basis = { persoonId: u.persoonId, vestiging: u.vestiging, datum, minutenBinnen: binnen[i], minutenBuiten: buiten[i], tijdOnbekend: false }
    if (!t) return [{ ...basis, tariefOntbreekt: true, uurloonOntbreekt: false, bonus: 0, loon: 0, lasten: 0 }]
    const bonusExact = (t.bonusPerUur * (binnen[i] + buiten[i])) / 60
    const loonExact = t.uurloon === null ? 0 : (t.uurloon * buiten[i]) / 60
    return [{
      ...basis,
      tariefOntbreekt: false,
      uurloonOntbreekt: buiten[i] > 0 && t.uurloon === null,
      bonus: stap('bonus', bonusExact),
      loon: stap('loon', loonExact),
      lasten: stap('lasten', ((bonusExact + loonExact) * t.lastenBp) / 10000),
    }]
  })
}

/** De sessiekosten, waarbij kwartaaluren de sessies van die PT'er in dat kwartaal vervangen. */
export function metKwartaalUren(sessies: readonly SessieKosten[], uren: readonly KwartaalUren[], tarieven: ReadonlyMap<string, readonly Tarief[]>): SessieKosten[] {
  // Alleen ingevulde uren tellen: een rij met alleen een vestiging laat de sessies staan.
  const ingevuld = uren.filter((u) => u.minutenBinnen + u.minutenBuiten > 0)
  if (ingevuld.length === 0) return [...sessies]
  const vervangen = new Set(ingevuld.map((u) => `${u.persoonId}|${u.kwartaal}`))
  return [
    ...sessies.filter((s) => !vervangen.has(`${s.persoonId}|${kwartaalVan(s.datum)}`)),
    ...ingevuld.flatMap((u) => kostenVanUren(u, tarieven.get(u.persoonId) ?? [])),
  ]
}

/** "130", "130,5", "130:30" → minuten; leeg = 0; null als het geen geldige uren zijn. */
export function leesUren(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 3000 ? Math.round(v * 60) : null
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (t === '') return 0
  const tijd = /^(\d{1,4}):([0-5]\d)$/.exec(t)
  if (tijd) return Number(tijd[1]) <= 3000 ? Number(tijd[1]) * 60 + Number(tijd[2]) : null
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(t)) return null
  const n = Number(t.replace(',', '.'))
  return n <= 3000 ? Math.round(n * 60) : null
}

/** De vestiging waar een PT'er de meeste klanten heeft (uit de PT-app), of null. */
export function vestigingUitKlanten(clubs: readonly string[], opClub: ReadonlyMap<string, string>): string | null {
  const telling = new Map<string, number>()
  for (const c of clubs) {
    const v = opClub.get(c)
    if (v) telling.set(v, (telling.get(v) ?? 0) + 1)
  }
  let beste: string | null = null
  let n = 0
  for (const [v, k] of telling) if (k > n) [beste, n] = [v, k]
  return beste
}
