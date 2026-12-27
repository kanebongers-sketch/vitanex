import type { KennisCategorie } from '@/lib/lifeos/pt-dashboard/kennis'

// De foto bij een document: als kaartbeeld in de kennisbank en als omslag in de
// lezer, zoals de cover van een echt document. Beelden uit de eigen fotoshoot
// (10-11-2026, de brede 5:2-uitsnede; coaching niet, daar valt een hoofd weg).
// Nooit schermbreed op de pc: de omslag staat daar naast de titel, zodat de
// foto scherp blijft.

type Beeld = 'stretch' | 'ingang' | 'binnen' | 'highfive' | 'touwen' | 'loopband'

const PER_SLUG: Record<string, Beeld> = {
  'pt-protocol': 'ingang',
  intake: 'stretch',
  'abonnementen-intern': 'binnen',
  'handleiding-personal-trainers': 'loopband',
  'pt-academy-dag-1': 'highfive',
  'pt-academy-dag-2': 'touwen',
  'pt-academy-dag-3': 'loopband',
  'abonnementen-klant': 'highfive',
  'fit-guide': 'touwen',
  'fit-guide-en': 'touwen',
}

const PER_CATEGORIE: Record<KennisCategorie, Beeld> = {
  protocollen: 'ingang',
  klant: 'touwen',
  academy: 'highfive',
  handleiding: 'loopband',
  overig: 'binnen',
}

export function beeldVan(slug: string, categorie: KennisCategorie): Beeld {
  return PER_SLUG[slug] ?? PER_CATEGORIE[categorie]
}

interface Props {
  slug: string
  categorie: KennisCategorie
  soort: 'kaart' | 'omslag'
}

export function DocBeeld({ slug, categorie, soort }: Props) {
  const b = beeldVan(slug, categorie)
  // Kaart: hooguit ~420 px breed; omslag: telefoon volle breedte, pc ~620 px.
  const sizes = soort === 'kaart' ? '(min-width: 1100px) 420px, (min-width: 560px) 50vw, 100vw' : '(min-width: 1100px) 620px, 100vw'
  return (
    <picture className={soort === 'kaart' ? 'ffk-kaart-beeld' : 'ffk-omslag'}>
      <source
        srcSet={`/fitfactory/${b}-breed-1000.webp 1000w, /fitfactory/${b}-breed-1600.webp 1600w`}
        sizes={sizes}
        type="image/webp"
      />
      {/* Sfeerbeeld uit de fotoshoot van het PT-team. Puur decoratief, dus een lege alt. */}
      <img
        src={`/fitfactory/${b}-800.jpg`}
        alt=""
        width={1000}
        height={400}
        loading={soort === 'omslag' ? 'eager' : 'lazy'}
        decoding="async"
      />
    </picture>
  )
}
