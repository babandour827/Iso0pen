import { verify } from '../_shared/signing.ts'

// Deuxième barrière, en plus de la signature : même une URL signée ne peut
// pointer que vers un CDN connu. Limite les dégâts si le secret fuite.
// TikTok/Meta répartissent leurs médias sur des sous-domaines de shard qui
// changent (scontent-xxx.cdninstagram.com, video-xxx.fbcdn.net…) : on
// autorise le domaine racine plutôt qu'une liste de sous-domaines exacts,
// qui deviendrait obsolète à la moindre bascule d'infra.
const ALLOWED_HOST_SUFFIXES = [
  'twimg.com',
  'cdninstagram.com',
  'fbcdn.net',
  'fbsbx.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokv.com',
  'tiktokv.eu',
  'ibyteimg.com',
  'muscdn.com',
  'sc-cdn.net',
  'googlevideo.com',
]

function isAllowedHost(hostname: string): boolean {
  return ALLOWED_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
  )
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, range',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  const token = new URL(req.url).searchParams.get('t')
  if (!token) {
    return new Response('Lien manquant.', { status: 400, headers: CORS_HEADERS })
  }

  const payload = await verify(token)
  if (!payload) {
    return new Response('Lien invalide ou expiré.', { status: 403, headers: CORS_HEADERS })
  }

  let target: URL
  try {
    target = new URL(payload.url)
  } catch {
    return new Response('Cible invalide.', { status: 400, headers: CORS_HEADERS })
  }

  if (target.protocol !== 'https:' || !isAllowedHost(target.hostname)) {
    return new Response('Cible non autorisée.', { status: 403, headers: CORS_HEADERS })
  }

  // On répercute le Range du client pour permettre la reprise de
  // téléchargement et le seek, au lieu de forcer un transfert complet.
  const forwardHeaders: HeadersInit = { 'User-Agent': 'Mozilla/5.0' }
  const range = req.headers.get('range')
  if (range) forwardHeaders['Range'] = range

  let upstream: Response
  try {
    upstream = await fetch(target.toString(), { headers: forwardHeaders })
  } catch {
    return new Response('Source injoignable.', { status: 502, headers: CORS_HEADERS })
  }

  if (!upstream.ok && upstream.status !== 206) {
    return new Response('La source a refusé la requête.', {
      status: upstream.status,
      headers: CORS_HEADERS,
    })
  }

  const headers = new Headers(CORS_HEADERS)
  headers.set('Content-Type', upstream.headers.get('content-type') ?? 'application/octet-stream')
  // Le point de tout l'exercice : sans ce header, le navigateur ouvre la
  // vidéo au lieu de l'enregistrer (l'attribut download HTML est ignoré
  // en cross-origin).
  headers.set('Content-Disposition', `attachment; filename="${sanitize(payload.filename)}"`)
  headers.set('Accept-Ranges', 'bytes')
  for (const h of ['content-length', 'content-range']) {
    const v = upstream.headers.get(h)
    if (v) headers.set(h, v)
  }

  // upstream.body est un ReadableStream : on le relaie tel quel, sans le
  // charger en mémoire (une vidéo peut peser plusieurs centaines de Mo).
  return new Response(upstream.body, { status: upstream.status, headers })
})

function sanitize(name: string): string {
  return name.replace(/[^\w.\-]/g, '_').slice(0, 100) || 'video.mp4'
}
