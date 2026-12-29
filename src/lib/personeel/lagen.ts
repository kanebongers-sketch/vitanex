// ─── Personeelsapp Fit Factory: lagen en onderdelen (PUUR) ──────────────────
// Testomgeving (opdracht Kane 29-12-2026). Vier lagen:
//   regio        regiomanager (Kane) en de eigenaren: alles, alle vestigingen
//   clubmanager  de eigen vestiging(en): plannen, goedkeuren, team
//   trainer      trainer en personal trainer: eigen rooster, uren, taken, PT
//   clubcomputer het account dat op de pc in de club openstaat: alleen wat
//                op de vloer nodig is, nooit persoonlijke gegevens of uren
// Wie wat ziet staat alleen hier (`zietOnderdeel`); elke pagina vraagt het na.

export const LAGEN = ['regio', 'clubmanager', 'trainer', 'clubcomputer'] as const
export type Laag = (typeof LAGEN)[number]

export const LAAG_LABEL: Record<Laag, string> = {
  regio: 'Regiomanager en eigenaren',
  clubmanager: 'Clubmanager',
  trainer: 'Trainer en PT',
  clubcomputer: 'Clubcomputer',
}

export const LAAG_UITLEG: Record<Laag, string> = {
  regio: 'Ziet alles van alle 8 vestigingen.',
  clubmanager: 'Ziet en plant de eigen vestiging.',
  trainer: 'Eigen rooster, uren, taken en PT.',
  clubcomputer: 'Staat open op de pc in de club: vandaag, taken en protocollen.',
}

export function isLaag(v: unknown): v is Laag {
  return typeof v === 'string' && (LAGEN as readonly string[]).includes(v)
}

export const ONDERDELEN = ['rooster', 'uren', 'taken', 'notities', 'smartcom', 'pt', 'afwezig', 'clubzaken', 'team', 'vestigingen', 'beheer'] as const
export type Onderdeel = (typeof ONDERDELEN)[number]

export function isOnderdeel(v: unknown): v is Onderdeel {
  return typeof v === 'string' && (ONDERDELEN as readonly string[]).includes(v)
}

export interface OnderdeelInfo {
  titel: string
  kort: string
  /** Waar het straks vandaan komt (bestaande code), eerlijk benoemd. */
  bron: string
  /** Wat elke laag hier straks kan; geen regel = ziet het onderdeel niet. */
  perLaag: Partial<Record<Laag, string>>
}

export const ONDERDEEL: Record<Onderdeel, OnderdeelInfo> = {
  rooster: {
    titel: 'Rooster',
    kort: 'Diensten per vestiging, ruilen en open diensten.',
    bron: 'Rooster van de personeelsapp',
    perLaag: {
      regio: 'Alle roosters, bezetting per vestiging, gaten in de week.',
      clubmanager: 'Rooster van de eigen vestiging maken en publiceren, ruilen goedkeuren.',
      trainer: 'Eigen diensten, ruil aanvragen, open diensten oppakken.',
      clubcomputer: 'Wie er vandaag en morgen werkt (alleen lezen).',
    },
  },
  uren: {
    titel: 'Uren',
    kort: 'Gewerkte uren doorgeven en goedkeuren.',
    bron: 'Uren uit het rooster, per periode van de 21e tot en met de 20e',
    perLaag: {
      regio: 'Uren van iedereen per periode, goedkeuren, exporteren voor de administratie en als verwerkt markeren.',
      clubmanager: 'Uren van de eigen vestiging controleren en goedkeuren.',
      trainer: 'Eigen uren doorgeven per periode (21e tot en met de 20e).',
    },
  },
  taken: {
    titel: 'Taken en poetsrooster',
    kort: 'Dagelijkse taken, afsluitronde en poetsrooster.',
    bron: 'De takenlijst van Budel, bij alle vestigingen',
    perLaag: {
      regio: 'Per vestiging hoeveel taken af zijn, week en maand.',
      clubmanager: 'Takenlijsten en poetsrooster van de eigen vestiging instellen.',
      trainer: 'Taken van de eigen dienst afvinken.',
      clubcomputer: 'Taken van vandaag afvinken met je naam.',
    },
  },
  notities: {
    titel: 'Notities',
    kort: 'Een notitieboek per club, plus een voor personal training.',
    bron: 'Nieuw',
    perLaag: {
      regio: 'Alle notitieboeken: 8 vestigingen en PT.',
      clubmanager: 'Notitieboek van de eigen vestiging: schrijven, vastzetten, opruimen.',
      trainer: 'Notitieboek van de eigen vestiging en van PT lezen en aanvullen.',
      clubcomputer: 'Notitieboek van de club lezen en aanvullen.',
    },
  },
  smartcom: {
    titel: 'Smartcom',
    kort: 'Alle protocollen van Fit Factory: abonnementen, ziek melden, openen en sluiten.',
    bron: 'Nieuw; de inhoud komt van de eigenaar',
    perLaag: {
      regio: 'Protocollen schrijven, wijzigen en versies bijhouden.',
      clubmanager: 'Alles lezen, zien wie een wijziging heeft gelezen.',
      trainer: 'Alles lezen, wijzigingen bevestigen.',
      clubcomputer: 'Alles lezen (zoeken op de balie).',
    },
  },
  pt: {
    titel: 'PT en leads',
    kort: 'Leads, klanten, sessies en coaching.',
    bron: 'De PT-app zoals die nu draait',
    perLaag: {
      regio: 'Alle PT-cijfers, teamoverzicht en Financials.',
      clubmanager: 'PT van de eigen vestiging meekijken.',
      trainer: 'Eigen leads, klanten en sessies (alleen als PT).',
    },
  },
  afwezig: {
    titel: 'Ziek en verlof',
    kort: 'Ziekmeldingen (na het telefoontje) en verlof.',
    bron: 'Nieuw',
    perLaag: {
      regio: 'Overzicht van ziekte en verlof over alle vestigingen.',
      clubmanager: 'Ziekmelding invoeren na het telefoontje, verlof goedkeuren, vervanging regelen.',
      trainer: 'Ziek? Altijd bellen met je clubmanager. Verlof vraag je hier aan.',
    },
  },
  clubzaken: {
    titel: 'Clubzaken',
    kort: 'Facilitair, inkopen, declaraties en klachten.',
    bron: 'Nieuw',
    perLaag: {
      regio: 'Alle zaken van alle vestigingen oppakken en afhandelen.',
      clubmanager: 'Storingen, bestellingen, declaraties en klachten van de eigen vestiging melden en volgen.',
    },
  },
  team: {
    titel: 'Team',
    kort: 'Medewerkers, functies en contactgegevens.',
    bron: 'Medewerkers uit de PT-app en zelf toegevoegd',
    perLaag: {
      regio: 'Iedereen van alle vestigingen, accounts aanmaken.',
      clubmanager: 'Het team van de eigen vestiging: trainers en PT\'ers toevoegen en wijzigen.',
    },
  },
  vestigingen: {
    titel: 'Vestigingen',
    kort: 'De 8 clubs met adres, openingstijden en bemande uren.',
    bron: 'De 8 vestigingen van Fit Factory',
    perLaag: {
      regio: 'Alle 8 vestigingen, club check per vestiging.',
      clubmanager: 'De eigen vestiging.',
    },
  },
  beheer: {
    titel: 'Beheer',
    kort: 'Accounts, lagen, clubcomputers en rechten.',
    bron: 'Lagen en rechten van de personeelsapp',
    perLaag: {
      regio: 'Wie welke laag heeft, wat elke laag ziet en wie klaar is om in te loggen.',
    },
  },
}

/** Ziet deze laag dit onderdeel? Een regel in `perLaag` = ja. */
export function zietOnderdeel(laag: Laag, onderdeel: Onderdeel): boolean {
  return ONDERDEEL[onderdeel].perLaag[laag] !== undefined
}

/** De onderdelen van een laag, in vaste volgorde. */
export function onderdelenVan(laag: Laag): Onderdeel[] {
  return ONDERDELEN.filter((o) => zietOnderdeel(laag, o))
}

/** `?als=` uit de adresbalk; zonder of onbekend = regio. */
export function leesLaag(v: unknown): Laag {
  const w = Array.isArray(v) ? v[0] : v
  return isLaag(w) ? w : 'regio'
}

/** Pad binnen de testomgeving met de gekozen laag erbij (regio is de standaard, die laat het weg). */
export function testPad(onderdeel: Onderdeel | null, laag: Laag): string {
  const pad = onderdeel ? `/testomgeving/${onderdeel}` : '/testomgeving'
  return laag === 'regio' ? pad : `${pad}?als=${laag}`
}

/** De hoofdstukken van Smartcom. Leeg tot de eigenaar de protocollen aanlevert. */
export const SMARTCOM_HOOFDSTUKKEN = [
  'Abonnementen en prijzen',
  'Ziek melden en verlof',
  'Openen en sluiten',
  'Nieuw lid en intake',
  'Opzeggen, pauzeren en wijzigen',
  'Klachten',
  'Ongeval en EHBO',
  'Schoonmaak en onderhoud',
  'Huisregels',
  'Personeelszaken',
] as const
