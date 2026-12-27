// Coordinates are local to the iframe. The coin can be released over the slot
// or the pig's body, including when a finger hides the slot on a small screen.
export function overPig(x: number, y: number, pig: Pick<DOMRect, 'top' | 'left' | 'width' | 'height'>) {
  const dx = (x - pig.left) / pig.width - .5
  const dy = (y - pig.top) / pig.height
  return Math.abs(dx) <= .41 && dy >= -.025 && dy <= .93
}

export function reachesGoal(previous: number, amount: number, target: number) {
  return previous < target && previous + amount >= target
}

export type Shake = { direction: -1 | 0 | 1; extreme: number; ready: boolean }

// Count a deliberate outward stroke and a return. Small jitter at a turning
// point must never add up to a withdrawal, even with many pointer events.
export function trackShake(previous: Shake, dx: number, width: number): Shake {
  const distance = Math.max(24, Math.min(44, width * .18))
  const { direction, extreme, ready } = previous
  if (direction === 0) {
    return Math.abs(dx) < distance
      ? previous
      : { direction: dx < 0 ? -1 : 1, extreme: dx, ready: false }
  }
  if ((dx - extreme) * direction > 0) return { direction, extreme: dx, ready }
  if ((extreme - dx) * direction < distance) return previous
  return { direction: direction === 1 ? -1 : 1, extreme: dx, ready: true }
}
