export type Lang = 'fr' | 'en'

export interface Dict {
  headline1: string
  headlineHighlight: string
  headline2: string
  subtitle: string
  placeholder: string
  urlLabel: string
  extract: string
  extracting: string
  errorUnknownPlatform: string
  errorComingSoon: (label: string) => string
  comingSoon: string
  navHome: string
  navDownloads: string
  navSettings: string
  download: string
  linkExpires: string
  noAds: string
  noTracker: string
  noAccount: string
  chooseQuality: string
  mediaFoundChoose: (n: number) => string
  downloadsTitle: string
  downloadsSubtitle: string
  downloadsEmpty: string
  clearHistory: string
  settingsTitle: string
  settingsSubtitle: string
  reduceMotion: string
  reduceMotionDesc: string
  historyLabel: string
  historyCount: (n: number) => string
  historyEmpty: string
  clear: string
  storageLabel: string
  storageDesc: string
  aboutLabel: string
  aboutDesc: string
  themeLabel: string
  themeDesc: string
  dark: string
  light: string
  languageLabel: string
  languageDesc: string
  choicesCount: (n: number) => string
}

const fr: Dict = {
  headline1: 'Colle le lien.',
  headlineHighlight: 'Récupère',
  headline2: 'la vidéo.',
  subtitle: 'Aucune pub. Aucun compte. Aucun tracker. Le fichier, point.',
  placeholder: 'https://x.com/utilisateur/status/…',
  urlLabel: 'Lien du post à télécharger',
  extract: 'Extraire',
  extracting: 'Extraction…',
  errorUnknownPlatform: 'Lien non reconnu. Colle un lien de post X, TikTok, Facebook, Instagram ou Snapchat.',
  errorComingSoon: (label) => `${label} arrive bientôt — pas encore disponible.`,
  comingSoon: 'bientôt',
  navHome: 'Accueil',
  navDownloads: 'Téléchargés',
  navSettings: 'Paramètres',
  download: 'Télécharger',
  linkExpires: 'Le lien expire dans 30 minutes.',
  noAds: 'Sans pub',
  noTracker: 'Sans tracker',
  noAccount: 'Sans compte',
  chooseQuality: 'Choisis la qualité',
  mediaFoundChoose: (n) => `${n} médias trouvés — choisis`,
  downloadsTitle: 'Téléchargés',
  downloadsSubtitle: "Stocké uniquement sur cet appareil — rien n'est envoyé à nos serveurs.",
  downloadsEmpty: "Aucune extraction pour l'instant.",
  clearHistory: "Vider l'historique",
  settingsTitle: 'Paramètres',
  settingsSubtitle: "Réglages de l'app, stockés sur cet appareil uniquement.",
  reduceMotion: 'Réduire les animations',
  reduceMotionDesc: 'Coupe le flottement des icônes en arrière-plan.',
  historyLabel: 'Historique',
  historyCount: (n) => `${n} extraction${n > 1 ? 's' : ''} enregistrée${n > 1 ? 's' : ''}`,
  historyEmpty: 'Vide',
  clear: 'Vider',
  storageLabel: 'Stockage',
  storageDesc:
    "L'historique et ces réglages vivent uniquement dans ce navigateur (localStorage). Rien n'est envoyé ni stocké côté serveur.",
  aboutLabel: 'À propos',
  aboutDesc: 'GalsenDownloader, développé par Iso0pen. Aucune pub, aucun compte, aucun tracker.',
  themeLabel: 'Thème',
  themeDesc: "Apparence de l'app.",
  dark: 'Sombre',
  light: 'Clair',
  languageLabel: 'Langue',
  languageDesc: "Langue de l'interface.",
  choicesCount: (n) => `${n} choix`,
}

const en: Dict = {
  headline1: 'Paste the link.',
  headlineHighlight: 'Grab',
  headline2: 'the video.',
  subtitle: 'No ads. No account. No tracker. Just the file.',
  placeholder: 'https://x.com/user/status/…',
  urlLabel: 'Link to the post to download',
  extract: 'Extract',
  extracting: 'Extracting…',
  errorUnknownPlatform: 'Link not recognized. Paste a post link from X, TikTok, Facebook, Instagram or Snapchat.',
  errorComingSoon: (label) => `${label} is coming soon — not available yet.`,
  comingSoon: 'soon',
  navHome: 'Home',
  navDownloads: 'Downloads',
  navSettings: 'Settings',
  download: 'Download',
  linkExpires: 'The link expires in 30 minutes.',
  noAds: 'No ads',
  noTracker: 'No tracker',
  noAccount: 'No account',
  chooseQuality: 'Choose the quality',
  mediaFoundChoose: (n) => `${n} media found — choose one`,
  downloadsTitle: 'Downloads',
  downloadsSubtitle: 'Stored on this device only — nothing is sent to our servers.',
  downloadsEmpty: 'No extraction yet.',
  clearHistory: 'Clear history',
  settingsTitle: 'Settings',
  settingsSubtitle: 'App settings, stored on this device only.',
  reduceMotion: 'Reduce animations',
  reduceMotionDesc: 'Turns off the floating background icons.',
  historyLabel: 'History',
  historyCount: (n) => `${n} extraction${n > 1 ? 's' : ''} saved`,
  historyEmpty: 'Empty',
  clear: 'Clear',
  storageLabel: 'Storage',
  storageDesc: 'History and these settings live only in this browser (localStorage). Nothing is sent to or stored on a server.',
  aboutLabel: 'About',
  aboutDesc: 'GalsenDownloader, built by Iso0pen. No ads, no account, no tracker.',
  themeLabel: 'Theme',
  themeDesc: 'App appearance.',
  dark: 'Dark',
  light: 'Light',
  languageLabel: 'Language',
  languageDesc: 'Interface language.',
  choicesCount: (n) => `${n} option${n > 1 ? 's' : ''}`,
}

const DICTS: Record<Lang, Dict> = { fr, en }

const KEY = 'galsen_lang'

export function getLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'fr'
  } catch {
    return 'fr'
  }
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // localStorage indisponible : le réglage ne persiste pas, tant pis.
  }
}

export function getDict(lang: Lang): Dict {
  return DICTS[lang]
}
