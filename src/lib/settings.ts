const REDUCE_MOTION_KEY = 'galsen_reduce_motion'

export function getReduceMotion(): boolean {
  try {
    return localStorage.getItem(REDUCE_MOTION_KEY) === '1'
  } catch {
    return false
  }
}

export function setReduceMotion(value: boolean): void {
  try {
    localStorage.setItem(REDUCE_MOTION_KEY, value ? '1' : '0')
  } catch {
    // localStorage indisponible : le réglage ne persiste pas, tant pis.
  }
}
