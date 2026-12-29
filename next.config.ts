import type { NextConfig } from 'next'
import path from 'path'
import fs from 'fs'
import { SITE_VERBORGEN } from './src/lib/site-modus'
import { aygIndexeren } from './src/lib/aiyourgym/schakelaar'
import { AYG_NOINDEX } from './src/lib/aiyourgym/indexeren'

// Walk up from __dirname until we find node_modules/next.
// This makes the config work in both the main checkout and git worktrees.
let turbopackRoot = __dirname
while (
  !fs.existsSync(path.join(turbopackRoot, 'node_modules', 'next')) &&
  path.dirname(turbopackRoot) !== turbopackRoot
) {
  turbopackRoot = path.dirname(turbopackRoot)
}

// De top-level routes van MentaForce (/home, /lifeos, /login, …), afgeleid uit
// src/app tijdens de build: route-groepen als (app) tellen niet als segment, hun
// kinderen wel. Op fitfactorypt.nl stuurt src/proxy.ts deze routes weg, zodat er
// op het Fit Factory-domein niets van MentaForce te zien is. Automatisch, zodat
// een nieuwe MentaForce-pagina er nooit per ongeluk doorheen glipt.
// Route-groepen kunnen genest zijn: src/app/(hoofd)/(app)/home telt als /home.
// De groep (aiyourgym) heeft een eigen root layout en is nooit van MentaForce.
const GEEN_MENTAFORCE_ROUTE = new Set(['[pt]', 'FitFactoryPT', 'lifeoskane', 'testomgeving', 'clubkane', 'clubinloggen', 'aiyourgym', 'mijn', 'api', 'fonts', 'lead', 'releasev', 'widget'])
const GEEN_MENTAFORCE_GROEP = new Set(['(aiyourgym)'])
function mentaforceRoutes(): string[] {
  const mappen = (dir: string) =>
    fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  const routes = new Set<string>()
  const verzamel = (dir: string) => {
    for (const naam of mappen(dir)) {
      if (GEEN_MENTAFORCE_GROEP.has(naam)) continue
      if (naam.startsWith('(') && naam.endsWith(')')) verzamel(path.join(dir, naam))
      else routes.add(naam)
    }
  }
  verzamel(path.join(__dirname, 'src', 'app'))
  return [...routes].filter((r) => !GEEN_MENTAFORCE_ROUTE.has(r) && !r.startsWith('_') && !r.startsWith('['))
}

// MentaForce draait op releasev.nl/mentaforce (src/lib/mentaforce/basis.ts). Wat
// van de webshop is, blijft van de webshop: de top-level pagina's en API's van
// src/app/(hoofd)/releasev, ook afgeleid tijdens de build.
function webshopMappen(...deel: string[]): string[] {
  const dir = path.join(__dirname, 'src', 'app', '(hoofd)', 'releasev', ...deel)
  const namen = new Set<string>()
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    if (d.name.startsWith('(') && d.name.endsWith(')')) {
      for (const k of fs.readdirSync(path.join(dir, d.name), { withFileTypes: true })) if (k.isDirectory()) namen.add(k.name)
    } else {
      namen.add(d.name)
    }
  }
  return [...namen].filter((n) => !n.startsWith('[') && !n.startsWith('_'))
}

// RELEASE V (releasev.nl) draait in dezelfde app (src/releasev, src/app/(hoofd)/releasev).
// De redirects en de CSP hieronder zijn van MentaForce/Fit Factory en gelden NIET
// voor releasev.nl; de webshop krijgt zijn eigen headers (RELEASEV_HEADERS).
const RELEASEV_HOST = { type: 'host' as const, value: '(www\\.)?releasev\\.(nl|localhost)' }

// Club op een eigen subdomein per sportschool (<slug>.aiyourgym.com, src/lib/club/kern/subdomein.ts).
// Ook daar gelden de MentaForce/LifeOS-redirects niet: /training is daar Club, geen LifeOS.
const CLUB_HOST = { type: 'host' as const, value: '[a-z0-9-]+\\.(aiyourgym\\.com|club\\.localhost)' }
// De verkoopwebsite zelf (aiyourgym.com en www, src/lib/aiyourgym/host.ts): ook daar geen
// MentaForce/LifeOS/PT-redirects. CLUB_HOST vangt www al; dit ook de kale naam en lokaal.
const AYG_HOST = { type: 'host' as const, value: '(www\\.)?aiyourgym\\.(com|localhost)' }

type Redirect = { source: string; destination: string; permanent: boolean; has?: unknown[]; missing?: unknown[] }
function nietOpReleaseV<T extends Redirect>(regels: T[]): T[] {
  return regels.map((regel) => ({ ...regel, missing: [...(regel.missing ?? []), RELEASEV_HOST, CLUB_HOST, AYG_HOST] }))
}

function releaseVHeaders(isProd: boolean) {
  const csp = [
    "default-src 'self'",
    isProd
      ? "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://connect.facebook.net",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://images.unsplash.com https://www.google-analytics.com https://www.googletagmanager.com https://www.facebook.com",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net",
    "font-src 'self' data:",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
  ]
}

const nextConfig: NextConfig = {
  // Twee root layouts: src/app/(hoofd) (Fit Factory, LifeOS, MentaForce, RELEASE V) en
  // src/app/(aiyourgym) (de verkoopwebsite, volledig los). Een adres zonder pagina
  // krijgt dan src/app/global-not-found.tsx (een neutrale 404 zonder merk).
  experimental: {
    globalNotFound: true,
  },
  // Geen kop X-Powered-By: de buitenwereld hoeft niet te zien waarop de site draait.
  poweredByHeader: false,

  env: {
    MENTAFORCE_ROUTES: mentaforceRoutes().join(','),
    RELEASEV_ROUTES: webshopMappen().join(','),
    RELEASEV_APIS: webshopMappen('api').join(','),
  },

  serverExternalPackages: ['pdfkit'],
  transpilePackages: ['three'],

  turbopack: {
    root: turbopackRoot,
  },

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: '*.openfoodfacts.org',
      },
      {
        protocol: 'https',
        hostname: 'images.openfoodfacts.org',
      },
      // RELEASE V: tijdelijke stockfoto's (worden door Unsplash zelf verkleind)
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
    unoptimized: process.env.CAPACITOR_BUILD === 'true',
    // Eigen loader: Unsplash verkleint de (tijdelijke) RELEASE V-foto's zelf; voor alle
    // andere afbeeldingen exact het standaardgedrag van Next.js. Zie het bestand.
    loader: 'custom',
    loaderFile: './src/releasev/lib/image-loader.ts',
  },

  // Tijdelijk verborgen site (src/lib/site-modus.ts): de publieke pagina's sturen
  // met een echte 307 door naar het inlogscherm — vóór er iets gerenderd wordt,
  // dus geen flits van de landing. De pagina's zelf staan er nog.
  async redirects() {
    // De ingang van het PT-team heet mentaforce.nl/FitFactoryPT; oude links
    // (/lead, /lead/joey) sturen door. LET OP: redirects matchen hoofdletter-
    // ONgevoelig — een regel /fitfactorypt → /FitFactoryPT zou op zichzelf
    // lussen. Andere schrijfwijzen vangt src/app/(hoofd)/[pt]/layout.tsx op.
    // Op mentaforce.nl (schakelaar aan) meteen naar het PT-domein, in één stap.
    const opMentaforce = [{ type: 'host' as const, value: '(www\\.)?mentaforce\\.nl' }]
    const leadNaarPtDomein = process.env.FIT_FACTORY_DOMEIN_ACTIEF === '1'
      ? [
          { source: '/lead/:code([a-z0-9-]{2,60})', has: opMentaforce, destination: 'https://fitfactorypt.nl/:code/lead', permanent: true },
          { source: '/lead', has: opMentaforce, destination: 'https://fitfactorypt.nl/', permanent: true },
        ]
      : []
    const leadLinks = [
      ...leadNaarPtDomein,
      { source: '/lead/:code([a-z0-9-]{2,60})', destination: '/:code/lead', permanent: true },
      { source: '/lead', destination: '/FitFactoryPT', permanent: true },
    ]
    // LifeOS verhuisde naar fitfactorypt.nl/lifeoskane: MentaForce is weer de
    // consumenten-app. Oude bladwijzers en de Google-koppel-terugkeer (met query)
    // komen zo op de nieuwe plek uit.
    const LIFEOS = 'https://fitfactorypt.nl/lifeoskane'
    const lifeosLinks = [
      { source: '/kanebongers', destination: LIFEOS, permanent: true },
      { source: '/lifeos', destination: LIFEOS, permanent: true },
      { source: '/lifeos/agenda-categorieen', destination: `${LIFEOS}/categorieen`, permanent: true },
      { source: '/lifeos/pt-team/:pad*', destination: 'https://fitfactorypt.nl/kane', permanent: true },
      { source: '/lifeos/:pad*', destination: `${LIFEOS}/:pad*`, permanent: true },
      { source: '/projecten', destination: `${LIFEOS}/projecten`, permanent: true },
      { source: '/programma', destination: `${LIFEOS}/programma`, permanent: true },
      { source: '/training', destination: `${LIFEOS}/training`, permanent: true },
    ]
    // De Vandaag-kaart heette even /1; het is gewoon /vandaag in MentaForce.
    const vandaagLinks = [
      { source: '/1', destination: '/vandaag', permanent: true },
      { source: '/1/plan', destination: '/vandaag/plan', permanent: true },
    ]
    if (!SITE_VERBORGEN) return nietOpReleaseV([...leadLinks, ...lifeosLinks, ...vandaagLinks])
    return nietOpReleaseV([
      ...leadLinks,
      ...lifeosLinks,
      ...vandaagLinks,
      ...['/', '/contact', '/voorwaarden', '/bedankt', '/register', '/uitnodiging'].map((source) => ({
        source,
        destination: '/login',
        permanent: false,
        // Niet op het Fit Factory-domein: daar is "/" de team-ingang (src/proxy.ts).
        missing: [{ type: 'host' as const, value: '(www\\.)?fitfactorypt\\.nl' }],
      })),
    ])
  },

  async headers() {
    const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
      : '*.supabase.co'
    // LifeOS is een apart Supabase-project (supabase/lifeos-migrations/README.md).
    // De browser PUT PT-documenten rechtstreeks naar diens Storage via een signed
    // upload URL; zonder deze host blokkeert de CSP dat ("Geen verbinding met de opslag").
    const lifeosHost = process.env.LIFEOS_SUPABASE_URL
      ? new URL(process.env.LIFEOS_SUPABASE_URL).host
      : 'bbklogjersviaoocgrve.supabase.co'

    const isProd = process.env.NODE_ENV === 'production'

    // Content-Security-Policy
    //
    // script-src — waarom 'unsafe-inline' er (nog) staat en 'unsafe-eval' niet
    // meer in productie:
    //   * 'unsafe-eval' is alleen in development nodig: React reconstrueert
    //     daar server-stacktraces met eval (zie de Next-guide
    //     content-security-policy.md: "unsafe-eval is not required for
    //     production"). De productiebundel (Turbopack) bevat geen eval; de
    //     CI-build controleert dat niet, dus bij een CSP-melding in de console
    //     eerst hier kijken.
    //   * 'unsafe-inline' is nodig zolang er geen nonce is: Next zet zijn eigen
    //     bootstrap-scripts inline (`self.__next_f.push`). Een nonce vereist een
    //     proxy.ts die per request een nonce maakt én dwingt élke pagina naar
    //     dynamic rendering (geen statische landing meer, elke hit door de
    //     server). Dat is een bewuste latere stap — niet stiekem hier.
    const scriptSrc = isProd ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    const csp = [
      "default-src 'self'",
      scriptSrc,
      // 'unsafe-inline' voor stijlen blijft: framer-motion/R3F zetten style-
      // attributen, en de ui-componenten hebben inline <style>-blokken.
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: https://${supabaseHost} https://*.openfoodfacts.org https://exercisedb.io https://v2.exercisedb.io https://exercisedb-api.vercel.app https://*.exercisedb.io`,
      `connect-src 'self' https://${supabaseHost} wss://${supabaseHost} https://${lifeosHost} https://world.openfoodfacts.org https://exercisedb.io https://v2.exercisedb.io https://exercisedb-api.vercel.app https://*.exercisedb.io https://api.nal.usda.gov`,
      "font-src 'self' data:",
      "frame-src 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "manifest-src 'self'",
      "worker-src 'self' blob:",
      // Alleen in productie: in dev draait alles op http://localhost en zou de
      // browser elk verzoek naar https proberen op te waarderen.
      ...(isProd ? ['upgrade-insecure-requests'] : []),
    ].join('; ')

    // Permissions-Policy — disable unused browser features
    const permissionsPolicy = [
      'camera=()',
      'microphone=()',
      'geolocation=()',
      'payment=()',
      'usb=()',
      'magnetometer=()',
      'accelerometer=()',
      'gyroscope=()',
      'fullscreen=(self)',
    ].join(', ')
    const aygPermissionsPolicy = permissionsPolicy.replace('camera=()', 'camera=(self)')

    const mentaforceHeaders = [
      { key: 'Content-Security-Policy',           value: csp },
      { key: 'X-Content-Type-Options',             value: 'nosniff' },
      { key: 'X-Frame-Options',                    value: 'DENY' },
      { key: 'Referrer-Policy',                    value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy',                 value: permissionsPolicy },
      { key: 'X-DNS-Prefetch-Control',             value: 'on' },
      // Eigen browsing-context-groep: een pagina die wij openen (of die ons
      // opent) krijgt geen `window.opener` naar ons. Er zijn geen popup-
      // flows (OAuth loopt via redirects), dus dit breekt niets.
      { key: 'Cross-Origin-Opener-Policy',         value: 'same-origin' },
      // Onze antwoorden (API-JSON, chunks, afbeeldingen) mag een andere site
      // niet no-cors inladen. `same-site` i.p.v. `same-origin` zodat een
      // www./apex-split of een subdomein het niet breekt.
      { key: 'Cross-Origin-Resource-Policy',       value: 'same-site' },
      // Geen Flash/PDF-crossdomain.xml-beleid: niets mag ons cross-domain lezen.
      { key: 'X-Permitted-Cross-Domain-Policies',  value: 'none' },
      // HSTS — only in production to avoid breaking local dev
      ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []),
      // Verborgen site: nergens in zoekmachines. Werkt alleen als Google de
      // pagina wél mag ophalen (zie app/robots.ts) — anders ziet hij dit nooit
      // en blijven oude resultaten staan.
      ...(SITE_VERBORGEN ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
    ]

    // Alleen voor /widget/...: alles van mentaforceHeaders behalve X-Frame-Options,
    // de CSP (komt uit de proxy) en COOP. CORP cross-origin: het script en de pagina
    // worden op de site van de sportschool geladen.
    const widgetHeaders = [
      { key: 'X-Content-Type-Options',             value: 'nosniff' },
      { key: 'Referrer-Policy',                    value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy',                 value: permissionsPolicy },
      { key: 'Cross-Origin-Resource-Policy',       value: 'cross-origin' },
      { key: 'X-Permitted-Cross-Domain-Policies',  value: 'none' },
      { key: 'X-Robots-Tag',                       value: 'noindex, nofollow' },
      ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []),
    ]

    return [
      // RELEASE V: eigen headers (andere CSP: Unsplash-foto's, GA4, Meta Pixel)
      { source: '/(.*)', has: [RELEASEV_HOST], headers: releaseVHeaders(isProd) },
      // De boekingswidget (/widget/..., src/lib/club/widget) mag in een iframe op de
      // website van een sportschool: daar geen X-Frame-Options en geen algemene CSP.
      // De CSP met frame-ancestors per sportschool zet src/proxy.ts (widgetProxy).
      { source: '/((?!widget/).*)', missing: [RELEASEV_HOST], headers: mentaforceHeaders },
      { source: '/widget/:pad*', missing: [RELEASEV_HOST], headers: widgetHeaders },
      // AI Your Gym: de camera mag op de eigen pagina's (profielfoto met de webcam,
      // QR-check-in). Alleen voor dit domein zelf (self), nooit voor een iframe of
      // andere site; de widget (/widget/...) houdt de camera dicht. Staat na de
      // regels hierboven: bij dezelfde header wint de laatste.
      { source: '/((?!widget/).*)', has: [AYG_HOST], headers: [{ key: 'Permissions-Policy', value: aygPermissionsPolicy }] },
      { source: '/((?!widget/).*)', has: [CLUB_HOST], headers: [{ key: 'Permissions-Policy', value: aygPermissionsPolicy }] },
      // MentaForce onder releasev.nl/mentaforce (src/lib/mentaforce/basis.ts) houdt
      // zijn eigen headers (o.a. de CSP voor Supabase). Deze regels staan ná die van
      // de webshop: bij dezelfde header wint de laatste. De rest van releasev.nl
      // houdt de webshop-headers.
      { source: '/mentaforce', has: [RELEASEV_HOST], headers: mentaforceHeaders },
      { source: '/mentaforce/:pad*', has: [RELEASEV_HOST], headers: mentaforceHeaders },
      // AI Your Gym hoort nog niet in zoekmachines, ook niet als de site actief is
      // (schakelaar AIYOURGYM_INDEXEREN, src/lib/aiyourgym/indexeren.ts). Op elk
      // domein voor de /aiyourgym-paden en op aiyourgym.com voor alles. Voor de
      // Fit Factory-regel hieronder, zodat die op fitfactorypt.nl de strengste blijft.
      ...(aygIndexeren()
        ? []
        : [
            { source: '/aiyourgym', headers: [{ key: 'X-Robots-Tag', value: AYG_NOINDEX }] },
            { source: '/aiyourgym/:pad*', headers: [{ key: 'X-Robots-Tag', value: AYG_NOINDEX }] },
            { source: '/api/aiyourgym/:pad*', headers: [{ key: 'X-Robots-Tag', value: AYG_NOINDEX }] },
            { source: '/(.*)', has: [AYG_HOST], headers: [{ key: 'X-Robots-Tag', value: AYG_NOINDEX }] },
          ]),
      // Het Fit Factory-domein hoort NOOIT in zoekmachines, los van de site-modus:
      // het is een besloten team-app met gegevens van leads en klanten. Crawlen
      // blijft toegestaan (zie app/robots.ts), zodat Google deze kop ook ziet.
      {
        source: '/(.*)',
        has: [{ type: 'host' as const, value: '(www\\.)?fitfactorypt\\.nl' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet, noimageindex' }],
      },
      // Service worker van de ledenapp (src/components/club/ledenapp-pwa): mag /mijn
      // beheren en wordt bij elk bezoek opnieuw gecontroleerd op een nieuwe versie.
      {
        source: '/club-app/sw.js',
        headers: [
          { key: 'Service-Worker-Allowed', value: '/mijn' },
          { key: 'Cache-Control', value: 'no-cache' },
        ],
      },
      // Het script van de boekingswidget (public/widget/aiyourgym-widget.js): een uur cachen.
      { source: '/widget/aiyourgym-widget.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }] },
      // Cache static assets aggressively — alleen in productie.
      // In dev zijn Turbopack-chunknamen stabiel: immutable caching laat de
      // browser dan voor altijd oude code serveren.
      // Beelden uit public/ kregen max-age=0: de browser vroeg elk beeld bij elk
      // bezoek opnieuw op. Een dag bewaren, daarna op de achtergrond verversen.
      ...(isProd
        ? ['/oefenbeelden/:pad*', '/aiyourgym/avatars/:pad*'].map((source) => ({
            source,
            headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
          }))
        : []),
      ...(isProd ? [{
        source: '/_next/static/(.*)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      }] : []),
    ]
  },
}

export default nextConfig
