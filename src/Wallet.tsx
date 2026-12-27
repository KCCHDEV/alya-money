import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ChevronDown,
  CircleAlert,
  Copy,
  Download,
  ImagePlus,
  Landmark,
  QrCode,
  Settings2,
  Share2,
} from 'lucide-react'
import { isTransfer, kinds, money, thaiDate, uid, type Entry } from './model'
import { read } from './store'
import {
  android,
  bankCapabilities,
  canShareText,
  handoffHint,
  handoffMessages,
  launch,
  paymentApps,
  saveImage,
  type Capabilities,
} from './device'
import { useApp } from './shared'
import { banks, methods, shortcutName, type Bank, type Method, type Payment } from './payment'
import { parsePromptPay, paymentQR, payeeLabel } from './promptpay'
import { renderQR, prepareSlip } from './qrMedia'
import { commitWithImages } from './receipts'

import { SwipeSave } from './Gestures'
import { WalletDeck, WalletFace, colors } from './WalletDeck'

const methodKey = android ? 'alya:android-transfer:v2' : 'alya:handoff',
  bankKey = 'alya:bank'
const directKey = (bank: Bank) => 'alya:open-qr:' + bank
function initialMethod(): Method {
  if (android) return read(methodKey) === 'album' ? 'album' : 'auto'
  const key = read(methodKey)
  return key && Object.hasOwn(methods, key) ? (key as Method) : 'auto'
}
function initialBank(): Bank {
  return banks.find((b) => b === read(bankKey)) ?? banks[0]
}
function BankOptions({ available, pending = false }: { available: Capabilities; pending?: boolean }) {
  const groups = [
    ['image', 'รับไฟล์รูปได้'],
    ['text', 'รับข้อความได้ · ทดลองส่งรหัส QR'],
    ['launch', 'เปิดแอปได้อย่างเดียว'],
    ['missing', 'ไม่พบแอปบนเครื่อง'],
  ] as const
  const option = (b: Bank) => (
    <option key={b} value={b}>
      {b}
    </option>
  )
  return (
    <>
      <option value="พร้อมเพย์" disabled hidden>
        {pending ? 'พร้อมเพย์' : 'เลือกแอป'}
      </option>
      {groups.map(([type, label]) => {
        const matches = banks.filter(
          (b) => available[b] === type || (type === 'image' && available[b] === 'both'),
        )
        return matches.length ? (
          <optgroup key={type} label={label} disabled={type === 'missing'}>
            {matches.map(option)}
          </optgroup>
        ) : null
      })}
      {banks.filter((b) => b !== 'พร้อมเพย์' && (!available[b] || available[b] === 'unknown')).map(option)}
    </>
  )
}

function MethodPicker({
  bank,
  method,
  choose,
  canView,
  canText,
  onlyLaunch,
  pending,
}: {
  bank: Bank
  method: Method
  choose: (method: Method) => void
  canView: boolean
  canText: boolean
  onlyLaunch: boolean
  pending: boolean
}) {
  if (android)
    return (
      <div className="method-picker">
        <label>
          {pending ? 'วิธีส่งให้แอปที่เลือก' : 'เมื่อเลื่อนยืนยัน'}
          <select value={method} onChange={(e) => choose(e.target.value as Method)}>
            <option value="auto">{onlyLaunch ? 'เปิดแอปอย่างเดียว' : 'ส่งรูป QR ให้แอปโดยตรง'}</option>
            {canText && <option value="text">ส่งข้อมูล QR เป็นข้อความ (ทดลอง)</option>}
            {canView && <option value="view">เปิดรูป QR ด้วยแอปนี้</option>}
            <option value="album">เปิดแอปแล้วเลือกรูปเอง</option>
          </select>
        </label>
        <p>
          {method === 'text'
            ? 'ส่งเฉพาะข้อมูลใน QR พร้อมยอดให้ ' +
              bank +
              ' ครั้งนี้เท่านั้น หากเปิดหน้าแชตหรือหน้าที่ไม่เกี่ยวข้อง ให้กดย้อนกลับ'
            : onlyLaunch
              ? canText
                ? 'แอปรับข้อความทั่วไปได้ แต่ยังไม่ทราบว่าจะเปิดหน้าจ่ายจากรหัส QR ได้หรือไม่'
                : 'การเปิดแอปอย่างเดียวจะไม่ส่งข้อมูลผู้รับหรือยอด'
              : canView
                ? bank + ' รับได้ทั้งการแชร์และการเปิดรูปโดยตรง ALYA จะจำวิธีที่เลือกสำหรับแอปนี้'
                : 'ถ้าแอปรับไฟล์รูปได้ ALYA จะส่ง QR พร้อมยอดโดยไม่เก็บลงอัลบั้ม แอปอาจไม่เปิดหน้าจ่ายจากรูป'}
        </p>
        <small>
          ตรวจชื่อผู้รับและยอดในแอปที่ใช้จ่ายทุกครั้ง
          {method === 'album' && ' รูปจะอยู่ในอัลบั้ม ALYA จนบันทึกสลิปหรือล้างรายการ'}
        </small>
      </div>
    )
  return (
    <div className="method-picker">
      <label>
        เมื่อเลื่อนยืนยัน
        <select value={method} onChange={(e) => choose(e.target.value as Method)}>
          {Object.entries(methods).map(([key, label]) => (
            <option value={key} key={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {method === 'shortcut' ? (
        <p>
          ตั้งค่าในแอปคำสั่งลัดครั้งแรก สร้างคำสั่งชื่อ <b>{shortcutName(bank)}</b> ให้สร้าง QR
          จากข้อมูลเข้าของคำสั่งลัด บันทึกรูปไปที่อัลบั้ม แล้วเปิดแอปธนาคารของคุณ เลือกรูป QR
          ในแอปเพื่อตรวจและจ่าย
        </p>
      ) : method === 'tasker' ? (
        <p>
          ต้องตั้ง Tasker Secondary App Opened ไว้ก่อน ให้เปิดแอปธนาคารตามค่า <b>%alya_bank</b> และใช้{' '}
          <b>%alya_qr</b> เป็นข้อความ QR หรือบันทึกรูปจากหน้านี้ ใช้คำสั่งเปิดแอปที่กำหนดเองเท่านั้น
        </p>
      ) : method === 'album' ? (
        <p>ดาวน์โหลดรูป QR ของผู้รับ แล้วเลือกรูปจากอัลบั้มในเมนูสแกนจ่ายของธนาคาร</p>
      ) : (
        <p>เลือกแอปธนาคารที่รับรูปได้จากเมนูแชร์ หรือบันทึกรูปแล้วเลือกจากอัลบั้มในแอปธนาคาร</p>
      )}
      <small>
        ชื่อธนาคารใช้บันทึกแหล่งจ่าย ในโหมดแชร์ให้เลือกแอปจากเมนูของเครื่อง การเปิดผ่านทางลัดส่งข้อมูล QR
        ไปยังทางลัดที่คุณตั้งไว้ ต้องตรวจและยืนยันการโอนในแอปธนาคาร
      </small>
    </div>
  )
}

type WalletName = NonNullable<Entry['wallet']>
export function Wallet({
  draft,
  qr,
  picked,
  pick,
}: {
  draft?: Entry
  qr: string
  picked?: WalletName
  pick: (wallet: WalletName) => void
}) {
  const { data, open, commit } = useApp()
  const [available, setAvailable] = useState<Capabilities>(() => (qr || !draft ? bankCapabilities() : {}))
  const [mode, setMode] = useState<Method>(() => (qr && android ? 'auto' : initialMethod()))
  const [textBank, setTextBank] = useState<Bank>()
  const [openImages, setOpenImages] = useState<Partial<Record<Bank, boolean>>>({})
  const [flying, setFlying] = useState(false)
  const [config, setConfig] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<WalletName>(() => (qr ? initialBank() : 'เงินสด'))
  const panel = useRef<HTMLDivElement>(null)
  const submitted = useRef(false)
  const pending = data.pending && (!draft || data.pending.id === draft.id) ? data.pending : undefined
  const payee = qr ? parsePromptPay(qr) : null
  const apps = paymentApps(available, selected === 'เงินสด' ? 'พร้อมเพย์' : selected)
  const choices: WalletName[] = qr ? apps.choices : ['เงินสด', ...banks.filter((b) => b !== 'พร้อมเพย์')]
  const bank = picked ?? (qr ? apps.selected : selected)
  const target = bank === 'เงินสด' ? 'พร้อมเพย์' : bank
  const active = pending?.bank ?? target
  const canView = available[active] === 'both' && !!android?.viewImage
  const canText = useMemo(
    () => !!available[active] && available[active] !== 'missing' && canShareText(active),
    [available, active],
  )
  const onlyLaunch = available[active] === 'launch' || available[active] === 'text'
  const method: Method =
    textBank === active
      ? 'text'
      : canView && mode === 'auto' && (openImages[active] ?? read(directKey(active)) === 'view')
        ? 'view'
        : mode
  const launchOnly = android && method === 'auto' && onlyLaunch
  const missing = !!qr && (available[target] === 'missing' || (method === 'text' && !canText))
  const noWebShare =
    !android &&
    method === 'auto' &&
    (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function')
  const verb = !qr
    ? 'บันทึก'
    : method === 'text'
      ? 'ส่งข้อความ QR'
      : launchOnly
        ? 'เปิดแอป'
        : noWebShare
          ? 'เตรียม QR'
          : method === 'album'
            ? 'เก็บรูป QR'
            : 'ส่ง QR'
  const hint =
    method === 'text' && !canText
      ? handoffMessages.textUnavailable
      : android
        ? handoffHint(target, method, available)
        : method === 'auto'
          ? noWebShare
            ? 'เครื่องนี้แชร์รูปไม่ได้ ใช้ปุ่มบันทึกรูปหลังยืนยัน'
            : 'เลือกแอปในเมนูแชร์ของเครื่อง'
          : method === 'view' || method === 'text'
            ? ''
            : methods[method]
  useEffect(() => {
    if (textBank && textBank !== active) setTextBank(undefined)
  }, [textBank, active])
  useEffect(() => {
    const dialog = panel.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    panel.current?.focus({ preventScroll: true })
  }, [pending?.id, picked])
  useEffect(() => {
    if (!android || (!qr && !pending)) return
    const refresh = () => setAvailable(bankCapabilities())
    function handle(event: Event) {
      setStatus(handoffMessages[(event as CustomEvent).detail] ?? '')
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('alya-handoff', handle)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('alya-handoff', handle)
    }
  }, [qr, pending?.id])
  function changeMethod(next: Method) {
    setTextBank(next === 'text' && canText ? active : undefined)
    if (next === 'text') return
    setMode(next === 'view' ? 'auto' : next)
    const rememberAction = canView && next !== 'album'
    if (rememberAction) setOpenImages((current) => ({ ...current, [active]: next === 'view' }))
    try {
      if (rememberAction) localStorage.setItem(directKey(active), next)
      localStorage.setItem(methodKey, next === 'view' ? 'auto' : next)
    } catch {
      setError('จำวิธีเปิดแอปไม่ได้')
    }
  }
  function choose(choice: WalletName) {
    setSelected(choice)
    setStatus('')
    setError('')
  }
  function step(offset: number) {
    choose(choices[(choices.indexOf(bank) + offset + choices.length) % choices.length])
  }
  function pickWallet() {
    if (!draft || pending || picked) return false
    choose(bank)
    setConfig(false)
    pick(bank)
    return true
  }
  function confirmTransaction() {
    if (!draft || !picked || pending || missing || submitted.current) return
    setError('')
    if (!qr) {
      const saved = commit(
        { ...data, entries: [{ ...draft, wallet: bank }, ...data.entries] },
        'บันทึก' + kinds[draft.kind] + ' ' + money(draft.amount, true) + ' · ' + bank + ' แล้ว',
      )
      if (saved) {
        submitted.current = true
        open(null)
      }
      return
    }
    if (data.pending) {
      setError('มีรายการรอแนบสลิป กรุณาเปิดรายการเดิมก่อน')
      return
    }
    if (target === 'พร้อมเพย์' || draft.kind !== 'expense') return
    try {
      const payload = paymentQR(qr, draft.amount)
      const image = method === 'text' ? undefined : renderQR(payload)
      const payment: Payment = { ...draft, payload, bank: target }
      if (!commit({ ...data, pending: payment }, '')) return
      submitted.current = true
      try {
        localStorage.setItem(bankKey, target)
      } catch {}
      setConfig(false)
      launch(payment, method, image, setStatus)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const settings = config && (
    <MethodPicker
      bank={active}
      method={method}
      choose={changeMethod}
      canView={canView}
      canText={canText || method === 'text'}
      onlyLaunch={onlyLaunch}
      pending={!!pending}
    />
  )
  return (
    <div className="wallet-panel" ref={panel} tabIndex={-1}>
      {pending ? (
        <>
          <button className="bank-settings" onClick={() => setConfig(!config)} aria-expanded={config}>
            <Settings2 size={16} />
            วิธีส่ง QR
          </button>
          {settings}
          <Pending
            key={pending.id}
            payment={pending}
            available={available}
            method={method}
            status={status}
            report={setStatus}
            onFinish={() => open(null)}
          />
        </>
      ) : draft && picked ? (
        <div className="wallet-confirm" style={{ '--leather': colors[picked] } as React.CSSProperties}>
          <div className="confirm-summary">
            <div className="picked-wallet">
              <WalletFace name={picked} />
            </div>
            <b>{picked}</b>
            <strong data-long={draft.amount >= 100000000 || undefined}>{money(draft.amount, true)}</strong>
          </div>
          <dl className="confirm-rows">
            <div>
              <dt>{kinds[draft.kind]}</dt>
              <dd>{draft.title}</dd>
            </div>
            {payee && (
              <div>
                <dt>{payee.type === 'bill' ? 'ผู้รับบิล' : 'พร้อมเพย์'}</dt>
                <dd>{payee.number}</dd>
              </div>
            )}
            <div>
              <dt>{isTransfer(draft.kind) ? 'เป้าหมาย' : 'หมวดหมู่'}</dt>
              <dd>
                {isTransfer(draft.kind)
                  ? data.goals.find((g) => g.id === draft.category)?.title
                  : draft.category}
              </dd>
            </div>
            <div>
              <dt>วันที่</dt>
              <dd>{thaiDate(draft.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
            </div>
          </dl>
          <div className="confirm-action">
            {payee ? (
              <>
                <small className={launchOnly || missing ? 'handoff-limited' : 'handoff-hint'}>{hint}</small>
                {launchOnly && payee.type !== 'bill' && navigator.clipboard && (
                  <CopyRecipient number={payee.number} report={setStatus} />
                )}
                <small role="status">{status || 'ตรวจชื่อผู้รับและยืนยันการโอนในแอปที่ใช้จ่าย'}</small>
              </>
            ) : (
              <small>บันทึกใน ALYA เท่านั้น ไม่มีการโอนเงิน</small>
            )}
            <SwipeSave
              label={'ลากยืนยันเพื่อ' + verb}
              action={verb}
              onSave={confirmTransaction}
              disabled={missing}
            />
          </div>
        </div>
      ) : draft ? (
        <div
          className="wallet-choice"
          data-flying={flying || undefined}
          style={{ '--wallet-color': colors[bank] } as React.CSSProperties}
        >
          <div className="draft-summary">
            <small>
              {payee ? 'สแกนจ่าย' : kinds[draft.kind]} · {thaiDate(draft.date)}
            </small>
            <strong data-long={draft.amount >= 100000000 || undefined}>{money(draft.amount, true)}</strong>
            <b>{draft.title}</b>
          </div>
          <WalletDeck
            choices={choices}
            bank={bank}
            step={step}
            onDrop={pickWallet}
            flying={flying}
            setFlying={setFlying}
          />
          <div className="wallet-picker">
            <div className="wallet-controls">
              <button
                className="icon switch-wallet"
                aria-label="กระเป๋าก่อนหน้า"
                onClick={() => step(-1)}
                disabled={flying || choices.length < 2}
              >
                <ChevronLeft />
              </button>
              <label className="bank-select">
                <select
                  aria-label="เลือกกระเป๋า"
                  value={bank}
                  disabled={flying}
                  onChange={(e) => choose(e.target.value as WalletName)}
                >
                  {qr ? (
                    <BankOptions available={available} pending />
                  ) : (
                    choices.map((b) => <option key={b}>{b}</option>)
                  )}
                </select>
                <span aria-hidden="true">
                  {bank} <ChevronDown size={17} />
                </span>
              </label>
              <button
                className="icon switch-wallet"
                aria-label="กระเป๋าถัดไป"
                onClick={() => step(1)}
                disabled={flying || choices.length < 2}
              >
                <ChevronRight />
              </button>
            </div>
            {choices.length > 1 && (
              <>
                <div className="wallet-dots" aria-hidden="true">
                  {choices.map((b) => (
                    <i key={b} className={b === bank ? 'active' : ''} />
                  ))}
                </div>
                <small>ปัดซ้ายหรือขวาเพื่อเปลี่ยนกระเป๋า</small>
              </>
            )}
          </div>
          <div className="wallet-info">
            {payee ? (
              <>
                <div className="draft-qr">
                  <span>
                    <QrCode size={18} />
                    {payee.number}
                  </span>
                  <button
                    type="button"
                    disabled={flying}
                    className="bank-settings"
                    onClick={() => setConfig(!config)}
                    aria-expanded={config}
                  >
                    <Settings2 size={17} />
                    วิธีส่ง QR
                  </button>
                </div>
                <small role="status" className={launchOnly ? 'handoff-limited' : 'handoff-hint'}>
                  {hint}
                </small>
              </>
            ) : (
              <small>บันทึกใน ALYA เท่านั้น ไม่มีการโอนเงิน</small>
            )}
            {settings}
          </div>
        </div>
      ) : null}
      {error && (
        <div className="wallet-error" role="alert">
          <CircleAlert size={18} />
          {error}
        </div>
      )}
    </div>
  )
}
function CopyRecipient({ number, report }: { number: string; report: (message: string) => void }) {
  return (
    <button
      className="link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(number)
          report('คัดลอกเลขพร้อมเพย์แล้ว')
        } catch {
          report('คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกเลขพร้อมเพย์เอง')
        }
      }}
    >
      <Copy size={15} /> คัดลอกเลขพร้อมเพย์
    </button>
  )
}
function Pending({
  payment: p,
  available,
  method,
  status,
  report,
  onFinish,
}: {
  payment: Payment
  available: Capabilities
  method: Method
  status: string
  report: (message: string) => void
  onFinish: (entry?: Entry) => void
}) {
  const { data, commit, today } = useApp()
  const qr = useMemo(() => (method === 'text' ? undefined : renderQR(p.payload)), [method, p.payload])
  const [slip, setSlip] = useState<Awaited<ReturnType<typeof prepareSlip>>>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState(false)
  const saving = useRef(false)
  const slipBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (slip) slipBox.current?.scrollIntoView({ block: 'nearest' })
  }, [slip])
  const payee = parsePromptPay(p.payload)
  async function choose(image?: File) {
    if (!image || busy) return
    setBusy(true)
    setSlip(undefined)
    setError('')
    try {
      const result = await prepareSlip(image)
      if (result.fingerprint && data.entries.some((e) => e.receipt?.fingerprint === result.fingerprint))
        throw new Error('สลิปนี้เคยบันทึกแล้ว กรุณาตรวจรายการก่อนเลือกใหม่')
      setSlip(result)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (!slip || busy || saving.current || cancel) return
    saving.current = true
    setBusy(true)
    const receipt = { id: uid(), fingerprint: slip.fingerprint, bank: p.bank, payee: payeeLabel(payee) }
    const entry: Entry = {
      id: p.id,
      title: p.title,
      amount: p.amount,
      kind: 'expense',
      category: p.category,
      date: p.date,
      receipt,
    }
    const next = { ...data, pending: undefined, entries: [entry, ...data.entries] }
    try {
      if (await commitWithImages(next, { [receipt.id]: slip.image }, commit, 'บันทึกรายจ่ายพร้อมสลิปแล้ว'))
        onFinish(entry)
    } catch {
      setError('บันทึกสลิปไม่ได้ กรุณาตรวจสอบพื้นที่ว่างและสิทธิ์ของเบราว์เซอร์')
    } finally {
      setBusy(false)
      saving.current = false
    }
  }
  return (
    <div className="pending">
      <div className="pay-detail">
        <div className="transfer-path">
          <span>
            <Landmark size={16} />
            {p.bank === 'พร้อมเพย์' ? 'บัญชีของฉัน' : p.bank}
          </span>
          <ArrowRight size={19} />
          <span>
            <QrCode size={16} />
            {payeeLabel(payee)}
          </span>
        </div>
        <strong>{money(p.amount, true)}</strong>
        <b>
          {p.title} · {thaiDate(p.date)}
        </b>
        <details>
          <summary>ดูเลขผู้รับ{payee.type === 'bill' ? 'บิล' : ''}</summary>
          <div className="recipient-number">
            <b>{payee.number}</b>
            {payee.type !== 'bill' && navigator.clipboard && (
              <CopyRecipient number={payee.number} report={report} />
            )}
          </div>
        </details>
        <p>ตรวจชื่อผู้รับและยอดในแอปที่ใช้จ่าย แล้วกลับมาแนบสลิปที่นี่ หากโอนแล้วอย่าทำรายการซ้ำ</p>
        {!slip && p.date !== today && (
          <small className="negative">รายการค้างจากวันก่อน QR อาจหมดอายุ ตรวจประวัติธนาคารก่อนเปิดซ้ำ</small>
        )}
        {!slip && status && <small role="status">{status}</small>}
        {!slip && android && !status && <small>{handoffHint(p.bank, method, available)}</small>}
        {!slip && (
          <label className="change-bank">
            แอปที่ใช้จ่าย
            <select
              value={p.bank}
              onChange={(e) => {
                const next = e.target.value as Bank
                if (commit({ ...data, pending: { ...p, bank: next } }, '')) {
                  report('เปลี่ยนแอปแล้ว ตรวจประวัติการโอนก่อนจ่ายเพื่อป้องกันการโอนซ้ำ')
                  try {
                    localStorage.setItem(bankKey, next)
                  } catch {}
                }
              }}
            >
              <BankOptions available={available} pending />
            </select>
          </label>
        )}
        {!slip && (
          <div className="send-actions">
            {(android || method !== 'album') && (
              <button className="btn" onClick={() => launch(p, method, qr, report)}>
                <Share2 />
                {method === 'text'
                  ? 'ส่งข้อความ QR ให้ ' + p.bank
                  : android
                    ? p.bank === 'อื่น ๆ'
                      ? 'เลือกแอป'
                      : 'เปิด ' + p.bank
                    : method === 'auto'
                      ? 'ส่ง QR ผู้รับไปที่แอป'
                      : 'เปิดทางลัด'}
              </button>
            )}
            {qr && (
              <a
                className="btn"
                download={qr.file.name}
                href={qr.url}
                onClick={(e) => saveImage(e, qr.url, 'png')}
              >
                <Download />
                บันทึกรูปผู้รับ
              </a>
            )}
          </div>
        )}
        <button className="link" disabled={busy} onClick={() => setCancel(true)}>
          ยกเลิกรายการนี้
        </button>
      </div>
      <div className="slip-box" ref={slipBox}>
        {cancel ? (
          <div className="confirm-cancel">
            <b>ล้างรายการที่รอบันทึกหรือไม่</b>
            <p>การล้างรายการใน ALYA ไม่ยกเลิกการโอนในธนาคาร</p>
            <div className="actions">
              <button className="btn" onClick={() => setCancel(false)}>
                กลับ
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (commit({ ...data, pending: undefined }, 'ล้างรายการแล้ว')) onFinish()
                }}
              >
                ล้างรายการ
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="slip-file">
              {slip ? <img src={slip.image} alt="ภาพตัวอย่างสลิป" /> : <ImagePlus size={32} />}
              <span>{busy ? 'กำลังประมวลผล…' : slip ? 'เปลี่ยนสลิป' : 'โอนแล้ว เลือกสลิป'}</span>
              <input
                type="file"
                accept="image/*"
                aria-label="เลือกสลิป"
                disabled={busy}
                onChange={(e) => {
                  void choose(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            <small>ตรวจสลิปด้วยตัวเอง ระบบไม่ได้ยืนยันผลจากธนาคาร</small>
            <SwipeSave disabled={!slip || busy} onSave={save} />
          </>
        )}
        {error && (
          <div role="alert" className="wallet-error">
            {error}
          </div>
        )}
      </div>
    </div>
  )
}
