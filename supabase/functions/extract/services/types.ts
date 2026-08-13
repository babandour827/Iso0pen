// Interface commune à tous les services d'extraction (un fichier par plateforme).
// Inspirée du découpage "un module par service" utilisé par des projets open
// source comme cobalt (imputnet/cobalt) — réimplémentée indépendamment ici,
// sans reprendre leur code (cobalt est sous licence AGPL-3.0, incompatible
// avec un produit fermé).

export interface MediaItem {
  /** URL brute sur le CDN de la plateforme. Jamais renvoyée telle quelle au
   *  client : index.ts la remplace par une URL de tunnel signée. */
  sourceUrl: string
  /** Nom de fichier lisible proposé à l'utilisateur. */
  filename: string
  qualityLabel: string
  thumbnailUrl?: string
  kind: 'video' | 'image' | 'gif' | 'audio'
}

export type ExtractResult =
  | { type: 'single'; item: MediaItem }
  // Choix à proposer plutôt que de forcer un item : soit un post à plusieurs
  // médias distincts (carrousel Instagram, tweet à plusieurs photos…), soit
  // plusieurs qualités de la même vidéo (hd/sd/avec-sans filigrane…).
  | { type: 'picker'; reason: 'carousel' | 'quality'; items: MediaItem[] }
  | { type: 'error'; status: number; message: string }

export interface PlatformService {
  id: string
  label: string
  /** Teste si l'URL appartient à ce service. */
  matches(url: string): boolean
  /** Effectue l'extraction. Ne doit jamais throw — retourner { type: 'error' }. */
  extract(url: string): Promise<ExtractResult>
}
