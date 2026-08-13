import type { PlatformService } from './types.ts'
import { extractViaRapidApi } from './rapidapi.ts'

const URL_RE = /snapchat\.com/

export const snapchatService: PlatformService = {
  id: 'snapchat',
  label: 'Snapchat',
  matches: (url) => URL_RE.test(url),
  extract: (url) => extractViaRapidApi(url, 'snapchat', 'Snapchat'),
}
