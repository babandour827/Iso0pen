import type { ExtractResult, MediaItem } from './types.ts'

// Connecteur générique pour TikTok / Facebook / Instagram. Contrairement à
// twitter.ts qui interroge directement le CDN de la plateforme, ces trois-là
// exposent des URLs de média non documentées et changeantes par shard :
// passer par un agrégateur tiers évite de réimplémenter un scraper par
// plateforme. Endpoint repéré dans le projet open source BlackHole++
// (itx-jd/Black-Hole-Extractor) — code non repris, seule l'existence et la
// forme de l'API sont réutilisées ici. Nécessite un abonnement RapidAPI
// gratuit à "Social Download All In One" (voir README).
const API_URL = 'https://social-download-all-in-one.p.rapidapi.com/v1/social/autolink'
const API_HOST = 'social-download-all-in-one.p.rapidapi.com'

interface RapidMedia {
  url?: string
  extension?: string
  quality?: string
  type?: string
}

interface RapidResponse {
  medias?: RapidMedia[]
  title?: string
  thumbnail?: string
}

type ResolvedMedia = RapidMedia & { url: string }

/** Dernier segment du chemin, pour un nom de fichier lisible sans dépendre d'un id fourni par l'API. */
function slugFromUrl(url: string): string {
  const path = url.replace(/^https?:\/\//, '').replace(/[?#].*$/, '')
  const seg = path.split('/').filter(Boolean).pop() ?? 'video'
  return seg.replace(/[^\w-]/g, '').slice(0, 24) || 'video'
}

const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg']

/** L'API renvoie parfois une piste audio extraite à côté des variantes vidéo :
 *  l'app ne sait pas proposer un item "audio" (MediaItem.kind s'arrête à
 *  video/image/gif), donc on l'écarte plutôt que de fausser le picker. */
function isAudio(media: RapidMedia): boolean {
  if (media.type === 'audio') return true
  const ext = media.extension?.replace(/^\./, '').toLowerCase()
  return !!ext && AUDIO_EXTENSIONS.includes(ext)
}

function extensionOf(media: RapidMedia): string {
  const raw = media.extension?.replace(/^\./, '').toLowerCase()
  if (raw) return raw
  return media.type === 'image' ? 'jpg' : 'mp4'
}

function kindOf(ext: string): 'video' | 'image' | 'gif' {
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image'
  if (ext === 'gif') return 'gif'
  return 'video'
}

/** Favorise les rendus sans filigrane et en HD. Vérifié empiriquement : pour
 *  une vidéo TikTok, "medias" contient plusieurs variantes du même clip
 *  (hd_no_watermark / no_watermark / watermark), pas des contenus distincts —
 *  on en choisit une plutôt que de les proposer toutes au choix. */
function qualityScore(quality: string | undefined): number {
  const q = (quality ?? '').toLowerCase()
  let score = 0
  if (q.includes('no_watermark') || q.includes('nowatermark')) score += 5
  else if (q.includes('watermark')) score -= 10
  if (q.includes('hd')) score += 2
  return score
}

function toMediaItem(
  media: ResolvedMedia,
  postUrl: string,
  thumbnail: string | undefined,
  platformId: string,
  index: number,
): MediaItem {
  const suffix = index > 0 ? `-${index + 1}` : ''
  const ext = extensionOf(media)
  const kind = kindOf(ext)
  return {
    sourceUrl: media.url,
    filename: `iso0pen-${platformId}-${slugFromUrl(postUrl)}${suffix}.${ext}`,
    qualityLabel: media.quality?.replace(/_/g, ' ') ?? (kind === 'image' ? 'Image' : 'HD'),
    thumbnailUrl: thumbnail,
    kind,
  }
}

export async function extractViaRapidApi(
  url: string,
  platformId: string,
  label: string,
): Promise<ExtractResult> {
  const apiKey = Deno.env.get('RAPIDAPI_KEY')
  if (!apiKey) {
    return { type: 'error', status: 500, message: `${label} : RAPIDAPI_KEY non configurée côté serveur.` }
  }

  // Sans timeout, une API tierce lente fait tourner la fonction jusqu'à sa
  // limite d'exécution et l'utilisateur voit un spinner figé (cf. twitter.ts).
  const abort = AbortSignal.timeout(15_000)

  let res: Response
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-rapidapi-key': apiKey,
        'x-rapidapi-host': API_HOST,
      },
      body: JSON.stringify({ url }),
      signal: abort,
    })
  } catch {
    return { type: 'error', status: 504, message: `${label} n'a pas répondu à temps.` }
  }

  if (res.status === 429) {
    return { type: 'error', status: 429, message: 'Quota API atteint. Réessaie plus tard.' }
  }
  if (!res.ok) {
    return { type: 'error', status: 502, message: `${label} a refusé la requête.` }
  }

  let data: RapidResponse
  try {
    data = await res.json()
  } catch {
    return { type: 'error', status: 502, message: 'Réponse illisible depuis le service d’extraction.' }
  }

  const medias = (data.medias ?? []).filter(
    (m): m is ResolvedMedia => !!m.url && !isAudio(m),
  )
  if (medias.length === 0) {
    return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur ce post.' }
  }

  const images = medias.filter((m) => kindOf(extensionOf(m)) === 'image')
  const videos = medias
    .filter((m) => kindOf(extensionOf(m)) !== 'image')
    .sort((a, b) => qualityScore(b.quality) - qualityScore(a.quality))

  if (videos.length > 0) {
    // Une vidéo n'a qu'un seul contenu, mais l'API en expose plusieurs
    // qualités (hd_no_watermark / no_watermark / watermark…) : on les
    // propose toutes plutôt que d'en imposer une, dédupliquées par libellé.
    const seen = new Set<string>()
    const items = videos
      .filter((m) => {
        const key = m.quality ?? m.url
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((m, i) => toMediaItem(m, url, data.thumbnail, platformId, i))

    if (items.length === 1) {
      return { type: 'single', item: items[0] }
    }
    return { type: 'picker', reason: 'quality', items }
  }

  // Carrousel de photos : chaque entrée est un contenu distinct, on les
  // garde toutes. (videos.length === 0 ici implique images nonvide, puisque
  // medias ne contient que des images/vidéos et n'est pas vide.)
  const items = images.map((m, i) => toMediaItem(m, url, data.thumbnail, platformId, i))
  if (items.length === 1) {
    return { type: 'single', item: items[0] }
  }
  return { type: 'picker', reason: 'carousel', items }
}
