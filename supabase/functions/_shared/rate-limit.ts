// Limiteur de requêtes par IP.
//
// LIMITE CONNUE : l'état vit en mémoire, donc il est propre à chaque instance
// de la fonction et disparaît quand elle s'endort. Sur du serverless, ça
// n'arrête pas un attaquant déterminé — c'est une barrière contre l'abus
// ordinaire (un script qui boucle), pas une protection sérieuse.
// Pour un vrai quota : table Postgres ou Redis partagé. À faire quand le
// trafic le justifiera.

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20

const hits = new Map<string, number[]>()

export function rateLimit(key: string): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)

  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(key, recent)
    return false
  }

  recent.push(now)
  hits.set(key, recent)

  // Purge opportuniste : sans ça la Map grossit indéfiniment sur une
  // instance longue durée.
  if (hits.size > 5000) {
    for (const [k, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(k)
    }
  }

  return true
}
