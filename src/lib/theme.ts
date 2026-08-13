export type Theme = 'dark' | 'light'

const KEY = 'galsen_theme'

export function getTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // localStorage indisponible : le réglage ne persiste pas, tant pis.
  }
  applyTheme(theme)
}
