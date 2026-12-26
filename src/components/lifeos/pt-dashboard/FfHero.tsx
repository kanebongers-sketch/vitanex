import type { CSSProperties, ReactNode } from 'react'

// De sfeerfoto met donkere overloop en een grote kop, dezelfde opbouw als de
// covers van de Fit Factory PT-documenten (Fit Guide, PT Protocol). De beelden
// komen uit de eigen fotoshoot (10-11-2026), uitgesneden en gecomprimeerd tot
// webp (800 en 1600 breed) met een jpg als terugval.

const BEELDEN = {
  team: { naam: 'team', groot: 1257, hoogte: 533, focus: 'center 30%' },
  highfive: { naam: 'highfive', groot: 1600, hoogte: 533, focus: 'center 22%' },
  coaching: { naam: 'coaching', groot: 1600, hoogte: 533, focus: 'center 25%' },
  stretch: { naam: 'stretch', groot: 1600, hoogte: 533, focus: 'center 18%' },
  touwen: { naam: 'touwen', groot: 1600, hoogte: 533, focus: 'center 20%' },
  loopband: { naam: 'loopband', groot: 1600, hoogte: 533, focus: 'center 40%' },
} as const

export type HeroBeeld = keyof typeof BEELDEN

interface Props {
  boventitel: string
  titel: string
  beeld?: HeroBeeld
  children?: ReactNode
}

export function FfHero({ boventitel, titel, beeld = 'team', children }: Props) {
  const b = BEELDEN[beeld]
  return (
    <section className="ff-hero" aria-label={titel} style={{ '--ff-hero-focus': b.focus } as CSSProperties}>
      <picture>
        <source srcSet={`/fitfactory/${b.naam}-800.webp 800w, /fitfactory/${b.naam}-${b.groot}.webp ${b.groot}w`} sizes="(min-width: 960px) 928px, 100vw" type="image/webp" />
        {/* Sfeerbeeld uit de fotoshoot van het PT-team. Puur decoratief, dus een lege alt. */}
        <img src={`/fitfactory/${b.naam}-800.jpg`} alt="" width={800} height={b.hoogte} loading="eager" decoding="async" />
      </picture>
      <div className="ff-hero-tekst">
        <p className="ff-boventitel">{boventitel}</p>
        <h1>{titel}</h1>
        <hr className="ff-streep" />
        {children}
      </div>
    </section>
  )
}
