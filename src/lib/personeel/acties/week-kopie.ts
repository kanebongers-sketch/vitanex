// ─── Personeelsapp, wijzigen: een week kopiëren (SERVER-ONLY) ───
// Naar de week erna. Een dag waar al diensten staan slaan we over, zodat een
// half gevulde week nooit dubbel wordt. Wie dan niet kan (ziek, verlof, elders
// ingepland, uit dienst) krijgt de dienst niet: die komt open in het rooster.

import { alleRijen } from '../alle-rijen'
import { bezetDoor, haalBezetting, type Bezetting, type Blok } from '../bezet'
import { isDatum, isoWeekdag, normaliseerTijd, plusDagen } from '../tijd'
import { isVestiging } from '../vestigingen'
import { LEESFOUT } from './dienst'
import { MISLUKT, nee, ok, type Context, type Handler } from './kern'

interface Bron {
  datum: string
  begin: string
  eind: string
  medewerker_id: string | null
  notitie: string | null
}

export interface Kopie {
  rijen: Bron[]
  /** Open gezet door ziekte of verlof. */
  afwezig: number
  /** Open gezet omdat iemand elders staat of uit dienst is. */
  bezet: number
}

/** Zet de diensten een week verder; wie niet kan wordt een open dienst. */
export function verschuif(bron: readonly Bron[], actief: ReadonlySet<string>, bezetting: Bezetting): Kopie {
  const uit: Kopie = { rijen: [], afwezig: 0, bezet: 0 }
  const gepland: Blok[] = [...bezetting.diensten]
  for (const d of bron) {
    const datum = plusDagen(d.datum, 7)
    const wens = d.medewerker_id ? { id: null, medewerkerId: d.medewerker_id, datum, begin: d.begin, eind: d.eind } : null
    const waarom = !wens ? null : !actief.has(wens.medewerkerId) ? 'overlap' : bezetDoor(wens, { afwezig: bezetting.afwezig, diensten: gepland })
    if (waarom === 'afwezig') uit.afwezig++
    else if (waarom === 'overlap') uit.bezet++
    else if (wens) gepland.push(wens)
    uit.rijen.push({ ...d, datum, medewerker_id: waarom ? null : d.medewerker_id })
  }
  return uit
}

function leesWeek(c: Context, vestiging: string, maandag: string): Promise<Bron[] | null> {
  return alleRijen<Bron>((van, tot) => c.admin.from('pa_diensten').select('datum, begin, eind, medewerker_id, notitie')
    .eq('user_id', c.userId).eq('vestiging', vestiging).eq('soort', 'werk').gte('datum', maandag).lt('datum', plusDagen(maandag, 7))
    .order('datum').order('begin').order('id').range(van, tot))
}

async function leesActief(c: Context, ids: readonly string[]): Promise<Set<string> | null> {
  if (ids.length === 0) return new Set()
  const { data, error } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('actief', true).in('id', ids)
  return error || !data ? null : new Set((data as { id: string }[]).map((m) => m.id))
}

const schoon = (d: Bron): Bron => ({ ...d, begin: normaliseerTijd(d.begin) ?? d.begin, eind: normaliseerTijd(d.eind) ?? d.eind })

export const kopieerWeek: Handler = async (c, b) => {
  if (!isDatum(b.maandag) || isoWeekdag(b.maandag) !== 1 || !isVestiging(b.vestiging)) return nee('Kies een week en vestiging.')
  const [bron, volgende] = await Promise.all([leesWeek(c, b.vestiging, b.maandag), leesWeek(c, b.vestiging, plusDagen(b.maandag, 7))])
  if (!bron || !volgende) return nee(LEESFOUT)
  if (bron.length === 0) return nee('Deze week heeft nog geen diensten om te kopiëren.')
  const gevuld = new Set(volgende.map((d) => d.datum))
  const over = bron.map(schoon).filter((d) => !gevuld.has(plusDagen(d.datum, 7)))
  if (over.length === 0) return nee('De volgende week heeft op deze dagen al diensten. Er is niets gekopieerd.')
  const mensen = [...new Set(over.flatMap((d) => d.medewerker_id ?? []))]
  const [actief, bezetting] = await Promise.all([leesActief(c, mensen), haalBezetting(c.admin, c.userId, mensen, over.map((d) => plusDagen(d.datum, 7)))])
  if (!actief || !bezetting) return nee(LEESFOUT)
  const kopie = verschuif(over, actief, bezetting)
  const { error } = await c.admin.from('pa_diensten').insert(kopie.rijen.map((d) => ({ user_id: c.userId, vestiging: b.vestiging, ...d })))
  if (error) return nee(MISLUKT)
  const overgeslagen = new Set(bron.filter((d) => gevuld.has(plusDagen(d.datum, 7))).map((d) => d.datum)).size
  return ok({ aantal: kopie.rijen.length, afwezig: kopie.afwezig, bezet: kopie.bezet, overgeslagen })
}
