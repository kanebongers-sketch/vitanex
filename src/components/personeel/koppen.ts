import { LAAG_KOP } from '@/lib/personeel/paden'

/** Koppen voor een schrijfactie; "Bekijk als" uit het adres gaat mee. */
export function koppen(): Record<string, string> {
  const als = new URLSearchParams(window.location.search).get('als')
  return { 'Content-Type': 'application/json', ...(als ? { [LAAG_KOP]: als } : {}) }
}
