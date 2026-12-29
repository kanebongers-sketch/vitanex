import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Besluit Kane 29-12-2026: "Geen accent nergens" in de Fit Factory-app (PT-app
// en personeelsapp): geen klemtoon-accenten en geen trema's, ook niet op "een".
// Tests die juist accenten in invoer controleren (namen, bestandsnamen) mogen.

const MAPPEN = [
  'src/lib/personeel', 'src/components/personeel', 'src/app/(hoofd)/testomgeving', 'src/app/(hoofd)/[pt]',
  'src/app/(hoofd)/FitFactoryPT', 'src/app/(hoofd)/lead', 'src/app/api/pt', 'src/app/api/personeel', 'src/app/api/cron/pt-clubmail', 'src/app/api/cron/pt-push', 'src/lib/lifeos/leads',
  'src/lib/lifeos/pt-coaching', 'src/lib/lifeos/pt-dashboard', 'src/lib/lifeos/pt-financials', 'src/lib/lifeos/pt-gesprek',
  'src/lib/lifeos/pt-klant', 'src/lib/lifeos/pt-push', 'src/lib/lifeos/pt-uren', 'src/components/lifeos/pt',
  'src/components/lifeos/pt-beheer', 'src/components/lifeos/pt-clubcheck', 'src/components/lifeos/pt-dashboard',
  'src/components/lifeos/pt-eigenaar', 'src/components/lifeos/pt-financials', 'src/components/lifeos/pt-groei',
  'src/components/lifeos/pt-kleding', 'src/components/lifeos/pt-team', 'src/components/lifeos/pt-uren',
]
const ACCENT = /[éëèêáäàâóöôúüûíïîÉËÈÊÁÄÀÓÖÚÜÍÏ]/

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam)
    if (statSync(pad).isDirectory()) return bestanden(pad)
    return /\.tsx?$/.test(naam) && !/\.test\.tsx?$/.test(naam) ? [pad] : []
  })
}

describe('geen accenten in de Fit Factory-app', () => {
  it('geen klemtoon-accenten of trema\'s in code en teksten', () => {
    const fout = MAPPEN.flatMap(bestanden).flatMap((pad) =>
      readFileSync(pad, 'utf8').split('\n').flatMap((regel, i) => (ACCENT.test(regel) ? [`${pad}:${i + 1}: ${regel.trim().slice(0, 80)}`] : [])))
    expect(fout).toEqual([])
  })
})
