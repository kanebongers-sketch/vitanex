import { notFound, redirect } from 'next/navigation'
import { finPagina } from '@/lib/lifeos/pt-financials/toegang'

// /<naam>/financials/vestigingen/<id> — het eigen dashboard van een vestiging:
// het hoofddashboard met deze vestiging als filter (dezelfde berekening, dezelfde cijfers).

interface Props {
  params: Promise<{ pt: string; id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function VestigingDashboard({ params, searchParams }: Props) {
  const [{ pt, id }, zoek] = await Promise.all([params, searchParams])
  const t = await finPagina(pt)
  if (!t) return null
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(zoek)) if (typeof v === 'string' && k !== 'vestiging') q.set(k, v)
  q.set('vestiging', id)
  redirect(`/${t.link.code}/financials?${q.toString()}`)
}
