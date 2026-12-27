import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Check, ChevronsDown } from 'lucide-react'
import { money, savings, type Goal } from './model'
import { effect } from './feedback'
import { useApp } from './shared'
import { PiggyTransfer, type TransferProps } from './PiggyTransfer'
import { PiggyBank } from './PiggyBank'
import { overPig, reachesGoal } from './piggy'

type Drag = { id: number; x: number; y: number; cx: number; cy: number; dock: number; pig: DOMRect }

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function PiggyDeposit(props: TransferProps) {
  const { draft, posted, onDrop } = props
  const { data, open } = useApp()
  const goal = data.goals.find(g => g.id === draft.category)!
  const [before] = useState(() => savings(data.entries, draft.category))
  const complete = reachesGoal(before, draft.amount, goal.target)
  const current = before + (posted ? draft.amount : 0)
  const [won, setWon] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'drag' | 'ready' | 'miss'>('idle')
  const drag = useRef<Drag>()
  const coin = useRef<HTMLSpanElement>(null)
  const scene = useRef<HTMLDivElement>(null)

  // A successful ledger write starts the animation. Closing the dialog during
  // playback never cancels the deposit or schedules another write.
  useEffect(() => {
    if (!posted) return
    const quietMotion = reduced()
    const clang = window.setTimeout(() => effect('deposit'), quietMotion ? 0 : 320)
    const finish = window.setTimeout(() => {
      if (complete) {
        setWon(true)
        effect('goal')
      } else open(null)
    }, quietMotion ? (complete ? 180 : 850) : 1280)
    return () => { clearTimeout(clang); clearTimeout(finish) }
  }, [posted])

  function reset() {
    drag.current = undefined
    coin.current?.style.removeProperty('--dx')
    coin.current?.style.removeProperty('--dy')
    setPhase('miss')
  }
  function measureSlot(start: DOMRect) {
    const slot = scene.current!.querySelector('[data-slot-mouth]')!.getBoundingClientRect()
    const distance = slot.top + slot.height / 2 - start.top - start.height / 2
    coin.current!.style.setProperty('--slot-y', distance + 'px')
    return distance - start.height * .58
  }
  function drop() {
    if (posted || drag.current || !coin.current) return
    measureSlot(coin.current.getBoundingClientRect())
    if (!onDrop()) reset()
  }
  function grab(e: PointerEvent<HTMLSpanElement>) {
    if (posted || !e.isPrimary || e.button !== 0 || drag.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2,
      dock: measureSlot(rect),
      pig: scene.current!.querySelector('.pig-art')!.getBoundingClientRect(),
    }
    setPhase('drag')
    effect('lift')
  }
  function move(e: PointerEvent<HTMLSpanElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    const ready = overPig(d.cx + dx, d.cy + dy, d.pig)
    if (ready && phase !== 'ready') effect('tick')
    setPhase(ready ? 'ready' : 'drag')
    // Attract the coin to the mouth without letting the finger obscure the pig.
    e.currentTarget.style.setProperty('--dx', (ready ? dx * .12 : dx) + 'px')
    e.currentTarget.style.setProperty('--dy', (ready ? d.dock : dy) + 'px')
    return ready
  }
  function release(e: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.id !== e.pointerId) return
    const ready = move(e)
    drag.current = undefined
    if (ready) drop()
    else reset()
  }
  function cancel(e: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.id === e.pointerId) reset()
  }

  if (won) return <GoalPrize goal={goal} total={current} />
  const hint = posted ? 'หยอดเงินออมแล้ว!' : phase === 'ready' ? 'ปล่อยเพื่อหยอดเหรียญ'
    : phase === 'miss' ? 'ลองลากอีกครั้ง หรือกดปุ่มด้านล่าง' : 'ลากเหรียญลงมาหยอดกระปุก'
  return (
    <PiggyTransfer {...props} phase={phase} hint={hint} confirm={drop} scene={
      <div ref={scene} className="pig-scene">
        <div className="pig-sky" aria-hidden="true">
          <i/><i/><i/><i/><i/><i/>
        </div>
        <ChevronsDown className="pig-guide" aria-hidden="true"/>
        <PiggyBank />
        <span className="pig-token" ref={coin} role="img" aria-label="เหรียญสำหรับลากลงกระปุก"
          onPointerDown={grab} onPointerMove={move} onPointerUp={release}
          onLostPointerCapture={cancel} onPointerCancel={cancel} onContextMenu={e => e.preventDefault()}>
          <span className="pig-flight"><span className="pig-baht">฿</span></span>
        </span>
        {posted && <div className="pig-pop" aria-hidden="true">
          {Array.from({length: 12}, (_,i) => <i key={i} style={{ transform: 'rotate(' + (i * 30) + 'deg)' }} />)}
        </div>}
      </div>
    } />
  )
}

function GoalPrize({ goal, total }: { goal: Goal; total: number }) {
  const { open, masked } = useApp()
  const done = useRef<HTMLButtonElement>(null)
  useEffect(() => { done.current?.focus({ preventScroll: true }) }, [])
  return (
    <section className="pig-prize">
      <div className="pig-confetti" aria-hidden="true">
        {Array.from({length: 60}, (_, i) => <i key={i} style={{
          left: ((i * 37) % 100) + '%', '--sway': ((i * 53) % 120 - 60) + 'px',
          '--wait': (i * 73 % 1530) + 'ms', '--fall': (1820 + (i * 97 % 1740)) + 'ms',
        } as CSSProperties} />)}
      </div>
      <div className="pig-medal" aria-hidden="true">
        <div className="pig-rays" />
        <div className="pig-sky"><i/><i/><i/><i/><i/><i/></div>
        <PiggyBank crowned />
        <strong>100%</strong>
      </div>
      <div className="pig-message" role="status">
        <h2>ออมครบเป้าหมายแล้ว!</h2>
        <b>{goal.title}</b>
        {!masked && <p>ออมได้ {money(total)} จากเป้า {money(goal.target)}</p>}
      </div>
      <button ref={done} type="button" className="btn primary" onClick={() => open(null)}><Check/>เสร็จสิ้น</button>
    </section>
  )
}
