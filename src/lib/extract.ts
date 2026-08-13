export type Platform = 'twitter' | 'tiktok' | 'facebook' | 'instagram' | 'snapchat' | 'youtube' | 'unknown'

export interface PlatformInfo {
  id: Platform
  label: string
  status: 'actif' | 'bientôt'
}

export const PLATFORMS: PlatformInfo[] = [
  { id: 'twitter', label: 'X / Twitter', status: 'actif' },
  { id: 'tiktok', label: 'TikTok', status: 'actif' },
  { id: 'facebook', label: 'Facebook', status: 'actif' },
  { id: 'instagram', label: 'Instagram', status: 'actif' },
  { id: 'snapchat', label: 'Snapchat', status: 'actif' },
  { id: 'youtube', label: 'YouTube', status: 'bientôt' },
]

export function detectPlatform(url: string): Platform {
  const u = url.trim().toLowerCase()
  if (!u) return 'unknown'
  if (/(twitter\.com|x\.com)\/.+\/status\/\d+/.test(u)) return 'twitter'
  if (/tiktok\.com/.test(u)) return 'tiktok'
  if (/facebook\.com|fb\.watch/.test(u)) return 'facebook'
  if (/instagram\.com/.test(u)) return 'instagram'
  if (/snapchat\.com/.test(u)) return 'snapchat'
  if (/(youtube\.com\/(watch\?.*v=|shorts\/|embed\/)|youtu\.be\/)/.test(u)) return 'youtube'
  return 'unknown'
}

export interface MediaItem {
  /** URL de tunnel signée — force le téléchargement et expire au bout de 30 min. */
  downloadUrl: string
  filename: string
  qualityLabel: string
  thumbnailUrl?: string
  kind: 'video' | 'image' | 'gif' | 'audio'
}

// Un seul média -> 'single'. Choix à faire -> 'picker', avec la raison :
// 'carousel' (médias distincts, ex. plusieurs photos) ou 'quality' (même
// vidéo, plusieurs qualités) — le front les présente différemment.
export type ExtractOutcome =
  | { type: 'single'; item: MediaItem }
  | { type: 'picker'; reason: 'carousel' | 'quality'; items: MediaItem[] }

// VITE_EXTRACT_FN_URL=https://<projet>.supabase.co/functions/v1/extract
const FN_URL = import.meta.env.VITE_EXTRACT_FN_URL as string | undefined

export async function extractVideo(url: string, signal?: AbortSignal): Promise<ExtractOutcome> {
  if (!FN_URL) {
    throw new Error("VITE_EXTRACT_FN_URL n'est pas configurée (voir README).")
  }

  let res: Response
  try {
    res = await fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new Error('Connexion impossible. Vérifie ton réseau.')
  }

  // Une erreur serveur peut renvoyer du HTML plutôt que du JSON : sans ce
  // garde-fou, l'utilisateur voit un message de parsing incompréhensible.
  let data: { error?: string } & Partial<ExtractOutcome>
  try {
    data = await res.json()
  } catch {
    throw new Error(`Réponse inattendue du serveur (${res.status}).`)
  }

  if (!res.ok) {
    throw new Error(data?.error ?? `Échec de l'extraction (${res.status}).`)
  }

  return data as ExtractOutcome
}
