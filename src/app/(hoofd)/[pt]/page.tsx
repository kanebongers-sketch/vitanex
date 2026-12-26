import { meekijker, ptGegevens, ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { haalDossierStand } from '@/lib/lifeos/pt-dashboard/dossier-opslag'
import { dossierTaken } from '@/lib/lifeos/pt-dashboard/dossier-agenda'
import { meestGebruikteClub, ptOverzicht } from '@/lib/lifeos/pt-dashboard/overzicht'
import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { doelenWeergave } from '@/lib/lifeos/pt-dashboard/doelen'
import { Overzicht, SnelleKnoppen } from '@/components/lifeos/pt-dashboard/Overzicht'
import { TeDoenLijst } from '@/components/lifeos/pt-dashboard/TeDoenLijst'
import { openKennismakingen, teBedanken, teDoen } from '@/lib/lifeos/pt-dashboard/te-doen'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { BeginschermHint } from '@/components/lifeos/pt-dashboard/BeginschermHint'
import { EigenaarTeam } from '@/components/lifeos/pt-eigenaar/EigenaarTeam'
import { zietGroeiplan } from '@/lib/lifeos/leads/links'
import { haalGroeiplan } from '@/lib/lifeos/pt-dashboard/groeiplan-opslag'
import { GroeiplanKaart } from '@/components/lifeos/pt-groei/GroeiplanKaart'
import { haalBelangrijkVoorPt } from '@/lib/lifeos/pt-dashboard/belangrijk-opslag'
import { Belangrijk } from '@/components/lifeos/pt-dashboard/Belangrijk'
import { ptTaken } from '@/lib/lifeos/pt-dashboard/pt-taken'
import { SessiesDezeWeek } from '@/components/lifeos/pt-dashboard/SessiesDezeWeek'
import { haalSessies } from '@/lib/lifeos/pt-dashboard/sessies-opslag'
import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { stopSignalen } from '@/lib/lifeos/pt-dashboard/stopsignaal'
import { PushMeldingen } from '@/components/lifeos/pt-dashboard/PushMeldingen'
import { ptPubliekeSleutel } from '@/lib/lifeos/pt-push/sleutels'

// /<naam> — Home van de PT'er (of, voor een eigenaar, het hele team). Besluit
// Kane 26-12-2026 ("zo simpel mogelijk"): van boven naar beneden wat je vandaag
// doet. Belangrijk (zolang er iets open is), de twee knoppen, sessies afvinken,
// een lijst Te doen, en onderaan hoe je ervoor staat. Grafieken staan bij Groei.

export default async function PtOverzichtPagina({ params }: { params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const mee = await meekijker(pt)
  if (mee) return <EigenaarTeam code={mee.code} />
  const g = await ptGegevens(pt)
  if (!g) return null
  if (!g.leads || !g.klanten) return <Foutmelding bericht="Je gegevens konden niet geladen worden. Vernieuw de pagina." />
  const club = meestGebruikteClub(g.leads, g.klanten)
  const s = await ptSessie(pt)
  const [stand, groeiplan, belangrijk, sessies] = s
    ? await Promise.all([
        haalDossierStand(s.admin, g.link, g.klanten.map((k) => k.id)),
        zietGroeiplan(g.link.rol) ? haalGroeiplan(s.admin, g.link.userId) : null,
        // "Belangrijk" is een extra laag: niet leesbaar → het startscherm zonder dat blok.
        haalBelangrijkVoorPt(s.admin, g.link.userId, g.link.persoonId),
        // Vier maanden: deze week om af te vinken, de rest voor het stopsignaal (ook wie al lang wegblijft).
        haalSessies(s.admin, g.link, g.klanten.map((k) => k.id), plusDagen(g.vandaag, -120)),
      ])
    : [new Map(), null, null, null]
  const o = ptOverzicht(g.leads, g.klanten, g.vandaag)
  const lijst = teDoen(
    ptTaken(g.leads, g.klanten, stand, g.vandaag),
    dossierTaken(g.klanten, stand, g.vandaag),
    o.zonderPlan,
    sessies ? stopSignalen(g.klanten, sessies, stand, g.vandaag) : [],
    { kennismaking: openKennismakingen(g.leads, g.vandaag), bedank: teBedanken(g.leads, g.klanten) },
  )
  return (
    <>
      <FfHero beeld="highfive" boventitel={club ? `Personal Trainer · ${CLUB_LABEL[club]}` : 'Personal Trainer'} titel={`Hoi ${g.link.naam}`} />
      {belangrijk ? <Belangrijk code={g.link.code} b={belangrijk.b} maten={belangrijk.maten} /> : null}
      <SnelleKnoppen code={g.link.code} />
      <div className="ptd-duo">
        <TeDoenLijst code={g.link.code} vandaag={g.vandaag} lijst={lijst} />
        {sessies ? <SessiesDezeWeek code={g.link.code} vandaag={g.vandaag} klanten={g.klanten} begin={sessies} /> : null}
      </div>
      <div className="ptd-duo">
        <Overzicht o={o} doelen={doelenWeergave(g.doelen, g.leads, g.klanten, g.vandaag)} />
        {groeiplan ? <GroeiplanKaart code={g.link.code} focus={groeiplan.plan.focus} /> : null}
      </div>
      {g.link.rol === 'pt' ? <PushMeldingen code={g.link.code} sleutel={ptPubliekeSleutel(process.env)} /> : null}
      <BeginschermHint />
    </>
  )
}
