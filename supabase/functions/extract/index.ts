import type { MediaItem, PlatformService } from './services/types.ts'
import { twitterService } from './services/twitter.ts'
import { tiktokService } from './services/tiktok.ts'
import { facebookService } from './services/facebook.ts'
import { instagramService } from './services/instagram.ts'
import { snapchatService } from './services/snapchat.ts'
import { youtubeService } from './services/youtube.ts'
import { sign } from '../_shared/signing.ts'
import { rateLimit } from '../_shared/rate-limit.ts'

// Registre des services : ajouter une plateforme = ajouter une ligne ici,
// une fois son fichier services/<nom>.ts écrit sur le modèle de twitter.ts.
const SERVICES: PlatformService[] = [
  twitterService,
  tiktokService,
  facebookService,
  instagramService,
  snapchatService,
  youtubeService,
]

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** Ce que le client reçoit : jamais l'URL CDN brute, seulement le lien tunnel. */
interface PublicItem {
  downloadUrl: string
  filename: string
  qualityLabel: string
  thumbnailUrl?: string
  kind: string
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return json({ error: 'Méthode non autorisée.' }, 405)
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'inconnu'
  if (!rateLimit(ip)) {
    return json({ error: 'Trop de requêtes. Patiente une minute.' }, 429)
  }

  let url: unknown
  try {
    ;({ url } = await req.json())
  } catch {
    return json({ error: 'Corps de requête invalide.' }, 400)
  }

  // Borner la taille : sans ça, un client peut envoyer une chaîne de plusieurs
  // Mo et faire tourner les regex dessus.
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048) {
    return json({ error: 'Lien manquant ou trop long.' }, 400)
  }

  const service = SERVICES.find((s) => s.matches(url))
  if (!service) {
    return json({ error: 'Plateforme non reconnue ou pas encore supportée.' }, 400)
  }

  const result = await service.extract(url)
  if (result.type === 'error') {
    return json({ error: result.message }, result.status)
  }

  const tunnelBase = new URL(req.url).origin + '/functions/v1/tunnel'
  const items = result.type === 'single' ? [result.item] : result.items
  const publicItems = await Promise.all(items.map((i) => toPublic(i, tunnelBase)))

  if (publicItems.some((i) => i === null)) {
    return json({ error: 'Service mal configuré (TUNNEL_SECRET manquant).' }, 500)
  }

  return result.type === 'single'
    ? json({ type: 'single', item: publicItems[0] })
    : json({ type: 'picker', reason: result.reason, items: publicItems })
})

async function toPublic(item: MediaItem, tunnelBase: string): Promise<PublicItem | null> {
  const token = await sign(item.sourceUrl, item.filename)
  if (!token) return null
  return {
    downloadUrl: `${tunnelBase}?t=${encodeURIComponent(token)}`,
    filename: item.filename,
    qualityLabel: item.qualityLabel,
    thumbnailUrl: item.thumbnailUrl,
    kind: item.kind,
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}
