// Signature des URLs de tunnel.
//
// Sans ça, l'endpoint /tunnel serait un proxy ouvert : n'importe qui pourrait
// faire relayer n'importe quel fichier par notre projet Supabase (bande
// passante facturée, et notre domaine servant de façade à du contenu tiers).
//
// On ne tunnelise donc que des URLs que NOUS avons émises : /extract signe
// chaque URL, /tunnel refuse tout ce qui n'a pas une signature valide et
// non expirée.

const SECRET = Deno.env.get('TUNNEL_SECRET')

if (!SECRET) {
  console.warn('TUNNEL_SECRET absent — le tunnel refusera toutes les requêtes.')
}

const encoder = new TextEncoder()

async function key(): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    'raw',
    encoder.encode(SECRET ?? ''),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** Durée de validité d'un lien de téléchargement. */
const TTL_SECONDS = 60 * 30

export interface TunnelPayload {
  url: string
  filename: string
  exp: number
}

export async function sign(url: string, filename: string): Promise<string | null> {
  if (!SECRET) return null
  const payload: TunnelPayload = {
    url,
    filename,
    exp: Math.floor(Date.now() / 1000) + TTL_SECONDS,
  }
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)).buffer as ArrayBuffer)
  const sig = toBase64Url(await crypto.subtle.sign('HMAC', await key(), encoder.encode(body)))
  return `${body}.${sig}`
}

export async function verify(token: string): Promise<TunnelPayload | null> {
  if (!SECRET) return null

  const [body, sig] = token.split('.')
  if (!body || !sig) return null

  const expected = toBase64Url(
    await crypto.subtle.sign('HMAC', await key(), encoder.encode(body)),
  )
  // Comparaison à temps constant : une comparaison naïve (===) fuit de
  // l'information sur la signature attendue via le temps de réponse.
  if (!timingSafeEqual(sig, expected)) return null

  let payload: TunnelPayload
  try {
    payload = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }

  if (payload.exp < Math.floor(Date.now() / 1000)) return null
  return payload
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}
