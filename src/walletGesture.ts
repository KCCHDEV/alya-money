export type Axis = 'swipe' | 'lift' | 'cancel'

export function lockAxis(dx: number, dy: number, onWallet: boolean): Axis | undefined {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return
  if (Math.abs(dx) > Math.abs(dy)) return 'swipe'
  if (onWallet && dy < 0 && -dy > Math.abs(dx) * 1.25) return 'lift'
  return 'cancel'
}

export function readyToThrow(dx: number, dy: number) {
  return dy <= -82 && Math.abs(dx) < -dy * 0.75
}

export function swipeStep(dx: number, width: number, elapsed: number) {
  const flick = Math.abs(dx) >= 28 && Math.abs(dx) / Math.max(1, elapsed) > 0.48
  return flick || Math.abs(dx) >= width * 0.24 ? -Math.sign(dx) : 0
}
