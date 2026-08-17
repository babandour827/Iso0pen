import type { ExtractResult, MediaItem, PlatformService } from './types.ts'

const STATUS_URL_RE = /(?:twitter\.com|x\.com)\/[^/]+\/status\/(\d+)/

function extractTweetId(url: string): string | null {
  const match = url.match(STATUS_URL_RE)
  return match ? match[1] : null
}

// Token dérivé de l'ID, exigé par l'endpoint de syndication. Formule publique
// (utilisée notamment par le projet open source react-tweet).
function syndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '')
}

interface Variant {
  content_type: string
  url: string
  bitrate?: number
}

interface MediaDetail {
  type: 'video' | 'animated_gif' | 'photo'
  media_url_https?: string
  video_info?: { variants: Variant[] }
}

function bestVariant(variants: Variant[]): Variant | null {
  const mp4s = variants.filter((v) => v.content_type === 'video/mp4')
  mp4s.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))
  return mp4s[0] ?? null
}

/** Twitter encode la résolution dans le chemin (…/vid/avc1/1280x720/…). */
function resolutionFrom(url: string): string | null {
  const m = url.match(/\/(\d+)x(\d+)\//)
  return m ? `${m[2]}p` : null
}

function toMediaItem(media: MediaDetail, author: string, id: string, index: number): MediaItem | null {
  const suffix = index > 0 ? `-${index + 1}` : ''

  if (media.type === 'photo') {
    if (!media.media_url_https) return null
    return {
      sourceUrl: media.media_url_https,
      filename: `galsen-${author}-${id}${suffix}.jpg`,
      qualityLabel: 'Image',
      thumbnailUrl: media.media_url_https,
      kind: 'image',
    }
  }

  const variant = bestVariant(media.video_info?.variants ?? [])
  if (!variant) return null

  return {
    sourceUrl: variant.url,
    filename: `galsen-${author}-${id}${suffix}.mp4`,
    qualityLabel:
      resolutionFrom(variant.url) ??
      (variant.bitrate ? `${Math.round(variant.bitrate / 1000)} kbps` : 'HD'),
    thumbnailUrl: media.media_url_https,
    kind: media.type === 'animated_gif' ? 'gif' : 'video',
  }
}

export const twitterService: PlatformService = {
  id: 'twitter',
  label: 'X / Twitter',

  matches(url) {
    return STATUS_URL_RE.test(url)
  },

  async extract(url): Promise<ExtractResult> {
    const tweetId = extractTweetId(url)
    if (!tweetId) {
      return { type: 'error', status: 400, message: 'Lien X/Twitter invalide.' }
    }

    const token = syndicationToken(tweetId)
    const apiUrl = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=${token}`

    // L'API de syndication peut rester bloquée : sans timeout, la fonction
    // tourne jusqu'à sa limite d'exécution et l'utilisateur voit un spinner figé.
    const abort = AbortSignal.timeout(10_000)

    let res: Response
    try {
      res = await fetch(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: abort })
    } catch {
      return { type: 'error', status: 504, message: "L'API X n'a pas répondu à temps." }
    }

    if (res.status === 404) {
      return { type: 'error', status: 404, message: 'Post introuvable, supprimé ou compte privé.' }
    }
    if (res.status === 429) {
      return { type: 'error', status: 429, message: 'X limite les requêtes. Réessaie dans une minute.' }
    }
    if (!res.ok) {
      return { type: 'error', status: 502, message: 'X a refusé la requête.' }
    }

    let data: Record<string, unknown>
    try {
      data = await res.json()
    } catch {
      return { type: 'error', status: 502, message: 'Réponse illisible depuis X.' }
    }

    const author =
      (data?.user as { screen_name?: string } | undefined)?.screen_name?.replace(/[^\w]/g, '') ??
      'x'
    const mediaList = (data?.mediaDetails as MediaDetail[] | undefined) ?? []
    const items = mediaList
      .map((m, i) => toMediaItem(m, author, tweetId, i))
      .filter((m): m is MediaItem => m !== null)

    if (items.length === 0) {
      return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur ce post.' }
    }
    if (items.length === 1) {
      return { type: 'single', item: items[0] }
    }
    return { type: 'picker', reason: 'carousel', items }
  },
}
