import Image from 'next/image'

/** Het logo van de personeelsapp: alleen Fit Factory, zonder "Personal Training" (opdracht Kane 31-12-2026). */
export function PaLogo() {
  return <Image src="/fitfactory/logo-ff-400.png" alt="Fit Factory" width={400} height={87} className="ff-logo" priority />
}
