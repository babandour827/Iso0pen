import type { PlatformService } from './types.ts'
import { extractViaRapidApi } from './rapidapi.ts'

const URL_RE = /tiktok\.com/

export const tiktokService: PlatformService = {
  id: 'tiktok',
  label: 'TikTok',
  matches: (url) => URL_RE.test(url),
  extract: (url) => extractViaRapidApi(url, 'tiktok', 'TikTok'),
}
