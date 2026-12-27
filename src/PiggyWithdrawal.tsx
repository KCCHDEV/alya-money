import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { money, type Purse } from './model'
import { effect } from './feedback'
import { useApp } from './shared'
import { PiggyTransfer, type TransferProps } from './PiggyTransfer'
import { PiggyBank } from './PiggyBank'
import { WalletFace } from './WalletDeck'
import { trackShake, type Shake } from './piggy'

type Grip = { id: number; x: number; y: number; width: number; shake: Shake; lastSound: number }
type Props = TransferProps & { wallet: Purse; lockWallet: (locked: boolean) => void }
const tracks = [-.7, .6, -.3, .8, 0]
const flight = 610
const delays = tracks.map((_, i) => 170 + i * 131)
const impact = delays.map(ms => ms + flight - 40)

export function PiggyWithdrawal({ wallet, lockWallet, ...props }: Props) {
  const { posted, onDrop, draft } = props
  const { open, masked } = useApp()
  const grip = useRef<Grip>()
  const [phase, setPhase] = useState<'idle' | 'drag' | 'ready' | 'miss'>('idle')
  const [direction, setDirection] = useState(0)

  // The ledger is already committed. The timers only drive feedback and closing.
  useEffect(() => {
    if (!posted) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers = (reduced ? [0] : impact).map(ms => window.setTimeout(() => effect('catch'), ms))
    if (!reduced) effect('rattle')
    timers.push(window.setTimeout(() => open(null), reduced ? 1000 : impact[impact.length - 1] + 760))
    return () => timers.forEach(t => clearTimeout(t))
  }, [posted])

  function grab(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || grip.current || posted) return
    const width = e.currentTarget.getBoundingClientRect().width
    grip.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY, width, lastSound: -Infinity,
      shake: { direction: 0, extreme: 0, ready: false },
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    lockWallet(true)
    setPhase('drag')
    effect('lift')
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const g = grip.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (Math.abs(dy) > g.width * .5 || Math.abs(dx) > g.width) {
      finish(e, false)
      return
    }
    const next = trackShake(g.shake, dx, g.width)
    if (next.direction !== g.shake.direction) {
      if (e.timeStamp - g.lastSound > 85) {
        effect('rattle')
        g.lastSound = e.timeStamp
      }
      setDirection(next.direction)
      if (next.ready) setPhase('ready')
    }
    g.shake = next
    // Dampen large strokes so the pig stays over the selected wallet.
    const swing = Math.tanh(dx / (g.width * .3))
    e.currentTarget.style.setProperty('--slide-x', swing * 24 + '%')
    e.currentTarget.style.setProperty('--tilt', swing * 17 + 'deg')
    e.currentTarget.style.setProperty('--rise', -3 - Math.abs(swing) * 5 + '%')
  }

  function release(e: PointerEvent<HTMLDivElement>) {
    move(e)
    finish(e, true)
  }

  function finish(e: PointerEvent<HTMLDivElement>, release: boolean) {
    const g = grip.current
    if (!g || g.id !== e.pointerId) return
    grip.current = undefined
    setDirection(0)
    lockWallet(false)
    for (const key of ['--slide-x', '--tilt', '--rise']) e.currentTarget.style.removeProperty(key)
    if (!release || !g.shake.ready || !onDrop()) setPhase('miss')
  }

  const hint = posted ? 'เงินเข้ากระเป๋าแล้ว · ' + wallet.name
    : phase === 'ready' ? 'ปล่อยเพื่อถอนเข้ากระเป๋า'
    : phase === 'miss' ? 'ลองเขย่าอีกครั้ง หรือกดถอนด้านล่าง'
    : direction ? 'ลากกลับอีกทาง' : 'จับกระปุกแล้วเขย่าซ้าย–ขวา'
  const style = {
    '--leather': wallet.color,
    '--flight': flight + 'ms',
    '--impact': impact[0] + 'ms',
    '--last': impact[impact.length - 1] + 'ms',
  } as CSSProperties

  return (
    <PiggyTransfer {...props} hint={hint} phase={phase} confirm={() => !grip.current && onDrop()} scene={
      <div className="pig-scene cash-scene" style={style} data-direction={direction}>
        <div className="pig-sky" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
        <ChevronsLeft className="shake-arrow shake-left" aria-hidden="true" />
        <ChevronsRight className="shake-arrow shake-right" aria-hidden="true" />
        <div className="shake-grip" role="img" aria-label="กระปุกหมูสำหรับลากเขย่าซ้ายขวา"
          onPointerDown={grab} onPointerMove={move} onPointerUp={release}
          onPointerCancel={e => finish(e, false)} onLostPointerCapture={e => finish(e, false)}
          onContextMenu={e => e.preventDefault()}>
          <PiggyBank />
        </div>
        <div className="coin-path" aria-hidden="true"><i/><i/><i/></div>
        <div className="cash-pocket" key={wallet.name} aria-hidden="true">
          <WalletFace name={wallet.name}>
            {posted && <span className="cash-stream">
              {tracks.map((track, i) => (
                <span key={i} style={{ '--lane': track, '--wait': delays[i] + 'ms' } as CSSProperties}>
                  <span className="pig-baht">฿</span>
                </span>
              ))}
            </span>}
          </WalletFace>
        </div>
        {posted && <>
          <div className="pig-pop" aria-hidden="true">
            {Array.from({length: 12}, (_,i) => <i key={i} style={{ transform: 'rotate(' + i * 30 + 'deg)' }} />)}
          </div>
          {!masked && <strong className="cash-gain">+{money(draft.amount)}</strong>}
        </>}
      </div>
    } />
  )
}
