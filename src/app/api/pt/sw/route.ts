// GET /api/pt/sw — de service worker van de PT-app, alleen voor pushmeldingen.
// Geen cache van pagina's of gegevens: de PT-app toont klant- en leadgegevens
// achter een pincode, die horen nooit in een cache op het toestel.
// Via /api zodat de domeinregels van de proxy er niet tussen komen; de kop
// Service-Worker-Allowed laat hem werken voor de scope van de PT'er (/<naam>).

const SW = `/* Fit Factory PT: service worker, alleen pushmeldingen (geen cache). */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const ICOON = '/icons/pt-192.png'

function veiligeLink(link) {
  return typeof link === 'string' && /^\\/[a-z0-9-]{1,40}(\\/[a-z0-9/-]{0,80})?$/i.test(link) ? link : '/'
}

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = {} }
  const titel = typeof data.t === 'string' && data.t ? data.t.slice(0, 80) : 'Fit Factory PT'
  const tekst = typeof data.b === 'string' ? data.b.slice(0, 240) : ''
  event.waitUntil(self.registration.showNotification(titel, {
    body: tekst,
    icon: ICOON,
    badge: ICOON,
    tag: typeof data.g === 'string' ? data.g.slice(0, 80) : undefined,
    data: { link: veiligeLink(data.u) },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = veiligeLink(event.notification.data && event.notification.data.link)
  event.waitUntil((async () => {
    const doel = new URL(link, self.location.origin).href
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const venster of vensters) {
      if ('focus' in venster) {
        await venster.focus()
        if ('navigate' in venster) await venster.navigate(doel).catch(() => undefined)
        return
      }
    }
    await self.clients.openWindow(doel)
  })())
})
`

export function GET() {
  return new Response(SW, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Service-Worker-Allowed': '/',
      'Cache-Control': 'no-cache',
      'X-Robots-Tag': 'noindex',
    },
  })
}
