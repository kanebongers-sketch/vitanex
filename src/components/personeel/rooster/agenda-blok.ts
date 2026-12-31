import type { WeekDienst } from '@/lib/personeel/rooster'

/** Een blok in de weekagenda: een dienst of een mededeling met een tijd. */
export interface Blok {
  id: string
  dag: string
  begin: string
  eind: string
  titel: string
  sub: string | null
  klasse: string
  /** Plannen: klikken opent deze dienst. */
  href?: string
  /** Plannen: de dienst om te verslepen. */
  dienst?: Pick<WeekDienst, 'id' | 'vestiging' | 'medewerkerId' | 'notitie'>
  /** Waarom slepen niet mag (de uren zijn al doorgegeven of verwerkt). */
  vast?: string
}
