// ─── PT Financials — factuur uitlezen met AI (SERVER-ONLY) ──────────────────
// Staat UIT tot Kane akkoord geeft over de kosten: alleen met PT_FIN_AI_ACTIEF=1
// en ANTHROPIC_API_KEY. Het resultaat is altijd een VOORSTEL: de eigenaar of
// Kane controleert, corrigeert en keurt zelf goed; niets telt mee zonder dat.
// We loggen nooit de inhoud van de factuur, alleen het soort fout.

import Anthropic from '@anthropic-ai/sdk'
import { AI_SCHEMA, leesAiVoorstel, type AiVoorstel, type BestandSoort } from './factuur'

export function factuurAiActief(): boolean {
  return process.env.PT_FIN_AI_ACTIEF === '1' && !!process.env.ANTHROPIC_API_KEY?.trim()
}

function model(): string {
  return process.env.PT_FIN_AI_MODEL?.trim() || 'claude-opus-5-6'
}

export type AiUitslag = { ok: true; voorstel: AiVoorstel } | { ok: false; reden: 'uit' | 'geweigerd' | 'onleesbaar' | 'mislukt' }

function opdracht(categorieen: readonly string[]): string {
  return [
    'Lees deze inkoopfactuur van een Nederlands bedrijf uit (Fit Factory, personal training).',
    'Neem alleen over wat er echt op staat; verzin niets. Onbekend of onleesbaar = null.',
    'Datums als JJJJ-MM-DD. Bedragen in euro als getal met een punt als decimaalteken, zonder valutateken (bijv. 1234.56).',
    'bedrag_excl = totaal exclusief btw, btw_bedrag = totaal btw, bedrag_incl = totaal te betalen inclusief btw.',
    'Bij meerdere btw-tarieven: btw_percentage = het hoogste tarief, de bedragen zijn de totalen.',
    `categorie: kies precies een naam uit deze lijst, of null: ${categorieen.join(', ')}.`,
    'terugkerend: maandelijks of jaarlijks als de factuur een abonnement of vaste periode noemt, eenmalig als het een losse aankoop is, anders onbekend.',
    'is_factuur: false als dit geen factuur of bon is.',
  ].join('\n')
}

/** Het bestand als inhoud voor het model. Excel gaat als tekst (de eerste rijen). */
function inhoud(soort: BestandSoort, bytes: Uint8Array, excelTekst: string | null): Anthropic.ContentBlockParam | null {
  const data = Buffer.from(bytes).toString('base64')
  if (soort === 'pdf') return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
  if (soort === 'jpg') return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }
  if (soort === 'png') return { type: 'image', source: { type: 'base64', media_type: 'image/png', data } }
  return excelTekst ? { type: 'text', text: `Factuur uit een Excel-bestand (tabblad als tekst):\n${excelTekst.slice(0, 20_000)}` } : null
}

export async function leesFactuurMetAi(
  soort: BestandSoort,
  bytes: Uint8Array,
  excelTekst: string | null,
  categorieen: readonly { id: string; naam: string }[],
): Promise<AiUitslag> {
  if (!factuurAiActief()) return { ok: false, reden: 'uit' }
  const blok = inhoud(soort, bytes, excelTekst)
  if (!blok) return { ok: false, reden: 'onleesbaar' }
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 1 })
  try {
    const bericht = await client.messages.create({
      model: model(),
      max_tokens: 8000,
      // Uitlezen is geen zware denkklus: lage inspanning, strak schema.
      output_config: { effort: 'low', format: { type: 'json_schema', schema: AI_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: 'user', content: [blok, { type: 'text', text: opdracht(categorieen.map((c) => c.naam)) }] }],
    })
    const stop: string | null = bericht.stop_reason
    if (stop === 'refusal') return { ok: false, reden: 'geweigerd' }
    if (stop !== 'end_turn') return { ok: false, reden: 'onleesbaar' }
    const tekst = bericht.content.find((b) => b.type === 'text')?.text ?? ''
    let ruw: unknown = null
    try {
      ruw = JSON.parse(tekst)
    } catch {
      return { ok: false, reden: 'onleesbaar' }
    }
    const voorstel = leesAiVoorstel(ruw, categorieen)
    return voorstel ? { ok: true, voorstel } : { ok: false, reden: 'onleesbaar' }
  } catch (fout) {
    const status = fout instanceof Anthropic.APIError ? fout.status : undefined
    console.error('[pt-fin/factuur-ai] mislukt', fout instanceof Error ? fout.name : 'onbekend', status ?? '')
    return { ok: false, reden: 'mislukt' }
  }
}

export const AI_REDEN: Record<Exclude<AiUitslag, { ok: true }>['reden'], string> = {
  uit: 'Automatisch uitlezen staat uit. Vul de gegevens zelf in.',
  geweigerd: 'De factuur kon niet automatisch worden uitgelezen. Vul de gegevens zelf in.',
  onleesbaar: 'De factuur kon niet goed worden gelezen. Vul de gegevens zelf in.',
  mislukt: 'Automatisch uitlezen is mislukt. Vul de gegevens zelf in of probeer het later opnieuw.',
}
