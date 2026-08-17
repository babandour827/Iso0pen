import { useEffect, useRef, useState } from 'react'
import {
  detectPlatform,
  extractVideo,
  PLATFORMS,
  type ExtractOutcome,
  type MediaItem,
  type Platform,
} from './lib/extract'
import { addHistoryEntry, clearHistory, getHistory, relativeTime, type HistoryEntry } from './lib/history'
import { getReduceMotion, setReduceMotion as persistReduceMotion } from './lib/settings'
import { applyTheme, getTheme, setTheme as persistTheme, type Theme } from './lib/theme'
import { getDict, getLang, setLang as persistLang, type Dict, type Lang } from './lib/i18n'

type Status = 'idle' | 'loading' | 'error' | 'done'
type Tab = 'home' | 'downloads' | 'settings'

function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState<ExtractOutcome | null>(null)
  const [platform, setPlatform] = useState<Platform>('unknown')
  const [history, setHistory] = useState<HistoryEntry[]>(() => getHistory())
  const [reduceMotion, setReduceMotion] = useState(() => getReduceMotion())
  const [theme, setThemeState] = useState<Theme>(() => getTheme())
  const [lang, setLangState] = useState<Lang>(() => getLang())
  const abortRef = useRef<AbortController | null>(null)
  const t = getDict(lang)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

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
      setError(t.errorUnknownPlatform)
      return
    }

    const info = PLATFORMS.find((pl) => pl.id === p)
    if (info?.status === 'bientôt') {
      setStatus('error')
      setError(t.errorComingSoon(info.label))
      return
    }

    setStatus('loading')
    try {
      const result = await extractVideo(url, controller.signal)
      setOutcome(result)
      setStatus('done')

      const first = result.type === 'single' ? result.item : result.items[0]
      setHistory(
        addHistoryEntry({
          url,
          platform: p,
          filename: first.filename,
          qualityLabel: result.type === 'picker' ? t.choicesCount(result.items.length) : first.qualityLabel,
          thumbnailUrl: first.thumbnailUrl,
          timestamp: Date.now(),
        }),
      )
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Erreur inconnue.')
    }
  }

  function handleToggleReduceMotion() {
    const next = !reduceMotion
    setReduceMotion(next)
    persistReduceMotion(next)
  }

  function handleThemeChange(next: Theme) {
    setThemeState(next)
    persistTheme(next)
  }

  function handleLangChange(next: Lang) {
    setLangState(next)
    persistLang(next)
  }

  function handleClearHistory() {
    clearHistory()
    setHistory([])
  }

  function handleSelectHistoryEntry(entry: HistoryEntry) {
    setUrl(entry.url)
    setTab('home')
  }

  return (
    <div className="min-h-screen bg-bg flex flex-col items-center px-4 pt-10 sm:pt-16 pb-24">
      <BackgroundIcons reduceMotion={reduceMotion} />

      <header className="w-full max-w-xl flex items-center justify-between gap-3 mb-10 sm:mb-14">
        <span className="gradient-text font-extrabold text-xl sm:text-2xl tracking-tight">GalsenDownloader</span>
        <span className="shrink-0 text-[11px] font-medium text-text-soft bg-surface-2 border border-border rounded-full px-3 py-1">
          by Iso0pen
        </span>
      </header>

      <main className="w-full max-w-xl flex-1">
        {tab === 'home' && (
          <>
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight mb-3 text-text tracking-tight">
              {t.headline1}
              <br />
              <span className="gradient-text">{t.headlineHighlight}</span> {t.headline2}
            </h1>
            <p className="text-text-soft text-sm mb-6">{t.subtitle}</p>

            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-soft pointer-events-none">
                  <PasteIcon />
                </span>
                <label htmlFor="url" className="sr-only">
                  {t.urlLabel}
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
                  placeholder={t.placeholder}
                  className="glow-ring w-full bg-surface border border-border rounded-2xl pl-11 pr-4 py-3.5 text-base sm:text-sm text-text placeholder:text-text-soft outline-none transition-shadow"
                />
              </div>
              <button
                type="submit"
                disabled={status === 'loading' || url.trim() === ''}
                className="inline-flex items-center justify-center gap-2 gradient-bg text-white font-semibold text-sm px-6 py-3.5 rounded-2xl shadow-lg shadow-pink-500/25 hover:brightness-110 active:brightness-95 transition disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {status === 'loading' ? <Spinner /> : <BoltIcon />}
                {status === 'loading' ? t.extracting : t.extract}
              </button>
            </form>

            <ul className="flex flex-wrap gap-2 mt-5 list-none p-0">
              {PLATFORMS.map((p) => {
                const disabled = p.status === 'bientôt'
                return (
                  <li
                    key={p.id}
                    className={`flex items-center gap-2 border rounded-2xl pl-3 pr-3.5 py-2 ${
                      disabled ? 'bg-surface-2/60 border-border/60' : 'bg-surface border-border'
                    }`}
                  >
                    <PlatformIcon id={p.id} className={disabled ? 'text-text-soft/50 shrink-0' : undefined} />
                    <span className={`text-xs font-medium ${disabled ? 'text-text-soft/70' : 'text-text'}`}>
                      {p.label}
                    </span>
                    {disabled && (
                      <span className="text-[10px] text-text-soft/60 border-l border-border/60 pl-2 ml-0.5">
                        {t.comingSoon}
                      </span>
                    )}
                  </li>
                )
              })}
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
                <ResultCard platform={platform} item={outcome.item} t={t} />
              )}

              {status === 'done' && outcome?.type === 'picker' && outcome.reason === 'quality' && (
                <QualityPicker items={outcome.items} t={t} />
              )}

              {status === 'done' && outcome?.type === 'picker' && outcome.reason === 'carousel' && (
                <CarouselPicker items={outcome.items} t={t} />
              )}
            </div>
          </>
        )}

        {tab === 'downloads' && (
          <DownloadsView history={history} onSelect={handleSelectHistoryEntry} onClear={handleClearHistory} t={t} />
        )}

        {tab === 'settings' && (
          <SettingsView
            reduceMotion={reduceMotion}
            onToggleReduceMotion={handleToggleReduceMotion}
            historyCount={history.length}
            onClearHistory={handleClearHistory}
            theme={theme}
            onThemeChange={handleThemeChange}
            lang={lang}
            onLangChange={handleLangChange}
            t={t}
          />
        )}
      </main>

      <footer className="pt-16 text-center">
        <p className="text-[11px] text-text-soft">GalsenDownloader — développé par Iso0pen.</p>
      </footer>

      <BottomNav tab={tab} onChange={setTab} t={t} />
    </div>
  )
}

function BottomNav({ tab, onChange, t }: { tab: Tab; onChange: (t: Tab) => void; t: Dict }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border">
      <div className="max-w-xl mx-auto grid grid-cols-3">
        <NavButton active={tab === 'home'} onClick={() => onChange('home')} icon={<HomeIcon />} label={t.navHome} />
        <NavButton
          active={tab === 'downloads'}
          onClick={() => onChange('downloads')}
          icon={<DownloadIcon />}
          label={t.navDownloads}
        />
        <NavButton
          active={tab === 'settings'}
          onClick={() => onChange('settings')}
          icon={<SettingsIcon />}
          label={t.navSettings}
        />
      </div>
    </nav>
  )
}

function NavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1 py-2.5 transition-colors ${
        active ? 'text-pink-400' : 'text-text-soft hover:text-text'
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  )
}

function DownloadsView({
  history,
  onSelect,
  onClear,
  t,
}: {
  history: HistoryEntry[]
  onSelect: (entry: HistoryEntry) => void
  onClear: () => void
  t: Dict
}) {
  return (
    <div className="animate-in">
      <h1 className="text-2xl font-bold text-text tracking-tight mb-1">{t.downloadsTitle}</h1>
      <p className="text-text-soft text-sm mb-6">{t.downloadsSubtitle}</p>

      {history.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl px-5 py-10 text-center">
          <p className="text-sm text-text-soft">{t.downloadsEmpty}</p>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden">
          <ul className="list-none p-0 divide-y divide-border">
            {history.map((entry, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onSelect(entry)}
                  className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-surface-2 transition"
                >
                  {entry.thumbnailUrl ? (
                    <img src={entry.thumbnailUrl} alt="" className="size-11 rounded-lg object-cover shrink-0 bg-surface-2" />
                  ) : (
                    <div className="size-11 rounded-lg bg-surface-2 shrink-0 flex items-center justify-center">
                      <PlatformIcon id={entry.platform} size={18} />
                    </div>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-text truncate">{entry.filename}</span>
                    <span className="block text-[11px] text-text-soft">
                      {entry.qualityLabel} · {relativeTime(entry.timestamp)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="px-5 py-3 border-t border-border">
            <button type="button" onClick={onClear} className="text-xs font-medium text-rose-400 hover:text-rose-300 transition">
              {t.clearHistory}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function SettingsView({
  reduceMotion,
  onToggleReduceMotion,
  historyCount,
  onClearHistory,
  theme,
  onThemeChange,
  lang,
  onLangChange,
  t,
}: {
  reduceMotion: boolean
  onToggleReduceMotion: () => void
  historyCount: number
  onClearHistory: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  lang: Lang
  onLangChange: (lang: Lang) => void
  t: Dict
}) {
  return (
    <div className="animate-in">
      <h1 className="text-2xl font-bold text-text tracking-tight mb-1">{t.settingsTitle}</h1>
      <p className="text-text-soft text-sm mb-6">{t.settingsSubtitle}</p>

      <div className="bg-surface border border-border rounded-2xl divide-y divide-border overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-text">{t.themeLabel}</span>
            <span className="block text-[11px] text-text-soft">{t.themeDesc}</span>
          </span>
          <SegmentedControl
            value={theme}
            onChange={onThemeChange}
            options={[
              { value: 'dark', label: t.dark },
              { value: 'light', label: t.light },
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-text">{t.languageLabel}</span>
            <span className="block text-[11px] text-text-soft">{t.languageDesc}</span>
          </span>
          <SegmentedControl
            value={lang}
            onChange={onLangChange}
            options={[
              { value: 'fr', label: 'FR' },
              { value: 'en', label: 'EN' },
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-text">{t.reduceMotion}</span>
            <span className="block text-[11px] text-text-soft">{t.reduceMotionDesc}</span>
          </span>
          <Switch checked={reduceMotion} onChange={onToggleReduceMotion} />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-text">{t.historyLabel}</span>
            <span className="block text-[11px] text-text-soft">
              {historyCount > 0 ? t.historyCount(historyCount) : t.historyEmpty}
            </span>
          </span>
          {historyCount > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="shrink-0 text-xs font-medium text-rose-400 hover:text-rose-300 transition"
            >
              {t.clear}
            </button>
          )}
        </div>
      </div>

      <div className="bg-surface border border-border rounded-2xl px-5 py-4 mt-4">
        <p className="text-sm font-medium text-text mb-1">{t.storageLabel}</p>
        <p className="text-[11px] text-text-soft">{t.storageDesc}</p>
      </div>

      <div className="bg-surface border border-border rounded-2xl px-5 py-4 mt-4">
        <p className="text-sm font-medium text-text mb-1">{t.aboutLabel}</p>
        <p className="text-[11px] text-text-soft">{t.aboutDesc}</p>
      </div>
    </div>
  )
}

function SegmentedControl<V extends string>({
  value,
  onChange,
  options,
}: {
  value: V
  onChange: (v: V) => void
  options: { value: V; label: string }[]
}) {
  return (
    <div className="shrink-0 flex bg-surface-2 border border-border rounded-full p-0.5">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1 rounded-full text-xs font-medium transition ${
            value === opt.value ? 'gradient-bg text-white' : 'text-text-soft hover:text-text'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function Switch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`shrink-0 relative w-10 h-6 rounded-full transition-colors ${checked ? 'gradient-bg' : 'bg-surface-2 border border-border'}`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

function ResultCard({ platform, item, t }: { platform: Platform; item: MediaItem; t: Dict }) {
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
          {t.download}
        </a>

        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4">
          <TrustBadge label={t.noAds} />
          <TrustBadge label={t.noTracker} />
          <TrustBadge label={t.noAccount} />
        </div>
        <p className="mt-3 text-[11px] text-text-soft">{t.linkExpires}</p>
      </div>
    </div>
  )
}

function QualityPicker({ items, t }: { items: MediaItem[]; t: Dict }) {
  const thumbnail = items.find((i) => i.thumbnailUrl)?.thumbnailUrl

  return (
    <div className="animate-in mt-8 bg-surface border border-border rounded-2xl overflow-hidden shadow-xl shadow-black/20">
      {thumbnail && (
        <img src={thumbnail} alt="" loading="lazy" className="w-full max-h-64 object-cover bg-surface-2" />
      )}
      <div className="px-5 py-5">
        <p className="text-xs text-text-soft mb-4">{t.chooseQuality}</p>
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
        <p className="mt-4 text-[11px] text-text-soft">{t.linkExpires}</p>
      </div>
    </div>
  )
}

function CarouselPicker({ items, t }: { items: MediaItem[]; t: Dict }) {
  return (
    <div className="animate-in mt-8 bg-surface border border-border rounded-2xl px-5 py-5 shadow-xl shadow-black/20">
      <p className="text-xs text-text-soft mb-4">{t.mediaFoundChoose(items.length)}</p>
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
  { id: 'youtube', style: { bottom: '4%', right: '12%' }, size: 130, tint: 'pink', float: 'float-a' },
]

/** Icônes de plateformes géantes, floutées et animées en arrière-plan —
 *  purement décoratif, masqué aux lecteurs d'écran. */
function BackgroundIcons({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {BACKGROUND_ICONS.map((icon, i) => (
        <div key={i} className={`absolute blur-[1px] ${reduceMotion ? '' : icon.float}`} style={icon.style}>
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
    case 'youtube':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="6" width="18" height="12" rx="4" />
          <path d="M10.5 9.5v5l4.5-2.5-4.5-2.5z" fill="currentColor" stroke="none" />
        </svg>
      )
    default:
      return null
  }
}

function HomeIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10v9a1 1 0 0 0 1 1h3v-5h4v5h3a1 1 0 0 0 1-1v-9" />
    </svg>
  )
}

function SettingsIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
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
