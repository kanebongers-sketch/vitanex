// ─── Personeelsapp: de gegevens van de roosterpagina (SERVER-ONLY) ──────────
// Per laag alleen lezen wat die laag mag zien. Een trainer krijgt de clubs
// waar die werkt plus de eigen diensten elders; ziek en verlof van anderen
// lezen we alleen voor de leiding.

import type { SupabaseClient } from '@supabase/supabase-js'
import { wieBenJij, zichtbareVestigingen, type Sessie } from './afscherming'
import { inPeriode, vanVestiging, type Afwezigheid } from './afwezig'
import { haalAfwezigheid } from './afwezig-opslag'
import { zichtbaar, zichtbareNotities, type DagNotitie, type Kijker } from './rooster'
import { haalDienstenVan, haalRooster, type Medewerker, type UrenDienst } from './rooster-opslag'
import { haalRuilen, type RuilMetDienst } from './ruil-opslag'
import { plusDagen } from './tijd'
import type { Vestiging } from './vestigingen'

export interface RoosterVraag {
  sessie: Sessie
  vestiging: Vestiging | null
  maandag: string
  vandaag: string
  nu: Date
  /** "Bekijk als": de gevraagde medewerker. */
  gevraagd: unknown
}

export interface RoosterBeeld {
  /** Iedereen, ook wie uit dienst is: voor de namen. */
  team: Medewerker[]
  /** Wie nu in deze club werkt. */
  vanClub: Medewerker[]
  /** Trainer: wie jij bent. */
  wie: string | null
  diensten: UrenDienst[]
  notities: DagNotitie[]
  /** Alleen voor de leiding; anders leeg. */
  afwezig: Afwezigheid[]
  ruilen: RuilMetDienst[]
}

/** Voegt de eigen diensten uit andere clubs toe, zonder dubbele. */
function samen(diensten: readonly UrenDienst[], eigen: readonly UrenDienst[]): UrenDienst[] {
  const al = new Set(diensten.map((d) => d.id))
  return [...diensten, ...eigen.filter((d) => !al.has(d.id))]
}

/** Alles voor de roosterpagina. Null = lezen mislukt. */
export async function haalRoosterBeeld(admin: SupabaseClient, userId: string, v: RoosterVraag): Promise<RoosterBeeld | null> {
  const { sessie, vestiging, vandaag, maandag } = v
  const { laag } = sessie
  const [trainer, computer] = [laag === 'trainer', laag === 'clubcomputer']
  // De clubcomputer kijkt naar vandaag en morgen, ook als die over het weekeinde heen lopen.
  const van = computer ? vandaag : maandag
  const tot = computer ? plusDagen(vandaag, 2) : plusDagen(maandag, 7)
  const clubs = trainer ? zichtbareVestigingen(sessie) : vestiging ? [vestiging] : null

  const [gelezen, afwezigheid, ruilen] = await Promise.all([
    haalRooster(admin, userId, van, tot, clubs, true),
    trainer || computer ? [] : haalAfwezigheid(admin, userId, maandag < vandaag ? maandag : vandaag),
    computer ? [] : haalRuilen(admin, userId, clubs, v.nu),
  ])
  if (!gelezen || !afwezigheid || !ruilen) return null

  const team = gelezen.medewerkers
  const vanClub = team.filter((m) => m.actief && m.laag !== 'eigenaar' && vestiging !== null && m.vestigingen.includes(vestiging))
  const metDiensten = vanClub.filter((m) => gelezen.diensten.some((d) => d.medewerkerId === m.id))
  const wie = trainer ? wieBenJij(sessie, [...metDiensten, ...vanClub].map((m) => m.id), v.gevraagd) : null
  const eigen = wie ? await haalDienstenVan(admin, userId, wie, van, tot) : []
  if (!eigen) return null

  const kijker: Kijker = { laag, vestiging, medewerkerId: wie, clubs: clubs ?? undefined, vandaag }
  return {
    team, vanClub, wie, ruilen,
    diensten: zichtbaar(samen(gelezen.diensten, eigen), kijker),
    // Mededelingen horen bij de club die nu open staat.
    notities: zichtbareNotities(gelezen.notities, { ...kijker, clubs: vestiging ? [vestiging] : [] }),
    afwezig: inPeriode(vanVestiging(afwezigheid, team, vestiging), van, plusDagen(tot, -1)),
  }
}
