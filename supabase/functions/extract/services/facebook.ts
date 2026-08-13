import type { PlatformService } from './types.ts'
import { extractViaRapidApi } from './rapidapi.ts'

const URL_RE = /facebook\.com|fb\.watch/

export const facebookService: PlatformService = {
  id: 'facebook',
  label: 'Facebook',
  matches: (url) => URL_RE.test(url),
  extract: (url) => extractViaRapidApi(url, 'facebook', 'Facebook'),
}
