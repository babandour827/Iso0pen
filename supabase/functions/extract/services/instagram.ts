import type { PlatformService } from './types.ts'
import { extractViaRapidApi } from './rapidapi.ts'

const URL_RE = /instagram\.com/

export const instagramService: PlatformService = {
  id: 'instagram',
  label: 'Instagram',
  matches: (url) => URL_RE.test(url),
  extract: (url) => extractViaRapidApi(url, 'instagram', 'Instagram'),
}
