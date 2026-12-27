import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  PenLine,
  Tags,
  Target,
  ArrowRight,
  ChevronRight,
  Search,
  Trash2,
  WalletCards,
  X,
} from 'lucide-react'
import {
  byMonth,
  cash,
  walletBooks,
  byTime,
  expenses,
  incomes,
  isSavingsEntry,
  entryKinds,
  kinds,
  money,
  satang,
  savings,
  spent,
  taskTags,
  thaiDate,
  uid,
  upsert,
  type Budget,
  type Data,
  type Entry,
  type Kind,
  type Task,
} from './model'
import { saveImage } from './device'
import { Wallet } from './Wallet'
import { WalletTransfer, TransferDetails } from './WalletTransfer'
import { PurseForm } from './Purses'
import { celebrate } from './feedback'
import { validate } from './store'
import { commitWithImages, readSlip } from './receipts'
import { Art, Empty, pages, useApp, type ArtName, type Modal, type Page } from './shared'

type Editor = Extract<Modal, { value?: unknown }>
const nouns = {
  entry: 'รายการ',
  task: 'งาน',
  goal: 'เป้าหมาย',
  budget: 'งบประมาณ',
  habit: 'นิสัย',
  note: 'บันทึก',
}
const lists = {
  entry: 'entries',
  task: 'tasks',
  goal: 'goals',
  budget: 'budgets',
  habit: 'habits',
  note: 'notes',
} as const
const titles = {
  search: 'ค้นหา',
  alerts: 'การแจ้งเตือน',
  import: 'กู้คืนข้อมูล',
}

function Frame({
  title,
  children,
  screen,
  back,
}: {
  title: string
  children: ReactNode
  screen: string
  back?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { open } = useApp()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    if (screen !== 'entry') el.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      data-screen={screen}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (back) back()
        else open(null)
      }}
      aria-labelledby="dialog-title"
    >
      <div className="dialog-content">
        <header className="spread">
          {back && (
            <button
              className="icon back-edit"
              onClick={back}
              aria-label={screen === 'confirm' ? 'กลับไปเลือกกระเป๋า' : 'กลับไปแก้ไขรายการ'}
            >
              <ChevronLeft />
            </button>
          )}
          <h2 id="dialog-title">{title}</h2>
          <button className="icon" aria-label="ปิด" onClick={() => open(null)}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
function Amount({
  label = 'จำนวนเงิน (บาท)',
  value,
  locked = false,
}: {
  label?: string
  value?: number
  locked?: boolean
}) {
  function lengthClass(length: number) {
    return length > 9 ? 'longest' : length > 7 ? 'long' : undefined
  }
  return (
    <label>
      {label}
      <input
        type="number"
        step=".01"
        max="999999999.99"
        min=".01"
        inputMode="decimal"
        name="amount"
        data-long={value && lengthClass(String(value / 100).length)}
        onInput={(e) => {
          const input = e.currentTarget
          input.setCustomValidity('')
          const size = lengthClass(input.value.length)
          if (size) input.dataset.long = size
          else delete input.dataset.long
        }}
        readOnly={locked}
        placeholder="0.00"
        required
        defaultValue={value === undefined ? '' : locked ? (value / 100).toFixed(2) : value / 100}
      />
    </label>
  )
}
function SlipView({ entry }: { entry: NonNullable<Extract<Modal, { type: 'entry' }>['value']> }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  const slip = entry.receipt!
  useEffect(() => {
    let current = true
    readSlip(slip.id)
      .then((image) => {
        if (current) setUrl(image)
      })
      .catch(() => setError(true))
    return () => {
      current = false
    }
  }, [slip.id])
  return (
    <details className="slip-view">
      <summary>
        ดูสลิป · {slip.bank} · {slip.payee}
      </summary>
      {error ? (
        <p className="negative">ไม่พบสลิปในเครื่อง</p>
      ) : (
        url && (
          <>
            <img src={url} alt="สลิปที่แนบ" />
            <a
              className="link"
              href={url}
              onClick={(e) => saveImage(e, url, 'jpeg')}
              download={'slip-' + entry.date + '.jpg'}
            >
              ดาวน์โหลดสลิป
            </a>
          </>
        )
      )}
    </details>
  )
}
function ChooseWallet() {
  return (
    <footer className="entry-confirm">
      <button type="submit" className="btn primary choose-wallet">
        <WalletCards />
        เลือกกระเป๋า
        <ArrowRight />
      </button>
    </footer>
  )
}

function EditorForm({ modal: m, advance }: { modal: Editor; advance: (value: Entry) => void }) {
  const { data, open, today, commit, masked } = useApp()
  const [deleting, setDeleting] = useState(false)
  const [kind, setKind] = useState<Kind>(
    m.type === 'entry' ? (m.value?.kind ?? m.kind ?? 'expense') : 'expense',
  )
  const [goalId, setGoalId] = useState(
    m.type === 'entry'
      ? ((m.value && isSavingsEntry(m.value.kind) ? m.value.category : m.goalId) ?? data.goals[0]?.id)
      : '',
  )
  const transfer = m.type === 'entry' && isSavingsEntry(kind)
  const newEntry = m.type === 'entry' && !m.value
  const noun = nouns[m.type]
  function submit(evt: FormEvent<HTMLFormElement>) {
    evt.preventDefault()
    save(evt.currentTarget)
  }
  function save(element: HTMLFormElement) {
    if (!element.reportValidity()) return
    const form = new FormData(element)
    const get = (key: string) => String(form.get(key) ?? '').trim()
    const id = m.value?.id ?? uid()
    const date = get('date'),
      amount = satang(get('amount'))
    let title = get('title')
    if (transfer && !title)
      title = (kinds[kind] + ' · ' + data.goals.find((g) => g.id === goalId)?.title).slice(0, 100)
    if (newEntry && !title) title = get('category')
    if (m.type !== 'budget' && !title) {
      const input = element.elements.namedItem('title') as HTMLInputElement
      input.setCustomValidity('กรุณากรอกชื่อ' + noun)
      input.reportValidity()
      return
    }
    const next = { ...data }
    switch (m.type) {
      case 'entry':
        if (newEntry) {
          advance({ id, title, date, kind, amount, category: get('category'), wallet: m.wallet })
          return
        }
        next.entries = upsert(data.entries, {
          wallet: get('wallet') || m.value?.wallet,
          id,
          title,
          date,
          kind,
          amount,
          category: get('category'),
          receipt: m.value?.receipt,
        })
        break
      case 'task':
        next.tasks = upsert(data.tasks, {
          id,
          title,
          date,
          time: get('time'),
          tag: get('tag') as Task['tag'],
          done: m.value?.done ?? false,
        })
        break
      case 'budget':
        next.budgets = upsert(data.budgets, {
          id,
          category: get('category') as Budget['category'],
          limit: amount,
        })
        break
      case 'goal':
        next.goals = upsert(data.goals, { id, title, target: amount, deadline: get('deadline') || undefined })
        break
      case 'habit':
        next.habits = upsert(data.habits, { id, title, days: m.value?.days ?? [] })
        break
      case 'note':
        next.notes = upsert(data.notes, { id, title, date, body: get('body') })
        break
    }
    if (commit(next, 'บันทึก' + noun + 'แล้ว')) {
      open(null)
      if (m.type === 'goal') celebrate(true)
    }
  }
  function remove() {
    const list = lists[m.type]
    const next = { ...data, [list]: data[list].filter((x) => x.id !== m.value?.id) }
    if (commit(next, 'ลบ' + noun + 'แล้ว')) open(null)
  }
  const day =
    m.type === 'entry' || m.type === 'task' || m.type === 'note'
      ? (m.value?.date ?? m.day ?? today)
      : undefined
  const [entryDate, setEntryDate] = useState(day)
  const goalRequired = transfer && !data.goals.length
  const goal = transfer && data.goals.find(g => g.id === goalId)
  const balance = goal ? savings(data.entries, goal.id) : 0
  const remaining = goal ? goal.target - balance : 0
  const defaultCategory = m.type === 'entry' && kind === m.value?.kind ? m.value.category : undefined
  return (
    <form onSubmit={submit} className={newEntry ? 'fields new-entry' : 'fields'}>
      {m.type === 'entry' && m.value?.receipt && <SlipView entry={m.value} />}
      {m.type === 'entry' && !m.value?.receipt && (
        <div className="tabs entry-tabs">
          <span
            aria-hidden="true"
            className="selected-kind"
            style={{
              transform: 'translateX(calc((100% + 3px) * ' + Object.keys(entryKinds).indexOf(kind) + '))',
            }}
          />
          {(Object.keys(entryKinds) as Kind[]).map((k) => (
            <button type="button" aria-pressed={kind === k} key={k} onClick={() => setKind(k)}>
              {kinds[k]}
            </button>
          ))}
        </div>
      )}
      {goalRequired ? (
        <div className="hint">
          สร้างเป้าหมายก่อนฝากหรือถอนเงินออม
          <button className="link" type="button" onClick={() => open({ type: 'goal' })}>
            เพิ่มเป้าหมาย <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          {m.type === 'entry' && (
            <div className="entry-amount">
              <Amount value={m.value?.amount ?? m.preset} />
              {newEntry && <div className="quick-sum" aria-label="เพิ่มจำนวนเงิน">
                {[50, 100, 500, 1000, 0].map(increment => (
                  <button key={increment} type="button" onClick={event => {
                    const input = event.currentTarget.form?.elements.namedItem('amount') as HTMLInputElement
                    const current = input.valueAsNumber
                    input.value = increment ? String((Math.max(0, satang(String(current || 0))) + increment * 100) / 100) : ''
                    input.dispatchEvent(new Event('input', { bubbles: true }))
                  }}>{increment ? '+' + increment.toLocaleString('en-US') : 'ล้าง'}</button>
                ))}
              </div>}
            </div>
          )}
          {m.type !== 'budget' && (
            <label>
              {newEntry && <PenLine aria-hidden />}
              {m.type === 'note' ? 'หัวข้อ' : 'ชื่อ' + noun}
              {(transfer || newEntry) && ' (ไม่บังคับ)'}
              <input
                data-focus
                name="title"
                onInput={(e) => e.currentTarget.setCustomValidity('')}
                placeholder={transfer ? 'ใช้ชื่อเป้าหมายอัตโนมัติ' : newEntry ? 'เว้นว่างเพื่อใช้ชื่อหมวดหมู่' : 'กรอกชื่อ' + noun}
                required={!transfer && !newEntry}
                maxLength={100}
                defaultValue={m.value?.title}
              />
            </label>
          )}
          {m.type === 'entry' && (
            <>
              {transfer ? (
                <>
                  <label>
                    {newEntry && <Target aria-hidden />}
                    เป้าหมายการออม
                    <select name="category" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                      {data.goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="goal-balance">
                    <small>ออมแล้ว {masked ? '••••' : money(balance)}</small>
                    {newEntry && kind === 'save' && remaining > 0 && !masked && (
                      <button type="button" className="link" onClick={event => {
                        const input = event.currentTarget.form!.elements.namedItem('amount') as HTMLInputElement
                        input.value = String(remaining / 100)
                        input.dispatchEvent(new Event('input', { bubbles: true }))
                      }}>เติมให้ครบ {money(remaining)} <Target size={15} /></button>
                    )}
                  </div>
                </>
              ) : (
                <label>
                  {newEntry && <Tags aria-hidden />}
                  หมวดหมู่
                  <select name="category" key={kind} defaultValue={defaultCategory}>
                    {(kind === 'income' ? incomes : expenses).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          {m.type === 'entry' && m.value && !m.value.receipt && (
            <label>กระเป๋า
              <select name="wallet" defaultValue={m.value.wallet ?? cash}>
                {walletBooks(data).map(w => <option key={w.name}>{w.name}</option>)}
              </select>
            </label>
          )}
          {day && (
            <label>
              {newEntry && <CalendarDays aria-hidden />}
              วันที่
              {newEntry && entryDate && (
                <span className="entry-date" aria-hidden>
                  {thaiDate(entryDate, { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              )}
              <input
                type="date"
                name="date"
                onChange={(e) => setEntryDate(e.target.value)}
                min="1900-01-01"
                max={m.type === 'entry' ? today : '9999-12-31'}
                defaultValue={day}
                required
              />
            </label>
          )}
          {m.type === 'task' && (
            <div className="field-row">
              <label>
                เวลา (ไม่บังคับ)
                <input type="time" name="time" defaultValue={m.value?.time} />
              </label>
              <label>
                หมวดงาน
                <select name="tag" defaultValue={m.value?.tag}>
                  {taskTags.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {m.type === 'budget' && (
            <>
              <label>
                หมวดหมู่
                <select data-focus name="category" required defaultValue={m.value?.category}>
                  {expenses
                    .filter((c) => !data.budgets.some((b) => b.category === c && b.id !== m.value?.id))
                    .map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                </select>
              </label>
              {!m.value && data.budgets.length === expenses.length && (
                <small>ตั้งงบครบทุกหมวดแล้ว เลือกแก้ไขจากงบเดิมได้เลย</small>
              )}
              <Amount label="วงเงินต่อเดือน (บาท)" value={m.value?.limit} />
            </>
          )}
          {m.type === 'goal' && <>
            <Amount label="ยอดเป้าหมาย (บาท)" value={m.value?.target} />
            <label>อยากออมครบวันที่ (ไม่บังคับ)
              <input name="deadline" type="date" max="9999-12-31" defaultValue={m.value?.deadline} />
            </label>
            <small>ใส่วันที่เพื่อดูว่าควรเก็บวันละเท่าไหร่</small>
          </>}
          {m.type === 'note' && (
            <label>
              ข้อความ
              <textarea
                name="body"
                rows={6}
                maxLength={5000}
                defaultValue={m.value?.body}
                placeholder="วันนี้เป็นอย่างไรบ้าง"
              />
            </label>
          )}
        </>
      )}
      {deleting ? (
        <div className="confirm">
          <p>ลบ{noun}นี้ถาวรหรือไม่</p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setDeleting(false)}>
              ยกเลิก
            </button>
            <button type="button" className="btn danger" onClick={remove}>
              ยืนยันการลบ
            </button>
          </div>
        </div>
      ) : newEntry && !goalRequired ? (
        <ChooseWallet />
      ) : (
        <footer className="actions">
          {m.value && (
            <button
              type="button"
              className="icon remove"
              aria-label={'ลบ' + noun}
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
            </button>
          )}
          <button className="btn" type="button" onClick={() => open(null)}>
            ยกเลิก
          </button>
          {!goalRequired && (
            <button type="submit" className="btn primary">
              บันทึก
            </button>
          )}
        </footer>
      )}
    </form>
  )
}

type Result = { title: string; info: string; icon: ArtName; modal?: Modal; page?: Page }
export function alerts(data: Data, today: string): Result[] {
  const month = byMonth(data.entries, today)
  const results: Result[] = data.tasks
    .filter((t) => !t.done && t.date <= today)
    .sort(byTime)
    .map((value) => ({
      title: value.title,
      info: (value.date === today ? 'วันนี้' : 'เกินกำหนด · ' + thaiDate(value.date)) + ' ' + value.time,
      icon: 'clock',
      modal: { type: 'task', value },
    }))
  for (const b of data.budgets) {
    const ratio = spent(month, b.category) / b.limit
    if (ratio >= 0.8)
      results.push({
        title: b.category,
        info: 'ใช้งบเดือนนี้ไปแล้ว ' + Math.round(ratio * 100) + '%',
        icon: 'pie',
        page: 'budgets',
      })
  }
  return results
}
function Find({ search }: { search: boolean }) {
  const { data, today, go, open, masked } = useApp()
  const [text, setText] = useState('')
  const results: Result[] = search ? [] : alerts(data, today)
  if (search) {
    const q = text.toLowerCase().trim()
    const add = (r: Result) => {
      if ((r.title + ' ' + r.info).toLowerCase().includes(q)) results.push(r)
    }
    for (const page of Object.keys(pages) as Page[])
      add({ title: pages[page][0], info: 'หน้า', icon: pages[page][1], page })
    if (q) {
      for (const value of data.entries)
        add({
          title: value.title,
          info:
            (value.kind === 'transfer' ? value.wallet + ' → ' + value.toWallet
              : isSavingsEntry(value.kind) ? kinds[value.kind] : value.category) +
            ' · ' +
            thaiDate(value.date) +
            (masked ? '' : ' · ' + money(value.amount)),
          icon: 'wallet',
          modal: { type: 'entry', value },
        })
      for (const value of data.tasks)
        add({
          title: value.title,
          info: 'งาน · ' + thaiDate(value.date),
          icon: 'list',
          modal: { type: 'task', value },
        })
      for (const value of data.notes)
        add({
          title: value.title,
          info: value.body || 'บันทึก',
          icon: 'note',
          modal: { type: 'note', value },
        })
      for (const value of data.habits)
        add({ title: value.title, info: 'นิสัย', icon: 'star', modal: { type: 'habit', value } })
      for (const value of data.goals)
        add({ title: value.title, info: 'เป้าหมาย', icon: 'pig', modal: { type: 'goal', value } })
    }
  }
  return (
    <>
      {search && (
        <label className="inline-search">
          <Search size={18} />
          <input
            data-focus
            type="search"
            placeholder="ค้นหารายการ งาน บันทึก..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      )}
      <div className="results">
        {!results.length && <Empty>{search ? 'ไม่พบข้อมูลที่ตรงกัน' : 'ไม่มีงานค้างหรืองบที่ใกล้หมด'}</Empty>}
        {results.map((r, i) => (
          <button key={i} onClick={() => (r.page ? go(r.page) : r.modal && open(r.modal))}>
            <Art name={r.icon} />
            <span className="row-title">
              <b>{r.title}</b>
              <small>{r.info}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </>
  )
}

export function Dialogs({ modal: m, warning }: { modal: Modal; warning: string }) {
  const { data, open, commit } = useApp()
  const [draft, setDraft] = useState<Entry>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  function advance(entry: Entry) {
    try {
      validate({ ...data, entries: [entry, ...data.entries] })
      setError('')
      setDraft(entry)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  if (m.type === 'transfer') return (
    <Frame title={kinds.transfer} screen="transfer">
      <WalletTransfer initial={m} />
      {warning && <p className="negative" role="alert">{warning}</p>}
    </Frame>
  )
  if (m.type === 'entry' && m.value?.kind === 'transfer') return (
    <Frame title="รายละเอียดการโอน" screen="basic">
      <TransferDetails entry={m.value} />
      {warning && <p className="negative" role="alert">{warning}</p>}
    </Frame>
  )
  const piggy = draft && isSavingsEntry(draft.kind)
  const posted = !!piggy && data.entries.some(e => e.id === draft.id)
  let content: ReactNode
  if (m.type === 'purse') content = <PurseForm original={m.original} />
  else if (m.type === 'search' || m.type === 'alerts') content = <Find search={m.type === 'search'} />
  else if (m.type === 'import')
    content = (
      <>
        <p>
          กู้คืนข้อมูลของ {m.data.name} มีรายการเงิน {m.data.entries.length} รายการ และงาน{' '}
          {m.data.tasks.length} งาน
        </p>
        <p className="negative">ข้อมูลเดิมและสลิปในเครื่องจะถูกแทนที่ทั้งหมด</p>
        <div className="actions">
          <button className="btn" onClick={() => open(null)}>
            ยกเลิก
          </button>
          <button
            className="btn danger"
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              try {
                if (await commitWithImages(m.data, m.pictures, commit, 'กู้คืนข้อมูลแล้ว')) open(null)
              } catch {
                setError('กู้คืนรูปสลิปไม่ได้ กรุณาตรวจสอบพื้นที่ว่าง')
              } finally {
                setSaving(false)
              }
            }}
          >
            ยืนยันการกู้คืน
          </button>
        </div>
      </>
    )
  else
    content = (
      <>
        <div hidden={!!draft}>
          <EditorForm modal={m as Editor} advance={advance} />
        </div>
        {draft && <Wallet draft={draft} posted={posted} />}
      </>
    )
  const title = m.type === 'purse' ? (m.original ? 'แก้ไขกระเป๋า' : 'เพิ่มกระเป๋า')
    : m.type in titles
      ? titles[m.type as keyof typeof titles]
      : ((m as Editor).value ? 'แก้ไข' : 'เพิ่ม') + nouns[m.type as Editor['type']]
  return (
    <Frame
      title={draft?.kind === 'withdraw' ? 'ถอนเงินออม' : piggy ? 'หยอดกระปุก' : draft ? 'เลือกกระเป๋า' : title}
      screen={piggy ? 'piggy' : draft ? 'wallet' : m.type === 'entry' && !m.value ? 'entry' : 'basic'}
      back={draft && !posted ? () => { setDraft(undefined); setError('') } : undefined}
    >
      {content}
      {error && (
        <p role="alert" className="negative">
          {error}
        </p>
      )}
      {warning && (
        <p className="negative" role="alert">
          {warning}
        </p>
      )}
    </Frame>
  )
}
