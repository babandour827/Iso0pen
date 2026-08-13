import { useRef, useState } from 'react'
import {
  detectPlatform,
  extractVideo,
  PLATFORMS,
  type ExtractOutcome,
  type MediaItem,
  type Platform,
} from './lib/extract'

type Status = 'idle' | 'loading' | 'error' | 'done'

function App() {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState<ExtractOutcome | null>(null)
  const [platform, setPlatform] = useState<Platform>('unknown')
  const abortRef = useRef<AbortController | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    // Une soumission en cours est annulée : sinon deux réponses peuvent
    // arriver dans le désordre et la plus ancienne écraser la plus récente.
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const p = detectPlatform(url)
    setPlatform(p)
    setError('')
    setOutcome(null)

    if (p === 'unknown') {
      setStatus('error')
      setError('Lien non reconnu. Colle un lien de post X, TikTok, Facebook, Instagram ou Snapchat.')
      return
    }

    const info = PLATFORMS.find((pl) => pl.id === p)
    if (info?.status === 'bientôt') {
      setStatus('error')
      setError(`${info.label} arrive bientôt — pas encore disponible.`)
      return
    }

    setStatus('loading')
    try {
      const result = await extractVideo(url, controller.signal)
      setOutcome(result)
      setStatus('done')
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Erreur inconnue.')
    }
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center px-4 py-10 sm:py-16">
      <BackgroundIcons />

      <header className="w-full max-w-xl flex items-center justify-between mb-10 sm:mb-14">
        <span className="gradient-text font-extrabold text-2xl tracking-tight">Iso0pen</span>
        <span className="text-[11px] font-medium text-text-soft bg-surface-2 border border-border rounded-full px-3 py-1">
          Downloader
        </span>
      </header>

      <main className="w-full max-w-xl">
        <h1 className="text-3xl sm:text-4xl font-bold leading-tight mb-3 text-text tracking-tight">
          Colle le lien.
          <br />
          <span className="gradient-text">Récupère</span> la vidéo.
        </h1>
        <p className="text-text-soft text-sm mb-6">
          Aucune pub. Aucun compte. Aucun tracker. Le fichier, point.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-soft pointer-events-none">
              <PasteIcon />
            </span>
            <label htmlFor="url" className="sr-only">
              Lien du post à télécharger
            </label>
            <input
              id="url"
              name="url"
              type="url"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://x.com/utilisateur/status/…"
              className="glow-ring w-full bg-surface border border-border rounded-2xl pl-11 pr-4 py-3.5 text-base sm:text-sm text-text placeholder:text-text-soft outline-none transition-shadow"
            />
          </div>
          <button
            type="submit"
            disabled={status === 'loading' || url.trim() === ''}
            className="inline-flex items-center justify-center gap-2 gradient-bg text-white font-semibold text-sm px-6 py-3.5 rounded-2xl shadow-lg shadow-pink-500/25 hover:brightness-110 active:brightness-95 transition disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {status === 'loading' ? <Spinner /> : <BoltIcon />}
            {status === 'loading' ? 'Extraction…' : 'Extraire'}
          </button>
        </form>

        <ul className="flex flex-wrap gap-2 mt-5 list-none p-0">
          {PLATFORMS.map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-2 bg-surface border border-border rounded-2xl pl-3 pr-3.5 py-2"
            >
              <PlatformIcon id={p.id} />
              <span className="text-xs font-medium text-text">{p.label}</span>
              <span className="flex items-center gap-1.5 ml-1 pl-2.5 border-l border-border">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    p.status === 'actif' ? 'bg-success glow-dot' : 'bg-text-soft/40'
                  }`}
                />
                <span
                  className={`text-[10px] uppercase font-medium ${
                    p.status === 'actif' ? 'text-success' : 'text-text-soft'
                  }`}
                >
                  {p.status}
                </span>
              </span>
            </li>
          ))}
        </ul>

        {/* aria-live : sinon un lecteur d'écran n'annonce ni l'erreur ni le résultat. */}
        <div aria-live="polite" aria-atomic="true">
          {status === 'error' && (
            <div className="animate-in mt-6 flex items-start gap-3 bg-rose-500/10 border border-rose-500/25 rounded-2xl px-4 py-3">
              <ErrorIcon />
              <p className="text-sm text-text">{error}</p>
            </div>
          )}

          {status === 'done' && outcome?.type === 'single' && (
            <ResultCard platform={platform} item={outcome.item} />
          )}

          {status === 'done' && outcome?.type === 'picker' && outcome.reason === 'quality' && (
            <QualityPicker items={outcome.items} />
          )}

          {status === 'done' && outcome?.type === 'picker' && outcome.reason === 'carousel' && (
            <CarouselPicker items={outcome.items} />
          )}
        </div>
      </main>

      <footer className="mt-auto pt-16 text-center">
        <p className="text-[11px] text-text-soft">Iso0pen — outils sans compromis.</p>
      </footer>
    </div>
  )
}

function ResultCard({ platform, item }: { platform: Platform; item: MediaItem }) {
  const label = PLATFORMS.find((p) => p.id === platform)?.label

  return (
    <div className="animate-in mt-8 bg-surface border border-border rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      {item.thumbnailUrl && (
        <img
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          className="w-full max-h-64 object-cover bg-surface-2"
        />
      )}
      <div className="px-5 py-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[11px] font-medium text-text-soft">{label}</span>
          <span className="text-[11px] font-semibold uppercase gradient-text bg-surface-2 border border-border rounded-full px-2.5 py-1">
            {item.qualityLabel}
          </span>
        </div>
        <p className="font-mono text-xs text-text-soft break-all mb-4">{item.filename}</p>

        <a
          href={item.downloadUrl}
          download={item.filename}
          className="flex items-center justify-center gap-2 gradient-bg text-white font-semibold text-sm px-6 py-3 rounded-2xl shadow-lg shadow-pink-500/25 hover:brightness-110 active:brightness-95 transition"
        >
          <DownloadIcon />
          Télécharger
        </a>

        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4">
          <TrustBadge label="Sans pub" />
          <TrustBadge label="Sans tracker" />
          <TrustBadge label="Sans compte" />
        </div>
        <p className="mt-3 text-[11px] text-text-soft">Le lien expire dans 30 minutes.</p>
      </div>
    </div>
  )
}

function QualityPicker({ items }: { items: MediaItem[] }) {
  const thumbnail = items.find((i) => i.thumbnailUrl)?.thumbnailUrl

  return (
    <div className="animate-in mt-8 bg-surface border border-border rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      {thumbnail && (
        <img src={thumbnail} alt="" loading="lazy" className="w-full max-h-64 object-cover bg-surface-2" />
      )}
      <div className="px-5 py-5">
        <p className="text-xs text-text-soft mb-4">Choisis la qualité</p>
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <a
              key={item.downloadUrl}
              href={item.downloadUrl}
              download={item.filename}
              className="flex items-center justify-between gap-3 border border-border rounded-2xl px-4 py-3 hover:border-pink-500/40 hover:bg-accent-soft transition"
            >
              <span className="text-sm font-medium uppercase text-text">{item.qualityLabel}</span>
              <DownloadIcon />
            </a>
          ))}
        </div>
        <p className="mt-4 text-[11px] text-text-soft">Le lien expire dans 30 minutes.</p>
      </div>
    </div>
  )
}

function CarouselPicker({ items }: { items: MediaItem[] }) {
  return (
    <div className="animate-in mt-8 bg-surface border border-border rounded-2xl px-5 py-5 shadow-xl shadow-black/20">
      <p className="text-xs text-text-soft mb-4">{items.length} médias trouvés — choisis</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {items.map((item, i) => (
          <a
            key={item.downloadUrl}
            href={item.downloadUrl}
            download={item.filename}
            className="group block border border-border rounded-xl overflow-hidden hover:border-pink-500/40 hover:shadow-md transition"
          >
            {item.thumbnailUrl ? (
              <img src={item.thumbnailUrl} alt="" loading="lazy" className="w-full aspect-square object-cover" />
            ) : (
              <div className="w-full aspect-square bg-surface-2" />
            )}
            <span className="block text-center text-[10px] uppercase font-medium text-text-soft py-1.5 group-hover:text-pink-400 transition-colors">
              {item.kind} {i + 1}
            </span>
          </a>
        ))}
      </div>
    </div>
  )
}

function TrustBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-text-soft">
      <CheckIcon />
      {label}
    </span>
  )
}

const BACKGROUND_ICONS: {
  id: Platform
  style: React.CSSProperties
  size: number
  tint: 'purple' | 'pink'
  float: 'float-a' | 'float-b' | 'float-c' | 'float-d'
}[] = [
  { id: 'twitter', style: { top: '6%', left: '4%' }, size: 130, tint: 'purple', float: 'float-a' },
  { id: 'instagram', style: { top: '4%', right: '6%' }, size: 160, tint: 'pink', float: 'float-b' },
  { id: 'tiktok', style: { top: '48%', left: '2%' }, size: 190, tint: 'pink', float: 'float-c' },
  { id: 'snapchat', style: { top: '55%', right: '4%' }, size: 150, tint: 'purple', float: 'float-d' },
  { id: 'facebook', style: { bottom: '6%', left: '10%' }, size: 120, tint: 'purple', float: 'float-b' },
  { id: 'tiktok', style: { bottom: '4%', right: '12%' }, size: 110, tint: 'pink', float: 'float-a' },
]

/** Icônes de plateformes géantes, floutées et animées en arrière-plan —
 *  purement décoratif, masqué aux lecteurs d'écran. */
function BackgroundIcons() {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {BACKGROUND_ICONS.map((icon, i) => (
        <div
          key={i}
          className={`absolute blur-[1px] ${icon.float}`}
          style={icon.style}
        >
          <PlatformIcon
            id={icon.id}
            size={icon.size}
            className={icon.tint === 'purple' ? 'text-purple opacity-[0.08]' : 'text-pink opacity-[0.08]'}
          />
        </div>
      ))}
    </div>
  )
}

function PlatformIcon({ id, size = 14, className = 'text-text-soft shrink-0' }: { id: Platform; size?: number; className?: string }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', className }
  switch (id) {
    case 'twitter':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M4 4l16 16M20 4L4 20" />
        </svg>
      )
    case 'tiktok':
      return (
        <svg {...common} fill="currentColor" aria-hidden="true">
          <path d="M14 3c.4 2 2 3.6 4 4v3c-1.5 0-2.9-.5-4-1.3V14a5 5 0 1 1-5-5c.3 0 .7 0 1 .1v3.1a2 2 0 1 0 1.4 1.9V3z" />
        </svg>
      )
    case 'facebook':
      return (
        <svg {...common} fill="currentColor" aria-hidden="true">
          <path d="M13.5 21v-7.5H16l.5-3H13.5V8.5c0-.9.3-1.5 1.6-1.5H16.5V4.3C16.1 4.2 15 4 13.8 4c-2.6 0-4.3 1.6-4.3 4.4V10.5H7v3h2.5V21h4z" />
        </svg>
      )
    case 'instagram':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="5" />
          <circle cx="12" cy="12" r="3.5" />
          <circle cx="16.2" cy="7.8" r="1" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'snapchat':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4c-3 0-5 2.3-5 5.2 0 1-.1 1.7-.5 2.3-.4.6-1 .9-1.7 1.1-.3.1-.5.4-.4.7.2.6 1 1 1.8 1.2-.1.3-.2.6 0 .9.3.4 1 .5 1.6.5.1.5.3 1.3 1.4 1.3.7 0 1.2-.3 1.8-.3.6 0 1 .5 3 .5s2.4-.5 3-.5c.6 0 1.1.3 1.8.3 1.1 0 1.3-.8 1.4-1.3.6 0 1.3-.1 1.6-.5.2-.3.1-.6 0-.9.8-.2 1.6-.6 1.8-1.2.1-.3-.1-.6-.4-.7-.7-.2-1.3-.5-1.7-1.1-.4-.6-.5-1.3-.5-2.3C17 6.3 15 4 12 4z" />
        </svg>
      )
    default:
      return null
  }
}

function PasteIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="7" y="4" width="10" height="4" rx="1" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-3" />
    </svg>
  )
}

function BoltIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13 2 3 14h6l-1 8 11-14h-6l1-6Z" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg className="animate-spin size-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg className="size-3.5 text-success" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  )
}

function ErrorIcon() {
  return (
    <svg className="size-4 text-rose-400 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" d="M12 8v5M12 16h.01" />
    </svg>
  )
}

export default App
