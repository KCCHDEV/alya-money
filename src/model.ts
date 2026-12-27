import { z } from 'zod'
import { paymentDetails, receiptDetails } from './payment'

export function dateKey(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}
const pad = (n: number) => String(n).padStart(2, '0')
export const asDate = (key: string) => new Date(key + 'T12:00:00')
export function shift(key: string, days: number, months = 0) {
  const d = asDate(key)
  if (months) d.setMonth(d.getMonth() + months, 1)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}
export const monthOf = (key: string) => key.slice(0, 7)
export const thaiDate = (
  key: string,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: '2-digit' },
) => asDate(key).toLocaleDateString('th-TH', options)
export const monthName = (key: string) => thaiDate(key, { month: 'long', year: 'numeric' })
export const dayName = (key: string) => thaiDate(key, { dateStyle: 'full' })

// All amounts, including budgets and starting balances, are integer satang.
export const satang = (baht: string) => Math.round(Number(baht) * 100)
const amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const exactFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const money = (n: number, exact = false) =>
  (n < 0 ? '−' : '') + '฿' + (exact ? exactFormatter : amountFormatter).format(Math.abs(n) / 100)
// Non-secure LAN previews may lack randomUUID, but still provide getRandomValues.
export const uid = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
export const expenses = [
  'อาหารและเครื่องดื่ม',
  'เดินทาง',
  'ช้อปปิ้ง',
  'ที่อยู่อาศัย',
  'บิลและบริการ',
  'สุขภาพ',
  'การศึกษา',
  'บันเทิง',
  'อื่น ๆ',
] as const
export const incomes = ['เงินเดือน', 'งานเสริม', 'การลงทุน', 'ของขวัญ', 'อื่น ๆ'] as const
export const entryKinds = { expense: 'รายจ่าย', income: 'รายรับ', save: 'ฝากออม', withdraw: 'ถอนออม' }
export const kinds = { ...entryKinds, transfer: 'โอนระหว่างกระเป๋า' }
export const taskTags = ['ส่วนตัว', 'งาน', 'สุขภาพ', 'การเงิน', 'เรียน'] as const
const title = z.string().trim().min(1).max(100)
const id = z.string().min(1).max(64)
const amount = z.int().positive().max(99_999_999_999)
const date = z.iso.date()
const walletName = z.string().trim().min(1).max(30)
export const cash = 'เงินสด'
const purse = z.object({
  name: walletName,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  opening: z.int().min(-99_999_999_999).max(99_999_999_999),
})
export type Purse = z.infer<typeof purse>
const entry = z.object({
  id,
  title,
  date,
  amount,
  kind: z.enum(['expense', 'income', 'save', 'withdraw', 'transfer']),
  category: title,
  receipt: receiptDetails.optional(),
  wallet: walletName.optional(),
  toWallet: walletName.optional(),
})
const task = z.object({
  id,
  title,
  date,
  time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  tag: z.enum(taskTags),
  done: z.boolean(),
})
const budget = z.object({ id, category: z.enum(expenses), limit: amount })
const goal = z.object({ id, title, target: amount, deadline: date.optional() })
const habit = z.object({ id, title, days: z.array(date) })
const note = z.object({ id, date, title, body: z.string().max(5000) })
export type Entry = z.infer<typeof entry>
export type Task = z.infer<typeof task>
export type Budget = z.infer<typeof budget>
export type Goal = z.infer<typeof goal>
export type Habit = z.infer<typeof habit>
export type Note = z.infer<typeof note>
export type Kind = Entry['kind']
const base = z.object({
  version: z.literal(1),
  name: z.string().trim().min(1).max(30),
  opening: z.int().min(-99_999_999_999).max(99_999_999_999),
  entries: z.array(entry),
  budgets: z.array(budget),
  tasks: z.array(task),
  goals: z.array(goal),
  habits: z.array(habit),
  notes: z.array(note),
  // Old drafts remain in backups but never count as transactions.
  pending: paymentDetails.optional(),
  wallets: z.array(purse).optional(),
  mainWallet: walletName.optional(),
})
export type Data = z.infer<typeof base>
export function blank(): Data {
  return {
    version: 1,
    name: 'Yurachi',
    opening: 0,
    entries: [],
    budgets: [],
    tasks: [],
    goals: [],
    habits: [],
    notes: [],
  }
}

export const isSavingsEntry = (kind: Kind) => kind === 'save' || kind === 'withdraw'
export const incoming = (kind: Kind) => kind === 'income' || kind === 'withdraw'
export function savings(entries: Entry[], goalId?: string) {
  return entries.reduce(
    (sum, e) =>
      sum +
      (goalId && e.category !== goalId
        ? 0
        : e.kind === 'save'
          ? e.amount
          : e.kind === 'withdraw'
            ? -e.amount
            : 0),
    0,
  )
}
const unique = (values: string[]) => new Set(values).size === values.length
export const dataSchema = base.superRefine((data, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
  for (const rows of [data.entries, data.tasks, data.goals, data.budgets, data.habits, data.notes]) {
    if (!unique(rows.map((r) => r.id))) fail('รหัสรายการซ้ำกัน')
  }
  const wallets = data.wallets ?? []
  const names = new Set([cash, ...wallets.map(w => w.name)])
  for (const e of data.entries) if (e.kind !== 'transfer' && e.wallet) names.add(e.wallet)
  if (!unique(wallets.map(w => w.name)) || !unique([...names].map(walletKey))) fail('ชื่อกระเป๋านี้มีอยู่แล้ว')
  if (data.mainWallet && !names.has(data.mainWallet)) fail('ไม่พบกระเป๋าหลัก')
  if (wallets.some(w => w.name === cash && w.opening !== 0)) fail('กำหนดยอดเงินสดในยอดตั้งต้นเท่านั้น')
  if (!unique(data.budgets.map((b) => b.category))) fail('มีงบประมาณหมวดนี้แล้ว')
  if (
    data.pending &&
    (!expenses.some((c) => c === data.pending?.category) ||
      data.entries.some((e) => e.id === data.pending?.id))
  )
    fail('รายการรอชำระไม่ถูกต้อง')
  const receipts = data.entries.flatMap((e) => (e.receipt ? [e.receipt] : []))
  if (
    !unique(receipts.map((r) => r.id)) ||
    !unique(receipts.flatMap((r) => (r.fingerprint ? [r.fingerprint] : [])))
  )
    fail('มีการใช้สลิปนี้แล้ว กรุณาตรวจสอบรายการเดิม')
  const funds = new Map(data.goals.map((g) => [g.id, 0]))
  // Check the end-of-day balance for each goal, including backdated edits and deletions.
  const transfers = data.entries
    .filter((e) => isSavingsEntry(e.kind))
    .sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
  for (const e of transfers) {
    const current = funds.get(e.category)
    if (current == null) return fail('เป้าหมายนี้มีรายการออมอยู่ กรุณาแก้ไขรายการที่เกี่ยวข้องก่อน')
    const next = current + (e.kind === 'save' ? e.amount : -e.amount)
    if (next < 0) return fail('เงินออมไม่พอสำหรับยอดถอนในวันที่ ' + thaiDate(e.date))
    funds.set(e.category, next)
  }
  for (const e of data.entries) {
    if (e.receipt && e.kind !== 'expense') return fail('รายการที่แนบสลิปต้องเป็นรายจ่าย')
    if (e.kind === 'transfer') {
      if (!e.wallet || !e.toWallet || !names.has(e.wallet) || !names.has(e.toWallet))
        return fail('ไม่พบกระเป๋าต้นทางหรือปลายทาง')
      if (e.wallet === e.toWallet) return fail('เลือกกระเป๋าปลายทางที่ต่างจากต้นทาง')
      continue
    }
    if (e.toWallet !== undefined) return fail('รายการนี้ไม่ใช่การโอนระหว่างกระเป๋า')
    const choices: readonly string[] = e.kind === 'income' ? incomes : expenses
    if (!isSavingsEntry(e.kind) && !choices.includes(e.category)) return fail('หมวดหมู่ไม่ตรงกับประเภทรายการ')
  }
})
export function sumKind(rows: Entry[], kind: Kind) {
  return rows.reduce((sum, e) => sum + (e.kind === kind ? e.amount : 0), 0)
}
export const byDate = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date)
export const byTime = (a: Task, b: Task) =>
  a.date.localeCompare(b.date) || (a.time || '24').localeCompare(b.time || '24')
export const byMonth = (rows: Entry[], day: string) => rows.filter((e) => monthOf(e.date) === monthOf(day))
export const spent = (rows: Entry[], category: string) =>
  sumKind(
    rows.filter((e) => e.category === category),
    'expense',
  )
export function summary(data: Data, day: string) {
  const month = byMonth(data.entries, day)
  const saved = savings(data.entries)
  return {
    available: data.opening + (data.wallets ?? []).reduce((n,w) => n + w.opening, 0) + sumKind(data.entries, 'income') - sumKind(data.entries, 'expense') - saved,
    income: sumKind(month, 'income'),
    expense: sumKind(month, 'expense'),
    saved,
  }
}

export const walletKey = (name: string) => name.trim().normalize('NFC').toLowerCase()
export const walletPalette = ['#1069dc', '#088275', '#8152cc', '#db5a30', '#ba3971', '#37516c', '#af710a']
export function walletBooks(data: Data) {
  const books = new Map<string, Purse & { balance: number; count: number }>()
  const add = (name: string, opening: number, color: string) => {
    const book = { name, opening, color, count: 0, balance: opening }
    books.set(name, book)
    return book
  }
  add(cash, data.opening, walletPalette[1])
  for (const wallet of data.wallets ?? []) add(wallet.name, wallet.name === cash ? data.opening : wallet.opening, wallet.color)
  const get = (name: string) => books.get(name) ?? add(name, 0, walletPalette[books.size % walletPalette.length])
  for (const entry of data.entries) {
    const book = get(entry.wallet ?? cash)
    book.balance += (incoming(entry.kind) ? 1 : -1) * entry.amount
    book.count++
    if (entry.kind === 'transfer' && entry.toWallet) {
      const recipient = get(entry.toWallet)
      recipient.balance += entry.amount
      recipient.count++
    }
  }
  return [...books.values()]
}
export function inWallet(e: Entry, name: string) {
  return (e.wallet ?? cash) === name || e.toWallet === name
}

// One entry updates both wallets. Income, expenses, budgets and savings never
// include this kind, and removing the row reverses both sides together.
export function transferBetween(data: Data, from: string, to: string, value: number, day: string): Data {
  if (!amount.safeParse(value).success) throw new Error('กรุณาตรวจสอบจำนวนเงิน')
  if (from === to) throw new Error('เลือกกระเป๋าปลายทางที่ต่างจากต้นทาง')
  const books = walletBooks(data)
  const source = books.find(w => w.name === from)
  const target = books.find(w => w.name === to)
  if (!source || !target) throw new Error('ไม่พบกระเป๋าต้นทางหรือปลายทาง')
  if (source.balance < value) throw new Error('ยอดเงินในกระเป๋าต้นทางไม่พอ')
  // Keep legacy wallets addressable even if their last older entry is edited.
  const wallets = [...(data.wallets ?? [])]
  for (const book of [source, target]) {
    if (book.name !== cash && !wallets.some(w => w.name === book.name))
      wallets.push({ name: book.name, color: book.color, opening: book.opening })
  }
  const move: Entry = {
    id: uid(), date: day, kind: 'transfer', wallet: from, toWallet: to,
    amount: value, title: kinds.transfer, category: kinds.transfer,
  }
  return { ...data, wallets, entries: [move, ...data.entries] }
}

export function updatePurse(data: Data, before: string | undefined, input: Purse, primary: boolean): Data {
  const name = input.name.trim()
  if (!name || (before === cash && name !== cash)) throw new Error('กรุณาตรวจสอบชื่อกระเป๋า')
  const all = walletBooks(data)
  if (before && !all.some(w => w.name === before)) throw new Error('ไม่พบกระเป๋านี้')
  if (all.some(w => w.name !== before && walletKey(w.name) === walletKey(name))) throw new Error('ชื่อกระเป๋านี้มีอยู่แล้ว')
  const updated = { name, opening: name === cash ? 0 : input.opening, color: input.color }
  const wallets = (data.wallets ?? []).filter(w => w.name !== before)
  const main = data.mainWallet ?? cash
  return {
    ...data, wallets: [...wallets, updated],
    opening: name === cash ? input.opening : data.opening,
    mainWallet: primary ? name : main === before ? cash : main,
    entries: before && before !== name
      ? data.entries.map(e => e.wallet === before ? { ...e, wallet: name }
        : e.toWallet === before ? { ...e, toWallet: name } : e)
      : data.entries,
  }
}
export function removePurse(data: Data, name: string): Data {
  const book = walletBooks(data).find(w => w.name === name)
  if (!book || name === cash || book.count || book.balance) throw new Error('ลบได้เฉพาะกระเป๋าว่างที่ไม่มีประวัติ')
  return { ...data, wallets: data.wallets?.filter(w => w.name !== name), mainWallet: data.mainWallet === name ? cash : data.mainWallet }
}
export function savingPlan(goal: Goal, saved: number, today: string) {
  const left = Math.max(0, goal.target - saved)
  const days = goal.deadline ? Math.max(0, Math.round((Date.parse(goal.deadline) - Date.parse(today)) / 86400000) + 1) : undefined
  return { left, days, daily: days ? Math.ceil(left / days) : undefined }
}

export function series(rows: Entry[], day: string, range: number) {
  const monthly = range === 6
  const totals = new Map<string, { income: number; expense: number }>()
  for (const e of rows) {
    if (e.kind !== 'income' && e.kind !== 'expense') continue
    const key = monthly ? monthOf(e.date) : e.date
    const pair = totals.get(key) ?? { income: 0, expense: 0 }
    pair[e.kind] += e.amount
    totals.set(key, pair)
  }
  return Array.from({ length: range }, (_, i) => {
    const offset = i + 1 - range
    const date = monthly ? shift(monthOf(day) + '-01', 0, offset) : shift(day, offset)
    const pair = totals.get(monthly ? monthOf(date) : date) ?? { income: 0, expense: 0 }
    return {
      ...pair,
      date,
      label: thaiDate(date, monthly ? { month: 'short' } : { day: 'numeric', month: 'short' }),
    }
  })
}
export function upsert<T extends { id: string }>(rows: T[], value: T) {
  return rows.some((x) => x.id === value.id)
    ? rows.map((x) => (x.id === value.id ? value : x))
    : [value, ...rows]
}
export function streak(habit: Habit, today: string) {
  const done = new Set(habit.days)
  let d = done.has(today) ? today : shift(today, -1)
  let count = 0
  while (done.has(d)) {
    count++
    d = shift(d, -1)
  }
  return count
}
