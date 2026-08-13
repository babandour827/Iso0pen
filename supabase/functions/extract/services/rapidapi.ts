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

export interface RapidMedia {
  url?: string
  extension?: string
  quality?: string
  type?: string
  /** Présents sur les réponses YouTube uniquement. */
  label?: string
  is_audio?: boolean
  bitrate?: number
}

export interface RapidResponse {
  medias?: RapidMedia[]
  title?: string
  thumbnail?: string
}

export type ResolvedMedia = RapidMedia & { url: string }

/** Dernier segment du chemin, pour un nom de fichier lisible sans dépendre d'un id fourni par l'API. */
export function slugFromUrl(url: string): string {
  const path = url.replace(/^https?:\/\//, '').replace(/[?#].*$/, '')
  const seg = path.split('/').filter(Boolean).pop() ?? 'video'
  return seg.replace(/[^\w-]/g, '').slice(0, 24) || 'video'
}

const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg']

export function extensionOf(media: RapidMedia): string {
  const raw = media.extension?.replace(/^\./, '').toLowerCase()
  if (raw) return raw
  return media.type === 'image' ? 'jpg' : 'mp4'
}

export function kindOf(media: RapidMedia): MediaItem['kind'] {
  const ext = extensionOf(media)
  if (media.type === 'audio' || AUDIO_EXTENSIONS.includes(ext)) return 'audio'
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

export function toMediaItem(
  media: ResolvedMedia,
  postUrl: string,
  thumbnail: string | undefined,
  platformId: string,
  index: number,
): MediaItem {
  const suffix = index > 0 ? `-${index + 1}` : ''
  const ext = extensionOf(media)
  const kind = kindOf(media)
  // "MP3" seulement si le fichier en est vraiment un — sinon (m4a, opus…)
  // afficher le format réel plutôt que d'induire en erreur sur l'extension.
  const qualityLabel =
    kind === 'audio'
      ? ext === 'mp3'
        ? 'MP3'
        : `Audio (${ext.toUpperCase()})`
      : (media.quality?.replace(/_/g, ' ') ?? (kind === 'image' ? 'Image' : 'HD'))
  return {
    sourceUrl: media.url,
    filename: `galsen-${platformId}-${slugFromUrl(postUrl)}${suffix}.${ext}`,
    qualityLabel,
    thumbnailUrl: thumbnail,
    kind,
  }
}

/** Résultat de l'appel HTTP brut, sans sélection de médias : partagé entre
 *  extractViaRapidApi (TikTok/Facebook/Instagram/Snapchat) et youtube.ts, qui
 *  ont chacun leur propre logique de classement des qualités. */
export type RapidFetchResult = { ok: true; data: RapidResponse } | { ok: false; result: ExtractResult }

export async function fetchRapidApi(url: string, label: string): Promise<RapidFetchResult> {
  const apiKey = Deno.env.get('RAPIDAPI_KEY')
  if (!apiKey) {
    return { ok: false, result: { type: 'error', status: 500, message: `${label} : RAPIDAPI_KEY non configurée côté serveur.` } }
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
    return { ok: false, result: { type: 'error', status: 504, message: `${label} n'a pas répondu à temps.` } }
  }

  if (res.status === 429) {
    return { ok: false, result: { type: 'error', status: 429, message: 'Quota API atteint. Réessaie plus tard.' } }
  }
  if (!res.ok) {
    return { ok: false, result: { type: 'error', status: 502, message: `${label} a refusé la requête.` } }
  }

  let data: RapidResponse
  try {
    data = await res.json()
  } catch {
    return { ok: false, result: { type: 'error', status: 502, message: 'Réponse illisible depuis le service d’extraction.' } }
  }

  return { ok: true, data }
}

export async function extractViaRapidApi(
  url: string,
  platformId: string,
  label: string,
): Promise<ExtractResult> {
  const fetched = await fetchRapidApi(url, label)
  if (!fetched.ok) return fetched.result
  const data = fetched.data

  const medias = (data.medias ?? []).filter((m): m is ResolvedMedia => !!m.url)
  if (medias.length === 0) {
    return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur ce post.' }
  }

  const images = medias.filter((m) => kindOf(m) === 'image')
  const audios = medias.filter((m) => kindOf(m) === 'audio')
  const videos = medias
    .filter((m) => kindOf(m) === 'video' || kindOf(m) === 'gif')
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

    // La meilleure piste audio (souvent extraite par l'API à côté de la
    // vidéo) devient une option de plus dans le même choix, pas un item à part.
    if (audios.length > 0) {
      items.push(toMediaItem(audios[0], url, data.thumbnail, platformId, items.length))
    }

    if (items.length === 1) {
      return { type: 'single', item: items[0] }
    }
    return { type: 'picker', reason: 'quality', items }
  }

  // Carrousel de photos : chaque entrée est un contenu distinct, on les
  // garde toutes. (videos.length === 0 ici implique images nonvide, puisque
  // medias ne contient que des images/vidéos/audio et n'est pas vide — sauf
  // si le post n'a qu'une piste audio sans image, cas géré par le fallback.)
  if (images.length > 0) {
    const items = images.map((m, i) => toMediaItem(m, url, data.thumbnail, platformId, i))
    if (items.length === 1) {
      return { type: 'single', item: items[0] }
    }
    return { type: 'picker', reason: 'carousel', items }
  }

  if (audios.length > 0) {
    return { type: 'single', item: toMediaItem(audios[0], url, data.thumbnail, platformId, 0) }
  }

  return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur ce post.' }
}
