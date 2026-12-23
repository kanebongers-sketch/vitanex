// ─── PT Financials — periodes afsluiten en heropenen (SERVER-ONLY) ──────────

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import { laadLiveInvoer, laadMeta } from './opslag'
import { kanAfsluiten, leesMomentopname, maakMomentopname, type Momentopname } from './periodes'
import { maandVol as maandLabel } from './rapportage'
import { bereken } from './resultaat'

type Uitslag = { ok: true } | { ok: false; fout: string; status: number }

/** Sluit een of meer maanden (een kwartaal = drie maanden). Alles of niets per maand, elke maand in het auditlog. */
export async function sluitAf(admin: SupabaseClient, link: LeadLink, maanden: readonly string[], vandaag: string): Promise<Uitslag> {
  const lijst = [...new Set(maanden)].sort()
  if (lijst.length === 0 || lijst.some((m) => !kanAfsluiten(m, vandaag))) return { ok: false, fout: 'Alleen maanden die helemaal voorbij zijn kunnen worden afgesloten.', status: 400 }
  const meta = await laadMeta(admin, link.userId)
  if (!meta) return { ok: false, fout: 'De gegevens konden niet worden gelezen.', status: 502 }
  const al = lijst.filter((m) => meta.afgesloten.includes(m))
  const open = lijst.filter((m) => !al.includes(m))
  if (open.length === 0) return { ok: true }
  const live = await laadLiveInvoer(admin, link.userId, meta, { van: `${open[0]}-01`, tot: `${open[open.length - 1]}-31` })
  if (!live) return { ok: false, fout: 'De gegevens konden niet worden gelezen.', status: 502 }
  for (const maand of open) {
    const opname = maakMomentopname(live, maand)
    const { error } = await admin.from('pt_fin_periodes').insert({ user_id: link.userId, maand, afgesloten_door: link.naam, momentopname: opname })
    if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, fout: `${maandLabel(maand)} kon niet worden afgesloten.`, status: 502 }
    if (!error) await logAudit(admin, link, 'periode_afgesloten', maandLabel(maand), maand, { ...opname.resultaat })
  }
  return { ok: true }
}

/** Heropenen: de maand rekent weer met de actuele gegevens. De oude momentopname staat in het auditlog. */
export async function heropen(admin: SupabaseClient, link: LeadLink, maand: string, reden: string): Promise<Uitslag> {
  if (reden.trim().length < 3) return { ok: false, fout: 'Geef een reden op (komt in het auditlog).', status: 400 }
  const { data, error } = await admin.from('pt_fin_periodes').delete().eq('user_id', link.userId).eq('maand', maand).select('momentopname, afgesloten_op, afgesloten_door')
  if (error) return { ok: false, fout: 'Heropenen is niet gelukt.', status: 502 }
  if (!data || data.length === 0) return { ok: false, fout: 'Deze maand is niet afgesloten.', status: 404 }
  const m = leesMomentopname(data[0].momentopname)
  await logAudit(admin, link, 'periode_heropend', maandLabel(maand), maand, { reden: reden.trim().slice(0, 300), afgesloten_op: data[0].afgesloten_op, afgesloten_door: data[0].afgesloten_door, resultaat_bij_afsluiten: m?.resultaat ?? null })
  return { ok: true }
}

export interface PeriodeRij {
  maand: string
  dicht: { op: string; door: string; resultaat: Momentopname['resultaat'] } | null
  /** Verschil tussen de afsluiting en wat de maand nu live zou zijn (bijv. sessies die later zijn ingevoerd). */
  correctie: { omzet: number; personeel: number; netto: number } | null
  ontbreekt: string[]
  transacties: number
}

/** Het overzicht van de laatste maanden: open of dicht, ontbrekende gegevens en correcties. */
export async function periodeOverzicht(admin: SupabaseClient, userId: string, maanden: readonly string[]): Promise<PeriodeRij[] | null> {
  const meta = await laadMeta(admin, userId)
  if (!meta || maanden.length === 0) return null
  const van = `${maanden[0]}-01`
  const tot = `${maanden[maanden.length - 1]}-31`
  const [live, per, fac] = await Promise.all([
    laadLiveInvoer(admin, userId, meta, { van, tot }),
    admin.from('pt_fin_periodes').select('maand, afgesloten_op, afgesloten_door, momentopname').eq('user_id', userId).gte('maand', maanden[0]),
    admin.from('pt_fin_facturen').select('factuurdatum, aangemaakt_op').eq('user_id', userId).in('status', ['geupload', 'te_controleren']),
  ])
  if (!live || per.error || fac.error) return null
  const dicht = new Map((per.data ?? []).map((p) => [p.maand as string, p]))
  const openFacturen = new Map<string, number>()
  for (const f of fac.data ?? []) {
    const m = (f.factuurdatum ?? f.aangemaakt_op)?.slice(0, 7)
    if (m) openFacturen.set(m, (openFacturen.get(m) ?? 0) + 1)
  }
  return maanden.map((maand) => {
    const r = bereken(live, { periode: { van: `${maand}-01`, tot: `${maand}-31` } })
    const ontbreekt: string[] = []
    if (r.omzet.transacties === 0) ontbreekt.push('geen Sportivity-gegevens')
    if (r.ontbreekt.transactiesZonderPt > 0) ontbreekt.push(`${r.ontbreekt.transactiesZonderPt} betalingen zonder PT'er`)
    if (r.ontbreekt.transactiesZonderVestiging > 0) ontbreekt.push(`${r.ontbreekt.transactiesZonderVestiging} betalingen zonder vestiging`)
    if (r.ontbreekt.sessiesZonderTarief > 0) ontbreekt.push(`${r.ontbreekt.sessiesZonderTarief} sessies zonder tarief`)
    if (r.ontbreekt.uurloonOntbreekt > 0) ontbreekt.push(`${r.ontbreekt.uurloonOntbreekt} sessies buiten werktijd zonder uurloon`)
    if (r.ontbreekt.sessiesZonderTijd > 0) ontbreekt.push(`${r.ontbreekt.sessiesZonderTijd} sessies zonder begintijd`)
    if (openFacturen.get(maand)) ontbreekt.push(`${openFacturen.get(maand)} facturen nog te controleren`)
    const d = dicht.get(maand)
    const m = d ? leesMomentopname(d.momentopname) : null
    const correctie = m
      ? { omzet: r.omzet.excl - m.resultaat.omzet.excl, personeel: r.personeel.totaal - m.resultaat.personeel.totaal, netto: r.netto - m.resultaat.netto }
      : null
    return {
      maand,
      dicht: d && m ? { op: d.afgesloten_op as string, door: d.afgesloten_door as string, resultaat: m.resultaat } : null,
      correctie: correctie && (correctie.omzet || correctie.personeel || correctie.netto) ? correctie : null,
      ontbreekt,
      transacties: r.omzet.transacties,
    }
  })
}
