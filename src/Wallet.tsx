import { useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { cash, incoming, isSavingsEntry, kinds, money, thaiDate, walletBooks, type Entry } from './model'
import { useApp } from './shared'
import { WalletDeck } from './WalletDeck'
import { celebrate, effect } from './feedback'
import { PiggyDeposit } from './PiggyDeposit'
import { PiggyWithdrawal } from './PiggyWithdrawal'

export function Wallet({ draft, posted }: { draft: Entry; posted: boolean }) {
  const { data, commit, masked, open } = useApp()
  const books = walletBooks(data)
  const [selected, choose] = useState(draft.wallet ?? data.mainWallet ?? cash)
  const [flying, setFlying] = useState(false)
  const saved = useRef(false)
  const wallet = books.find(w => w.name === selected) ?? books[0]
  const choices = books.map(w => w.name)
  const index = choices.indexOf(wallet.name)
  const transfer = isSavingsEntry(draft.kind)
  const locked = flying || posted
  const after = posted ? wallet.balance : wallet.balance + (incoming(draft.kind) ? draft.amount : -draft.amount)
  function step(delta: number) {
    if (flying || saved.current) return
    effect('tick')
    choose(choices[(index + delta + choices.length) % choices.length])
  }
  function record() {
    if (saved.current) return false
    const entry = { ...draft, wallet: wallet.name }
    const message = 'บันทึก' + kinds[draft.kind] + 'แล้ว · ' + wallet.name
    if (!commit({ ...data, entries: [entry, ...data.entries] }, transfer ? '' : message)) return false
    saved.current = true
    // Savings animations run in the dialog, only after a successful commit.
    if (!transfer) {
      open(null)
      celebrate()
    }
    return true
  }
  const picker = (
    <div className="wallet-picker">
      <div className="wallet-controls">
        <button className="icon switch-wallet" aria-label="กระเป๋าก่อนหน้า" onClick={() => step(-1)}
          disabled={locked || choices.length < 2}><ChevronLeft /></button>
        <label className="bank-select">
          <select aria-label="เลือกกระเป๋า" value={wallet.name} disabled={locked} onChange={e => choose(e.target.value)}>
            {choices.map(name => <option key={name}>{name}</option>)}
          </select>
          <span aria-hidden="true">{wallet.name} <ChevronDown size={17} /></span>
        </label>
        <button className="icon switch-wallet" aria-label="กระเป๋าถัดไป" onClick={() => step(1)}
          disabled={locked || choices.length < 2}><ChevronRight /></button>
      </div>
      {!transfer && choices.length > 1 && <small>ปัดซ้ายหรือขวาเพื่อเปลี่ยนกระเป๋า</small>}
    </div>
  )
  if (draft.kind === 'withdraw') {
    return (
      <PiggyWithdrawal draft={draft} posted={posted} after={after} onDrop={record}
        wallet={wallet} lockWallet={setFlying}>
        {picker}
      </PiggyWithdrawal>
    )
  }
  if (draft.kind === 'save') {
    return (
      <PiggyDeposit draft={draft} posted={posted} after={after} onDrop={record}>
        {picker}
      </PiggyDeposit>
    )
  }
  return (
    <div className="wallet-panel">
      <div className="wallet-choice" data-flying={flying || undefined} style={{ '--wallet-color': wallet.color } as CSSProperties}>
        <div className="draft-summary">
          <small>{kinds[draft.kind]} · {thaiDate(draft.date)}</small>
          <strong data-long={draft.amount >= 100000000 || undefined}>{money(draft.amount, true)}</strong>
          <b>{draft.title}</b>
        </div>
        <WalletDeck choices={choices} bank={wallet.name} palette={new Map(books.map(w => [w.name,w.color]))}
          step={step} onDrop={record} flying={flying} setFlying={setFlying} />
        {picker}
        <div className="wallet-info">
          <small className={after < 0 ? 'negative' : ''}>หลังบันทึกจะเหลือ {masked ? '••••' : money(after, true)}</small>
          <button className="btn primary record-now" type="button" disabled={flying} onClick={record}>บันทึก{ kinds[draft.kind] }</button>
        </div>
      </div>
    </div>
  )
}
