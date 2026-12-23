'use client'

import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// De grafieken van PT Financials. De getallen komen van de server (`bereken`);
// hier wordt alleen getekend. Bedragen zijn centen en worden als euro's getoond.

export interface MaandRij {
  label: string
  omzet: number
  kosten: number
  winst: number
  personeel: number
}

export interface VestigingRij {
  naam: string
  omzet: number
  personeel: number
  marge: number | null
}

const EURO = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const euro = (c: number) => EURO.format(c / 100)
const kort = (c: number) => (Math.abs(c) >= 100_000_00 ? `${Math.round(c / 100_000)}k` : Math.abs(c) >= 1_000_00 ? `${(c / 100_000).toFixed(1)}k` : String(Math.round(c / 100)))

const AS = { stroke: 'var(--text-4)', fontSize: 11, tickLine: false, axisLine: false } as const
const TIP = {
  contentStyle: { background: 'var(--bg-raised, #1c1c22)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 },
  labelStyle: { color: 'var(--text-2)' },
  formatter: (v: unknown) => (typeof v === 'number' ? euro(v) : String(v)),
}

export function MaandGrafiek({ data, winstLabel }: { data: readonly MaandRij[]; winstLabel: string }) {
  if (data.every((d) => d.omzet === 0 && d.kosten === 0)) return <p className="ptd-leeg">Nog geen omzet of kosten in deze maanden.</p>
  return (
    <div className="finx-grafiek" role="img" aria-label="Omzet, kosten en winst per maand">
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={[...data]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="label" {...AS} />
          <YAxis {...AS} tickFormatter={kort} width={44} />
          <Tooltip {...TIP} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="omzet" name="Omzet" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="kosten" name="Kosten" fill="var(--text-4)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Line dataKey="winst" name={winstLabel} stroke="var(--status-success, #4ade80)" strokeWidth={2} dot={false} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function VestigingGrafiek({ data }: { data: readonly VestigingRij[] }) {
  if (data.every((d) => d.omzet === 0 && d.personeel === 0)) return <p className="ptd-leeg">Nog geen omzet of personeelskosten per vestiging in deze periode.</p>
  return (
    <div className="finx-grafiek" role="img" aria-label="Omzet en personeelskosten per vestiging">
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={[...data]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="naam" {...AS} />
          <YAxis {...AS} tickFormatter={kort} width={44} />
          <Tooltip {...TIP} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="omzet" name="Omzet" fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={32} />
          <Bar dataKey="personeel" name="Personeelskosten" fill="var(--text-4)" radius={[4, 4, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
