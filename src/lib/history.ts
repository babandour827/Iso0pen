import type { Platform } from './extract'

export interface HistoryEntry {
  url: string
  platform: Platform
  filename: string
  qualityLabel: string
  thumbnailUrl?: string
  timestamp: number
}

// Stocké côté navigateur uniquement (localStorage) : aucun octet côté
// serveur/base de données. Purement un confort, jamais critique.
const KEY = 'galsen_history'
const MAX_ENTRIES = 20

export function getHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : []
  } catch {
    return []
  }
}

export function addHistoryEntry(entry: HistoryEntry): HistoryEntry[] {
  try {
    const next = [entry, ...getHistory()].slice(0, MAX_ENTRIES)
    localStorage.setItem(KEY, JSON.stringify(next))
    return next
  } catch {
    // localStorage indisponible (navigation privée, quota plein…) : on
    // ignore silencieusement, l'historique n'est qu'un confort.
    return getHistory()
  }
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // idem
  }
}

export function relativeTime(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60_000)
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  return `il y a ${Math.floor(hours / 24)} j`
}
