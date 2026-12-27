import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowRightLeft, Check, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { cash, money, satang, thaiDate, transferBetween, walletBooks, type Entry, type Purse } from './model'
import { useApp, type Modal } from './shared'
import { WalletFace } from './WalletDeck'
import { effect } from './feedback'

type Transfer = Extract<Modal, { type: 'transfer' }>
type Drag = { id: number; x: number; y: number; width: number; height: number; ready: boolean }

function Pocket({ book, side }: { book: Purse; side: 'source' | 'target' }) {
  return (
    <div className={'move-pocket ' + side} style={{ '--leather': book.color } as CSSProperties}>
      <WalletFace name={book.name} />
    </div>
  )
}

export function WalletTransfer({ initial }: { initial: Transfer }) {
  const { data, today, masked, commit, open } = useApp()
  const books = walletBooks(data)
  const [from, selectFrom] = useState(initial.from ?? data.mainWallet ?? cash)
  const [to, selectTo] = useState(initial.to ?? books.find(w => w.name !== from)?.name)
  const [text, setText] = useState(initial.preset ? String(initial.preset / 100) : '')
  const [phase, setPhase] = useState<'idle' | 'drag' | 'ready' | 'miss' | 'posted'>('idle')
  const [error, setError] = useState('')
  const saved = useRef(false)
  const dragged = useRef(false)
  const drag = useRef<Drag>()
  const input = useRef<HTMLInputElement>(null)
  const source = books.find(w => w.name === from)!
  const target = books.find(w => w.name === to)
  const posted = phase === 'posted'
  const locked = posted || phase === 'drag' || phase === 'ready'
  const value = satang(text)
  const invalid = !text || !Number.isFinite(value) || value <= 0 ? 'ระบุจำนวนเงินที่ต้องการโอน'
    : !/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(text) ? 'กรอกจำนวนเงินไม่เกิน 9 หลักและทศนิยม 2 ตำแหน่ง'
    : value > source.balance ? 'ยอดเงินในกระเป๋าต้นทางไม่พอ' : ''

  useEffect(() => {
    if (!posted) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      effect('coin')
      return
    }
    effect('send')
    const land = window.setTimeout(() => effect('catch'), 525)
    const sparkle = window.setTimeout(() => effect('coin'), 725)
    return () => { clearTimeout(land); clearTimeout(sparkle) }
  }, [posted])

  if (!target) return (
    <div className="move-empty">
      <div className="move-scene"><Pocket book={source} side="source" /></div>
      <h2>เพิ่มกระเป๋าอีกใบเพื่อเริ่มโอน</h2>
      <p>ตอนนี้คุณมีกระเป๋าเดียว สร้างกระเป๋าปลายทางก่อนโอนเงิน</p>
      <button className="btn primary" onClick={() => open({ type:'purse' })}><Plus/>เพิ่มกระเป๋า</button>
    </div>
  )

  function reset() {
    setError('')
    setPhase('idle')
  }
  function swap() {
    if (locked || !to) return
    selectFrom(to)
    selectTo(from)
    reset()
    effect('zip')
  }
  function confirm() {
    if (saved.current || drag.current || !to) return
    if (invalid) { setError(invalid); input.current?.focus(); return }
    try {
      const next = transferBetween(data, from, to, value, today)
      if (commit(next, '')) {
        saved.current = true
        setPhase('posted')
        return
      }
    } catch (err) { setError((err as Error).message) }
    setPhase('idle')
  }
  function grab(e: PointerEvent<HTMLSpanElement>) {
    if (locked || !e.isPrimary || e.button !== 0 || drag.current) return
    if (invalid) { setError(invalid); input.current?.focus(); return }
    // The scene bounds and pointer coordinates share the phone iframe's CSS pixels.
    const { width, height } = e.currentTarget.closest('.move-scene')!.getBoundingClientRect()
    drag.current = { id:e.pointerId, x:e.clientX, y:e.clientY, width, height, ready:false }
    e.currentTarget.setPointerCapture(e.pointerId)
    setPhase('drag')
    effect('lift')
  }
  function move(e: PointerEvent<HTMLSpanElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    // Match the centre of the coin against the receiving wallet and its halo.
    const x = .21 + dx / d.width, y = .31 + dy / d.height
    const ready = x >= .59 && x <= 1 && y >= .05 && y <= 1
    if (ready !== d.ready) {
      d.ready = ready
      setPhase(ready ? 'ready' : 'drag')
      if (ready) effect('tick')
    }
    e.currentTarget.style.setProperty('--dx', (ready ? d.width * .58 : dx) + 'px')
    e.currentTarget.style.setProperty('--dy', (ready ? 0 : dy) + 'px')
  }
  function finish(e: PointerEvent<HTMLSpanElement>, release: boolean) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (release) move(e)
    drag.current = undefined
    for (const key of ['--dx', '--dy']) e.currentTarget.style.removeProperty(key)
    if (release && d.ready) {
      dragged.current = true
      confirm()
      if (!saved.current) dragged.current = false
    } else setPhase('miss')
  }

  const pick = (book: typeof source, outgoing: boolean) => {
    const other = outgoing ? to : from
    const shown = (n: number) => masked ? '••••' : money(n, true)
    return (
      <div className="move-book">
        <label>
          <small>{outgoing ? 'จากกระเป๋า' : 'ไปยังกระเป๋า'}</small>
          <span aria-hidden="true"><b>{book.name}</b><ChevronDown size={16}/></span>
          <select value={book.name} disabled={locked} aria-label={outgoing ? 'กระเป๋าต้นทาง' : 'กระเป๋าปลายทาง'}
            onChange={e => {
              if (e.target.value === other) return swap()
              if (outgoing) selectFrom(e.target.value)
              else selectTo(e.target.value)
              reset()
            }}>
            {books.map(w => <option key={w.name} value={w.name}>{w.name}{w.name === other ? ' (สลับ)' : ''}</option>)}
          </select>
        </label>
        <strong>{shown(book.balance)}</strong>
        <small>{posted ? 'ยอดหลังโอน' : !invalid && !masked
          ? 'หลังโอน ' + shown(book.balance + (outgoing ? -value : value)) : 'ยอดปัจจุบัน'}</small>
      </div>
    )
  }
  const warning = posted ? '' : error || (text && invalid)
  const hint = posted ? 'โอนระหว่างกระเป๋าแล้ว' : phase === 'ready' ? 'ปล่อยเหรียญเพื่อโอน'
    : phase === 'miss' ? 'ลองลากเหรียญไปที่กระเป๋าขวาอีกครั้ง'
    : 'ลากเหรียญจากกระเป๋าซ้ายไปขวาเพื่อโอน'
  return (
    <div className="move-money" data-state={phase} data-dragged={dragged.current || undefined}>
      <div className="move-amount">
        <label>จำนวนเงิน (บาท)
          <input name="amount" inputMode="decimal" type="text" ref={input}
            value={text} readOnly={locked} placeholder="0.00" autoComplete="off"
            data-long={text.length > 8 || undefined}
            onChange={e => { setText(e.target.value.trim()); reset() }} />
        </label>
        <div className="quick-sum">
          {[50,100,500,1000,0].map(n => (
            <button key={n} disabled={locked} onClick={() => {
              setText(n ? String((Math.max(0, Number.isFinite(value) ? value : 0) + n * 100) / 100) : '')
              reset()
            }}>{n ? '+' + n.toLocaleString('en-US') : 'ล้าง'}</button>
          ))}
        </div>
      </div>
      <div className="move-scene">
        <div className="pig-sky" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
        <svg className="move-trail" viewBox="0 0 360 236" aria-hidden="true">
          <path d="M76 74Q180 -16 284 74" stroke="currentColor" fill="none" strokeWidth="3.5" strokeDasharray="1 11" strokeLinecap="round"/>
          <path d="m174 20 11 9-11 9" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <Pocket book={source} side="source"/>
        <Pocket book={target} side="target"/>
        <div className="move-airspace">
          <span className="move-goal" aria-hidden="true">{phase === 'ready' ? <Check/> : <ArrowDown/>}</span>
          <span className="move-token" role="img" aria-label="เหรียญสำหรับลากไปยังกระเป๋าปลายทาง"
            onPointerDown={grab} onPointerMove={move} onPointerUp={e => finish(e, true)}
            onPointerCancel={e => finish(e, false)} onLostPointerCapture={e => finish(e, false)}
            onContextMenu={e => e.preventDefault()}>
            <span className="move-flight"><span className="pig-baht">฿</span></span>
            {posted && <>
              <span className="move-streak"><span className="pig-baht">฿</span></span>
              <span className="move-streak"><span className="pig-baht">฿</span></span>
            </>}
          </span>
        </div>
        {posted && <>
          <div className="pig-pop" aria-hidden="true">
            {Array.from({length:12}, (_, i) => <i key={i} style={{transform:'rotate(' + (i*30) + 'deg)'}} />)}
          </div>
          <span className="move-badge"><Check size={26} strokeWidth={3}/></span>
        </>}
      </div>
      <div className="move-selectors">
        {pick(source,true)}
        <button className="icon move-swap" aria-label="สลับกระเป๋า" disabled={locked} onClick={swap}>
          {posted ? <ArrowRight/> : <ArrowRightLeft/>}
        </button>
        {pick(target,false)}
      </div>
      <b className="move-hint" role="status">{warning ? <span className="negative">{warning}</span> : hint}</b>
      <button className="btn primary move-submit" disabled={locked && !posted}
        onClick={posted ? () => open(null) : confirm}>
        {posted ? <><Check/>เสร็จสิ้น</> : <><ArrowRightLeft/>โอนระหว่างกระเป๋า</>}
      </button>
    </div>
  )
}

export function TransferDetails({ entry }: { entry: Entry }) {
  const { open, data, masked, commit } = useApp()
  const [removing, setRemoving] = useState(false)
  return (
    <div className="move-detail">
      <small>{thaiDate(entry.date)}</small>
      <strong>{masked ? '••••' : money(entry.amount,true)}</strong>
      <div><b>{entry.wallet}</b><ArrowRight/><b>{entry.toWallet}</b></div>
      <p>ยอดรวมทุกกระเป๋าเท่าเดิม</p>
      {removing ? <>
        <p>ลบรายการนี้และคืนยอดทั้งสองกระเป๋าหรือไม่</p>
        <button className="btn" onClick={() => setRemoving(false)}>ยกเลิก</button>
        <button className="btn danger" onClick={() => {
          if (commit({ ...data, entries: data.entries.filter(e => e.id !== entry.id) }, 'ลบรายการโอนแล้ว')) open(null)
        }}>ยืนยันการลบ</button>
      </> : <>
        <button className="btn primary" onClick={() => open({ type:'transfer', from:entry.toWallet, to:entry.wallet, preset:entry.amount })}>
          <ArrowRightLeft/>โอนกลับ
        </button>
        <button className="link negative" onClick={() => setRemoving(true)}><Trash2 size={16}/>ลบรายการโอน</button>
      </>}
    </div>
  )
}
