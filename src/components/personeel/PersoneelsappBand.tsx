import Link from 'next/link'

// Band bovenaan het Fit Factory-gedeelte van AI Your Gym als het in de
// personeelsapp op fitfactorypt.nl draait (src/lib/personeel/brug.ts). Alleen
// Nederlands: de personeelsapp is van Fit Factory, niet van AI Your Gym.
export function PersoneelsappBand() {
  return (
    <div className="club-personeelsapp">
      <span>Personeelsapp, testomgeving. Alleen jij ziet dit.</span>
      <Link href="/testomgeving">Terug naar de testomgeving</Link>
    </div>
  )
}
