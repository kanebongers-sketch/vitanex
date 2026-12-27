import type { KennisCategorie } from '@/lib/lifeos/pt-dashboard/kennis'
import { beeldVan } from '@/lib/lifeos/pt-dashboard/kennis-beeld'

// De foto bij een document: als kaartbeeld in de kennisbank en als omslag in de
// lezer, zoals de cover van een echt document (keuze per document in
// kennis-beeld.ts, de brede 5:2-uitsnede). Nooit schermbreed op de pc: de
// omslag staat daar naast de titel, zodat de foto scherp blijft.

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
