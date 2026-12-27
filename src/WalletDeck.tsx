import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { ChevronsUp, Sparkle, Wifi } from 'lucide-react'
import type { Entry } from './model'
import { effect } from './feedback'
import { lockAxis, readyToThrow, swipeStep, type Axis } from './walletGesture'

type WalletName = NonNullable<Entry['wallet']>
export const colors: Record<WalletName, string> = {
  เงินสด: '#007f75',
  พร้อมเพย์: '#2557d6',
  'K PLUS': '#00894a',
  'SCB EASY': '#7039bb',
  'Krungthai NEXT': '#008bcb',
  TrueMoney: '#ee5b11',
  'Bangkok Bank': '#224fbe',
  krungsri: '#bb7300',
  'ttb touch': '#004ca6',
  MyMo: '#b32578',
  'BAAC Mobile': '#388439',
  'อื่น ๆ': '#465181',
}
type Drag = {
  id: number
  x: number
  y: number
  width: number
  time: number
  center: boolean
  axis?: Axis
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Distance is in wallets, so the same motion works at every viewport width.
function pose(distance: number, lift = 0, drift = 0) {
  const far = Math.min(1, Math.abs(distance))
  const power = Math.min(1, lift / 100)
  const side = Math.sign(distance) * far
  const x = distance * 99 + side * power * 12
  const y = far * (5 + power * 4)
  return {
    transform: `translate3d(calc(${x}% + ${drift}px), calc(${y}% - ${lift * (1 - far)}px), 0) rotate(${side * 5 - power * 3}deg) scale(${1 - far * 0.15 - power * 0.045})`,
    opacity: Math.max(0, 1 - far * (0.34 + power * 0.56) - Math.max(0, Math.abs(distance) - 1) * 0.66),
  }
}
export function WalletFace({ name, children }: { name: WalletName; children?: ReactNode }) {
  return (
    <span className="leather" aria-hidden="true">
      <span className="wallet-lining" />
      <span className="wallet-insert" />
      <span className="wallet-credit">
        <b>{name}</b>
        <Wifi />
      </span>
      {children}
      <span className="wallet-pocket">
        <span className="wallet-foil">
          <Sparkle fill="currentColor" /> ALYA
        </span>
        <span className="wallet-emboss">PERSONAL</span>
      </span>
      <span className="wallet-strap">
        <i />
      </span>
    </span>
  )
}

export function WalletDeck({
  choices,
  palette,
  bank,
  step,
  onDrop,
  flying,
  setFlying,
}: {
  choices: WalletName[]
  palette: Map<string, string>
  bank: WalletName
  step: (by: number) => void
  onDrop: () => boolean
  flying: boolean
  setFlying: (busy: boolean) => void
}) {
  const deck = useRef<HTMLDivElement>(null)
  const start = useRef<Drag>()
  const offset = useRef(0)
  const flight = useRef<Animation>()
  const previous = useRef(bank)
  const [liftState, setLiftState] = useState<'rest' | 'lifting' | 'ready'>('rest')
  const index = choices.indexOf(bank)
  const multiple = choices.length > 1
  const slots = !multiple ? [0] : choices.length < 4 ? [-1, 0, 1] : [-2, -1, 0, 1, 2]

  function panels() {
    return Array.from(deck.current!.querySelectorAll<HTMLElement>('[data-slot]'))
  }
  function settle(shift = 0) {
    if (flight.current) {
      flight.current.cancel()
      flight.current = undefined
      setFlying(false)
    }
    for (const panel of panels()) {
      const slot = Number(panel.dataset.slot)
      const from = shift
        ? pose(slot + shift + offset.current)
        : { transform: panel.style.transform, opacity: panel.style.opacity }
      const to = pose(slot)
      Object.assign(panel.style, to)
      panel.getAnimations().forEach((a) => a.cancel())
      if (!reduced() && panel.animate && from.transform !== to.transform) {
        panel.animate([from, to], { duration: 410, easing: 'cubic-bezier(.21,.94,.26,1.06)' })
      }
    }
    offset.current = 0
    setLiftState('rest')
  }
  // Move the old positions onto the new slots before paint, including when wrapping.
  useLayoutEffect(() => {
    if (previous.current === bank) return
    const previousIndex = choices.indexOf(previous.current)
    const next = (previousIndex + 1) % choices.length
    start.current = undefined
    settle(offset.current ? -Math.sign(offset.current) : index === next ? 1 : -1)
    previous.current = bank
  }, [bank])
  useLayoutEffect(() => {
    function interrupt() {
      start.current = undefined
      settle()
    }
    document.addEventListener('visibilitychange', interrupt)
    return () => {
      flight.current?.cancel()
      document.removeEventListener('visibilitychange', interrupt)
    }
  }, [])
  function launch() {
    if (flight.current || document.hidden) return
    const card = deck.current!.querySelector<HTMLElement>('.wallet-card')!
    if (reduced() || !card.animate) {
      if (!onDrop()) settle()
      return
    }
    effect('zip')
    setFlying(true)
    const distance = card.getBoundingClientRect().bottom + 24
    const origin = card.style.transform
    const animation = card.animate(
      [
        { transform: origin, opacity: 1 },
        {
          transform: `translate3d(0, ${-distance * 0.37}px, 0) ${origin} rotate(5deg) scale(.93)`,
          opacity: 1,
          offset: 0.48,
        },
        { transform: `translate3d(0, ${-distance}px, 0) ${origin} rotate(9deg) scale(.71)`, opacity: 0 },
      ],
      { duration: 470, easing: 'cubic-bezier(.22,.24,.48,.97)', fill: 'forwards' },
    )
    flight.current = animation
    animation.onfinish = () => {
      if (flight.current !== animation || !card.isConnected) return
      // Keep the final frame until React removes the deck. Restore it only on failure.
      if (!document.hidden && onDrop()) setFlying(false)
      else settle()
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const drag = start.current
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.axis) {
      drag.axis = lockAxis(dx, dy, drag.center)
      if (drag.axis) {
        for (const panel of panels()) panel.getAnimations().forEach((a) => a.cancel())
      }
    }
    const lift = drag.axis === 'lift'
    if (!lift && (drag.axis !== 'swipe' || !multiple)) return
    offset.current = lift ? 0 : Math.max(-1, Math.min(1, dx / (drag.width * 0.99)))
    const height = lift ? Math.min(134, Math.max(85, window.innerHeight * 0.155), Math.max(0, -dy)) : 0
    if (lift) setLiftState(readyToThrow(dx, dy) ? 'ready' : height > 18 ? 'lifting' : 'rest')
    for (const panel of panels()) {
      const slot = Number(panel.dataset.slot)
      const drift = lift && !slot ? Math.max(-22, Math.min(22, dx * 0.35)) : 0
      Object.assign(panel.style, pose(slot + offset.current, height, drift))
    }
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const drag = start.current
    if (!drag || drag.id !== e.pointerId) return
    start.current = undefined
    if (e.type === 'pointerup') {
      const dx = e.clientX - drag.x
      if (drag.center && !drag.axis && Math.hypot(dx, e.clientY - drag.y) < 9) {
        return launch()
      }
      if (drag.axis === 'lift' && readyToThrow(dx, e.clientY - drag.y)) return launch()
      if (drag.axis === 'swipe' && multiple) {
        const direction = swipeStep(dx, drag.width, e.timeStamp - drag.time)
        if (direction) return step(direction)
      }
    }
    settle()
  }

  return (
    <div className="toss-stage" data-lift={liftState}>
      <div className="toss-target">
        <ChevronsUp strokeWidth={2.3} />
        แตะหรือโยนขึ้นเพื่อบันทึก
      </div>
      <div className="release-hint" role="status">
        {liftState === 'ready' ? 'ปล่อยเพื่อบันทึก' : ''}
      </div>
      <div
        ref={deck}
        className="wallet-deck"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || start.current || flying || flight.current) return
          const center = e.currentTarget.querySelector<HTMLElement>('.wallet-card')!
          start.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            time: e.timeStamp,
            center: center.contains(e.target as Node),
            width: center.offsetWidth,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onLostPointerCapture={finish}
        onPointerCancel={finish}
        onContextMenu={(e) => e.preventDefault()}
      >
        {slots.map((slot) => {
          const name = choices[(index + slot + choices.length) % choices.length]
          const style = { '--leather': palette.get(name) ?? colors[name], ...pose(slot) } as CSSProperties
          const face = <WalletFace name={name} />
          return slot !== 0 ? (
            <div key={slot} data-slot={slot} style={style} className="deck-neighbor" aria-hidden="true">
              {face}
            </div>
          ) : (
            <button
              key={0}
              type="button"
              data-slot={0}
              style={style}
              className="wallet-card"
              aria-label={'โยนกระเป๋า ' + bank + ' ขึ้นเพื่อบันทึก'}
              aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp"
              onClick={e => { if (!e.detail && !flying) launch() }}
              onKeyDown={(e) => {
                if (start.current || flight.current || flying || e.repeat) return
                if (e.key === 'ArrowUp') launch()
                else if (multiple && e.key === 'ArrowRight') step(1)
                else if (multiple && e.key === 'ArrowLeft') step(-1)
                else return
                e.preventDefault()
              }}
            >
              {face}
            </button>
          )
        })}
      </div>
    </div>
  )
}
