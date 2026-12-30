import type { PaginaProps } from '@/lib/personeel/pagina'
import Notities from '../../notities/page'

// /testomgeving/pt/notities: het notitieboek van personal training. PT is geen
// club, daarom een vast adres; wie het boek niet mag zien krijgt een 404.

export { metadata } from '../../notities/page'

export default function PtNotities({ searchParams }: PaginaProps) {
  return <Notities params={Promise.resolve({ vestiging: 'pt' })} searchParams={searchParams} />
}
