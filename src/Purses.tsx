import { useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowRightLeft, Check, ChevronRight, Pencil, Plus, Star, Trash2, WalletCards } from 'lucide-react'
import { cash, inWallet, money, satang, summary, removePurse, updatePurse, walletBooks, walletPalette } from './model'
import { useApp, PageHead, PanelHead } from './shared'
import { WalletFace } from './WalletDeck'
import { EntryRows } from './Finance'
import { celebrate, SoundButton } from './feedback'

function Face({ name, color }: { name: string; color: string }) {
  return <div className="picked-wallet purse-face" style={{ '--leather': color } as CSSProperties}><WalletFace name={name} /></div>
}

export function PocketSettings() {
  const { data, go } = useApp()
  return (
    <section className="panel padded pocket-settings">
      <button className="spread pocket-open" onClick={() => go('wallets')}>
        <WalletCards /><span><b>ตั้งค่ากระเป๋า</b><small>กระเป๋าหลัก · {data.mainWallet ?? cash}</small></span><ChevronRight />
      </button>
      <div className="spread"><b>เสียงเอฟเฟกต์</b><SoundButton /></div>
    </section>
  )
}

export function Purses() {
  const { data, open, commit, masked, today } = useApp()
  const main = data.mainWallet ?? cash
  const books = walletBooks(data)
  const [selected, select] = useState(main)
  const current = books.find(w => w.name === selected) ?? books.find(w => w.name === main) ?? books[0]
  const shown = (n: number) => masked ? '••••' : money(n, true)
  const history = data.entries.filter(e => inWallet(e, current.name))
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <PageHead page="wallets" action={['เพิ่มกระเป๋า', () => open({ type: 'purse' })]} />
      <div className="book-total"><span>ใช้ได้ทุกกระเป๋า</span><strong>{shown(summary(data, today).available)}</strong></div>
      <section className="book-list" aria-label="กระเป๋าทั้งหมด">
        {books.map(w => (
          <article key={w.name} data-active={current.name === w.name} style={{ '--tone': w.color } as CSSProperties}>
            <button type="button" aria-pressed={current.name === w.name} onClick={() => select(w.name)}>
              <Face name={w.name} color={w.color} />
              <span><b>{w.name}</b><strong>{shown(w.balance)}</strong></span>
            </button>
            <button className="icon main-purse" aria-label={'ตั้งเป็นกระเป๋าหลัก ' + w.name}
              aria-pressed={main === w.name} onClick={() => {
                if (main !== w.name && commit({ ...data, mainWallet: w.name }, 'ตั้งกระเป๋าหลักแล้ว')) select(w.name)
              }}><Star fill={main === w.name ? 'currentColor' : 'none'} size={18} /></button>
            <button className="icon" aria-label={'แก้ไขกระเป๋า ' + w.name} onClick={() => {
              select(w.name)
              open({ type: 'purse', original: w.name })
            }}><Pencil size={17} /></button>
          </article>
        ))}
      </section>
      <button className="btn primary move-from-purse" onClick={() => open({ type:'transfer', from:current.name })}>
        <ArrowRightLeft /> โอนระหว่างกระเป๋า
      </button>
      <small className="purse-help">แตะดาวเพื่อใช้เป็นกระเป๋าหลัก · แตะกระเป๋าเพื่อดูประวัติ</small>
      <section className="panel purse-history">
        <PanelHead icon="list" title={current.name}>
          <button className="link" onClick={() => open({ type: 'entry', wallet: current.name })}><Plus size={17} /> จดรายการ</button>
        </PanelHead>
        <EntryRows rows={history} wallet={current.name} />
      </section>
    </>
  )
}

export function PurseForm({ original }: { original?: string }) {
  const { data, open, commit } = useApp()
  const books = walletBooks(data)
  const book = books.find(w => w.name === original)
  const [name, setName] = useState(original ?? '')
  const [color, setColor] = useState(book?.color ?? walletPalette[books.length % walletPalette.length])
  const [primary, setPrimary] = useState(original === (data.mainWallet ?? cash))
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const opening = satang(String(new FormData(event.currentTarget).get('opening')))
    try {
      const next = updatePurse(data, original, { name, color, opening }, primary)
      if (commit(next, original ? 'แก้ไขกระเป๋าแล้ว' : 'เพิ่มกระเป๋าแล้ว')) {
        open(null)
        celebrate()
      }
    } catch (err) { setError((err as Error).message) }
  }
  return (
    <form className="fields purse-form" onSubmit={submit}>
      <div key={color} className="purse-stage"><Face color={color} name={name || 'ALYA Money'} /></div>
      <div className="purse-swatches" role="group" aria-label="สีกระเป๋า">
        {walletPalette.map((value, i) => (
          <button key={value} type="button" aria-pressed={color === value} style={{ backgroundColor: value }}
            aria-label={'สี' + ['น้ำเงิน','เขียว','ม่วง','ส้ม','ชมพู','เทา','ทอง'][i]} onClick={() => setColor(value)}>
            {color === value && <Check size={18} />}
          </button>
        ))}
      </div>
      <label>ชื่อกระเป๋า
        <input name="wallet-name" required maxLength={30} value={name} readOnly={original === cash}
          placeholder="เช่น เงินเที่ยว บัญชีเงินเดือน" onChange={e => { setName(e.target.value); setError('') }} />
      </label>
      <label>ยอดตั้งต้น (บาท)
        <input type="number" required min="-999999999.99" max="999999999.99" inputMode="decimal" name="opening"
          step=".01" defaultValue={(book?.opening ?? 0)/100} />
      </label>
      <small>ยอดตั้งต้นจะรวมในเงินที่ใช้ได้ทันที โดยไม่เพิ่มรายรับในรายงาน</small>
      <label className="make-primary"><input type="checkbox" checked={primary} onChange={e => setPrimary(e.target.checked)} /> ใช้เป็นกระเป๋าหลัก</label>
      {error && <small role="alert" className="negative">{error}</small>}
      <button className="btn primary" disabled={deleting}>บันทึกกระเป๋า</button>
      {book && original !== cash && (
        book.count || book.balance ? <small>ลบได้เฉพาะกระเป๋าที่ยอดเป็นศูนย์และไม่มีประวัติ</small>
        : deleting ? <div className="actions">
          <button className="btn" type="button" onClick={() => setDeleting(false)}>ยกเลิก</button>
          <button className="btn danger" type="button" onClick={() => {
            if (commit(removePurse(data, book.name), 'ลบกระเป๋าแล้ว')) open(null)
          }}>ยืนยันการลบ</button>
        </div>
        : <button className="link negative" type="button" onClick={() => setDeleting(true)}><Trash2 size={16} /> ลบกระเป๋า</button>
      )}
    </form>
  )
}
