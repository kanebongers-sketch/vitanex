// ─── Personeelsapp Fit Factory: lagen en onderdelen (PUUR) ──────────────────
// Testomgeving (opdracht Kane 29-12-2026). Vier lagen:
//   regio        regiomanager (Kane) en de eigenaren: alles, alle vestigingen
//   clubmanager  de eigen vestiging(en): plannen, goedkeuren, team
//   trainer      eigen rooster, uren en taken. Een personal trainer is altijd
//                trainer, met PT als extra recht (`pt` in de sessie, Kane 31-12-2026)
//   clubcomputer het account dat op de pc in de club openstaat: alleen wat
//                op de vloer nodig is, nooit persoonlijke gegevens of uren
// Wie wat ziet staat alleen hier (`zietOnderdeel`); elke pagina vraagt het na.

export const LAGEN = ['regio', 'clubmanager', 'trainer', 'clubcomputer'] as const
export type Laag = (typeof LAGEN)[number]

export const LAAG_LABEL: Record<Laag, string> = {
  regio: 'Regiomanager en eigenaren',
  clubmanager: 'Clubmanager',
  trainer: 'Trainer',
  clubcomputer: 'Clubcomputer',
}

export const LAAG_UITLEG: Record<Laag, string> = {
  regio: 'Ziet alles van alle 8 vestigingen.',
  clubmanager: 'Ziet en plant de eigen vestiging.',
  trainer: 'Eigen rooster, uren en taken; een PT\'er heeft daarnaast PT.',
  clubcomputer: 'Staat open op de pc in de club: vandaag, taken en protocollen.',
}

export function isLaag(v: unknown): v is Laag {
  return typeof v === 'string' && (LAGEN as readonly string[]).includes(v)
}

export const ONDERDELEN = ['rooster', 'uren', 'taken', 'lessen', 'clubinfo', 'notities', 'smartcom', 'pt', 'clubzaken', 'team', 'vestigingen', 'instellingen', 'beheer'] as const
export type Onderdeel = (typeof ONDERDELEN)[number]

export function isOnderdeel(v: unknown): v is Onderdeel {
  return typeof v === 'string' && (ONDERDELEN as readonly string[]).includes(v)
}

export interface OnderdeelInfo {
  titel: string
  kort: string
  /** Waar de gegevens vandaan komen, eerlijk benoemd. */
  bron: string
  /** Wat elke laag hier nu kan, nooit een belofte; geen regel = ziet het onderdeel niet. */
  perLaag: Partial<Record<Laag, string>>
}

export const ONDERDEEL: Record<Onderdeel, OnderdeelInfo> = {
  rooster: {
    titel: 'Rooster',
    kort: 'Diensten per vestiging, ruilen en open diensten.',
    bron: 'Rooster van de personeelsapp',
    perLaag: {
      regio: 'Alle roosters, bezetting per vestiging, gaten in de week.',
      clubmanager: 'Rooster van de eigen vestiging maken (meteen zichtbaar voor het team) en ruilen goedkeuren.',
      trainer: 'Het hele rooster van de eigen vestiging, ruil aanvragen, open diensten oppakken.',
      clubcomputer: 'Wie er deze week werkt, per persoon te filteren (alleen lezen).',
    },
  },
  uren: {
    titel: 'Uren',
    kort: 'Gewerkte uren doorgeven, uiterlijk de 16e.',
    bron: 'Uren uit het rooster, per periode van de 21e tot en met de 20e',
    perLaag: {
      regio: 'Uren van iedereen per periode, exporteren voor de administratie en als verwerkt markeren.',
      clubmanager: 'Zien wie de uren van de eigen vestiging al heeft doorgegeven, en namens iemand invoeren.',
      trainer: 'Eigen uren van de 21e tot en met de 20e doorgeven, uiterlijk de 16e.',
    },
  },
  taken: {
    titel: 'Taken en poetsrooster',
    kort: 'Dagelijkse taken, afsluitronde en poetsrooster.',
    bron: 'De takenlijst van Budel, bij alle vestigingen',
    perLaag: {
      regio: 'Per vestiging hoeveel er deze week gedaan is, en de takenlijsten beheren.',
      clubmanager: 'Taken en poetsrooster van de eigen vestiging: afvinken, terugkijken en beheren.',
      trainer: 'Taken van de eigen club afvinken.',
      clubcomputer: 'Taken en poetsrooster van vandaag en deze week, afvinken met je naam.',
    },
  },
  lessen: {
    titel: 'Groepslessen',
    kort: 'Het groepslesrooster van de club, zoals op fitfactory.nl.',
    bron: 'fitfactory.nl, vanzelf bijgewerkt',
    perLaag: {
      regio: 'Het groepslesrooster van alle vestigingen.',
      clubmanager: 'Het groepslesrooster van de eigen vestiging.',
      trainer: 'Het groepslesrooster van de eigen vestiging.',
      clubcomputer: 'De groepslessen van vandaag en de hele week.',
    },
  },
  clubinfo: {
    titel: 'Clubinfo',
    kort: 'Tijden, abonnementen, voorzieningen en veelgestelde vragen van fitfactory.nl.',
    bron: 'fitfactory.nl, vanzelf bijgewerkt',
    perLaag: {
      regio: 'Wat er op de website over elke vestiging staat.',
      clubmanager: 'Wat er op de website over de eigen vestiging staat.',
      trainer: 'Antwoord op vragen van leden: prijzen, tijden en voorwaarden.',
      clubcomputer: 'Aan de balie: prijzen, tijden en veelgestelde vragen.',
    },
  },
  notities: {
    titel: 'Notities',
    kort: 'Een notitieboek per club, plus een voor personal training.',
    bron: 'Zelf ingevoerd in de personeelsapp',
    perLaag: {
      regio: 'Het notitieboek van PT. De notities van een club ziet alleen de club zelf.',
      clubmanager: 'Notitieboek van de eigen vestiging: schrijven, vastzetten, opruimen.',
      trainer: 'Notitieboek van de eigen vestiging en van PT lezen en aanvullen.',
      clubcomputer: 'Notitieboek van de club lezen en aanvullen.',
    },
  },
  smartcom: {
    titel: 'Smartcom',
    kort: 'De protocollen van Fit Factory, per hoofdstuk en doorzoekbaar.',
    bron: 'Zelf geschreven; de inhoud komt van de eigenaar',
    perLaag: {
      regio: 'Protocollen schrijven, wijzigen en publiceren, en zien wie een versie heeft gelezen.',
      clubmanager: 'Alles lezen, zoeken en zien wie van de club een versie heeft gelezen.',
      trainer: 'Alles lezen, zoeken en bevestigen dat je het gelezen hebt.',
      clubcomputer: 'Alles lezen en zoeken aan de balie.',
    },
  },
  pt: {
    titel: 'PT en leads',
    kort: 'Leads, klanten en sessies staan in de PT-app.',
    bron: 'De PT-app zoals die nu draait',
    perLaag: {
      regio: 'Lopende trajecten per club, en vanaf hier open je de PT-app met alle cijfers en het team.',
      clubmanager: 'Hoeveel PT-trajecten er op je club lopen en welke. Vanaf hier open je ook je eigen PT-app, als je er een hebt.',
      trainer: 'Alleen voor personal trainers: vanaf hier open je je eigen PT-app met leads, klanten en sessies.',
    },
  },
  clubzaken: {
    titel: 'Clubzaken',
    kort: 'Facilitair, inkopen, declaraties en klachten.',
    bron: 'Zelf ingevoerd in de personeelsapp',
    perLaag: {
      regio: 'Alle zaken van alle vestigingen oppakken en afhandelen, en kiezen wie een soort afhandelt.',
      clubmanager: 'Storingen, bestellingen, declaraties en klachten van de eigen vestiging melden en volgen.',
    },
  },
  team: {
    titel: 'Team',
    kort: 'Medewerkers, functies en contactgegevens.',
    bron: 'Medewerkers uit de PT-app en zelf toegevoegd',
    perLaag: {
      regio: 'Iedereen van alle vestigingen toevoegen en wijzigen.',
      clubmanager: 'Het team van de eigen vestiging: trainers en PT\'ers toevoegen en wijzigen.',
    },
  },
  vestigingen: {
    titel: 'Vestigingen',
    kort: 'De 8 clubs met adres, openingstijden en bemande uren.',
    bron: 'De 8 vestigingen van Fit Factory',
    perLaag: {
      regio: 'Alle 8 vestigingen bekijken en de gegevens wijzigen.',
      clubmanager: 'Gegevens, tijden en team van de eigen vestiging (alleen lezen).',
    },
  },
  instellingen: {
    titel: 'Instellingen',
    kort: 'Kiezen welke onderdelen de club gebruikt.',
    bron: 'Zelf ingesteld per club',
    perLaag: {
      regio: 'Per club onderdelen aan of uit zetten.',
      clubmanager: 'De app van de eigen vestiging inrichten: onderdelen aan of uit zetten.',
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

/** Ziet deze laag dit onderdeel? Een regel in `perLaag` = ja; een trainer ziet PT alleen met het extra recht `pt`. */
export function zietOnderdeel(laag: Laag, onderdeel: Onderdeel, pt = false): boolean {
  if (onderdeel === 'pt' && laag === 'trainer' && !pt) return false
  return ONDERDEEL[onderdeel].perLaag[laag] !== undefined
}

/** De onderdelen van een laag, in vaste volgorde. */
export function onderdelenVan(laag: Laag, pt = false): Onderdeel[] {
  return ONDERDELEN.filter((o) => zietOnderdeel(laag, o, pt))
}

/** "Bekijk als": elke laag, en een trainer ook met het extra recht PT. */
export const ALS_KEUZES = ['regio', 'clubmanager', 'trainer', 'pt', 'clubcomputer'] as const
export type Als = (typeof ALS_KEUZES)[number]
export const alsLabel = (a: Als): string => (a === 'pt' ? 'Trainer met PT' : LAAG_LABEL[a])

export function isAls(v: unknown): v is Als {
  return typeof v === 'string' && (ALS_KEUZES as readonly string[]).includes(v)
}

/** De keuze uit de cookie van "Bekijk als"; zonder of onbekend = regio. */
export function leesAls(v: unknown): Als {
  const w = Array.isArray(v) ? v[0] : v
  return isAls(w) ? w : 'regio'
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
