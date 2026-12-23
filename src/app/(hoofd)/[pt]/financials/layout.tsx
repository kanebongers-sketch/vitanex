import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'
import { FinNav } from '@/components/lifeos/pt-financials/FinNav'

// /<naam>/financials — PT Financials. Alleen Kane (beheerder) en de eigenaren;
// iedereen anders krijgt een 404 (finPagina). Niet ingelogd: de PT-layout toont het inloggen.

export const metadata: Metadata = { title: 'PT Financials · Fit Factory PT', robots: { index: false, follow: false } }

export default async function FinancialsLayout({ children, params }: { children: ReactNode; params: Promise<{ pt: string }> }) {
  const { pt } = await params
  const t = await finPagina(pt)
  if (!t) return null
  return (
    <div className="finx">
      <header className="finx-kop">
        <p className="finx-boven">Fit Factory PT</p>
        <h1>PT Financials</h1>
      </header>
      <FinNav code={t.link.code} />
      {children}
    </div>
  )
}
