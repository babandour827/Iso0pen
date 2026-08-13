import type { ExtractResult, MediaItem, PlatformService } from './types.ts'
import { fetchRapidApi, toMediaItem, type ResolvedMedia } from './rapidapi.ts'

const URL_RE = /(?:youtube\.com\/(?:watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)/

export const youtubeService: PlatformService = {
  id: 'youtube',
  label: 'YouTube',
  matches: (url) => URL_RE.test(url),
  extract: (url) => extractYoutube(url),
}

/** Résolution en pixels tirée du libellé ("mp4 (240p)" -> 240). 0 pour
 *  l'audio, qui n'en a pas. */
function resolutionOf(media: ResolvedMedia): number {
  const src = media.quality ?? media.label ?? ''
  const match = src.match(/(\d+)p/)
  return match ? Number(match[1]) : 0
}

function isMp4(media: ResolvedMedia): boolean {
  return (media.extension ?? '').toLowerCase() === 'mp4'
}

async function extractYoutube(url: string): Promise<ExtractResult> {
  const fetched = await fetchRapidApi(url, 'YouTube')
  if (!fetched.ok) return fetched.result
  const data = fetched.data

  const medias = (data.medias ?? []).filter((m): m is ResolvedMedia => !!m.url)
  if (medias.length === 0) {
    return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur cette vidéo.' }
  }

  const videos = medias.filter((m) => m.type === 'video')
  const audios = medias.filter((m) => m.type === 'audio')

  const items: MediaItem[] = []

  if (videos.length > 0) {
    // YouTube expose souvent des pistes vidéo sans son au-delà d'une
    // résolution donnée (le son est alors une piste séparée) : les proposer
    // telles quelles donnerait un fichier muet à l'utilisateur. On ne garde
    // les pistes "muxées" (son intégré, is_audio) que si elles existent ;
    // sinon on retombe sur les autres en avertissant dans le libellé.
    const withAudio = videos.filter((m) => m.is_audio === true)
    const candidates = withAudio.length > 0 ? withAudio : videos
    const silent = withAudio.length === 0

    // Une résolution par palier : la meilleure variante (mp4 préféré à webm
    // pour la compatibilité) plutôt que toutes les quasi-doublons de l'API.
    const byResolution = new Map<number, ResolvedMedia>()
    for (const m of candidates) {
      const resolution = resolutionOf(m)
      const current = byResolution.get(resolution)
      if (!current || (isMp4(m) && !isMp4(current))) byResolution.set(resolution, m)
    }

    const bestVideos = [...byResolution.values()]
      .sort((a, b) => resolutionOf(b) - resolutionOf(a))
      .slice(0, 4)

    items.push(
      ...bestVideos.map((m, i) => {
        const item = toMediaItem(m, url, data.thumbnail, 'youtube', i)
        return silent ? { ...item, qualityLabel: `${item.qualityLabel} (sans son)` } : item
      }),
    )
  }

  if (audios.length > 0) {
    const bestAudio = audios.slice().sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]
    items.push(toMediaItem(bestAudio, url, data.thumbnail, 'youtube', items.length))
  }

  if (items.length === 0) {
    return { type: 'error', status: 404, message: 'Aucun média téléchargeable sur cette vidéo.' }
  }
  if (items.length === 1) {
    return { type: 'single', item: items[0] }
  }
  return { type: 'picker', reason: 'quality', items }
}
