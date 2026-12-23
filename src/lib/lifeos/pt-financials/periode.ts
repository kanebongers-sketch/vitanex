// ─── PT Financials — periodes (PUUR) ────────────────────────────────────────
// Rapportages gaan altijd over kalendermaanden (afspraak: cijfers per
// kalendermaand), een kwartaal, een jaar of een eigen periode van dag tot dag.

export type PeriodeSoort = 'maand' | 'kwartaal' | 'jaar' | 'eigen'

export interface Periode {
  soort: PeriodeSoort
  /** YYYY-MM-DD, eerste dag. */
  van: string
  /** YYYY-MM-DD, laatste dag (inclusief). */
  tot: string
  label: string
}

const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const DAG = /^\d{4}-\d{2}-\d{2}$/

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function laatsteDag(jaar: number, maand: number): number {
  return new Date(Date.UTC(jaar, maand, 0)).getUTCDate()
}

export function maandPeriode(jaar: number, maand: number): Periode {
  return { soort: 'maand', van: `${jaar}-${pad(maand)}-01`, tot: `${jaar}-${pad(maand)}-${pad(laatsteDag(jaar, maand))}`, label: `${MAANDEN[maand - 1]} ${jaar}` }
}

export function kwartaalPeriode(jaar: number, kwartaal: number): Periode {
  const eerste = (kwartaal - 1) * 3 + 1
  return { soort: 'kwartaal', van: `${jaar}-${pad(eerste)}-01`, tot: maandPeriode(jaar, eerste + 2).tot, label: `Q${kwartaal} ${jaar}` }
}

export function jaarPeriode(jaar: number): Periode {
  return { soort: 'jaar', van: `${jaar}-01-01`, tot: `${jaar}-12-31`, label: String(jaar) }
}

export function eigenPeriode(van: string, tot: string): Periode | null {
  if (!DAG.test(van) || !DAG.test(tot) || van > tot) return null
  return { soort: 'eigen', van, tot, label: `${van} t/m ${tot}` }
}

/** "2027-01" sleutels van elke maand die de periode raakt, oplopend. */
export function maandenIn(p: Pick<Periode, 'van' | 'tot'>): string[] {
  const uit: string[] = []
  let [j, m] = p.van.split('-').map(Number)
  const [tj, tm] = p.tot.split('-').map(Number)
  while (j < tj || (j === tj && m <= tm)) {
    uit.push(`${j}-${pad(m)}`)
    m++
    if (m > 12) {
      m = 1
      j++
    }
  }
  return uit
}

export function maandLabel(sleutel: string): string {
  const [j, m] = sleutel.split('-').map(Number)
  return `${MAANDEN[m - 1].slice(0, 3)} ${String(j).slice(2)}`
}

/** De vorige periode van dezelfde lengte (voor "omzet daalt ten opzichte van vorige periode"). */
export function vorigePeriode(p: Periode): Periode {
  const [j, m] = p.van.split('-').map(Number)
  if (p.soort === 'maand') return m === 1 ? maandPeriode(j - 1, 12) : maandPeriode(j, m - 1)
  if (p.soort === 'kwartaal') {
    const k = Math.floor((m - 1) / 3) + 1
    return k === 1 ? kwartaalPeriode(j - 1, 4) : kwartaalPeriode(j, k - 1)
  }
  if (p.soort === 'jaar') return jaarPeriode(j - 1)
  const dagen = Math.round((Date.parse(`${p.tot}T12:00:00Z`) - Date.parse(`${p.van}T12:00:00Z`)) / 86_400_000) + 1
  const tot = new Date(Date.parse(`${p.van}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const van = new Date(Date.parse(`${tot}T12:00:00Z`) - (dagen - 1) * 86_400_000).toISOString().slice(0, 10)
  return { soort: 'eigen', van, tot, label: `${van} t/m ${tot}` }
}

/** Uit zoekparameters: ?periode=maand&jaar=2027&maand=1 (of kwartaal, jaar, eigen met van/tot). Standaard: deze maand. */
export function leesPeriode(q: Record<string, string | undefined>, vandaag: string): Periode {
  const [vj, vm] = vandaag.split('-').map(Number)
  const jaar = Number(q.jaar) >= 2020 && Number(q.jaar) <= 2100 ? Number(q.jaar) : vj
  if (q.periode === 'jaar') return jaarPeriode(jaar)
  if (q.periode === 'kwartaal') {
    const k = Number(q.kwartaal)
    return kwartaalPeriode(jaar, k >= 1 && k <= 4 ? k : Math.floor((vm - 1) / 3) + 1)
  }
  if (q.periode === 'eigen' && q.van && q.tot) {
    const e = eigenPeriode(q.van, q.tot)
    if (e) return e
  }
  const m = Number(q.maand)
  return maandPeriode(jaar, m >= 1 && m <= 12 ? m : vm)
}

export function inPeriode(dag: string, p: Pick<Periode, 'van' | 'tot'>): boolean {
  return dag >= p.van && dag <= p.tot
}
