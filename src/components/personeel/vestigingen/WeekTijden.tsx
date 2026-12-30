import { DAGEN, DAG_LABEL, type Week } from '@/lib/personeel/inrichten'

// Openingstijden en bemande uren naast elkaar, een regel per dag.

export function WeekTijden({ open, bemand }: { open: Week; bemand: Week }) {
  return (
    <table className="pa-weektijden">
      <thead>
        <tr><th scope="col">Dag</th><th scope="col">Open</th><th scope="col">Bemand</th></tr>
      </thead>
      <tbody>
        {DAGEN.map((d) => (
          <tr key={d}>
            <th scope="row">{DAG_LABEL[d]}</th>
            <td>{open[d] ? `${open[d][0]} tot ${open[d][1]}` : <span className="pa-zacht">Dicht</span>}</td>
            <td>{bemand[d] ? `${bemand[d][0]} tot ${bemand[d][1]}` : <span className="pa-zacht">Niet bemand</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
