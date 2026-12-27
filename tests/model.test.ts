import { describe, expect, test } from 'bun:test'
import { demo } from '../src/demo'
import {
  blank,
  byMonth,
  dataSchema,
  dateKey,
  expenses,
  incomes,
  money,
  satang,
  savings,
  series,
  shift,
  spent,
  streak,
  summary,
  upsert,
  type Data,
  type Entry,
  type Kind,
} from '../src/model'

const today = '2026-01-01'
function entry(kind: Kind, amount: number, date = today, category?: string): Entry {
  return {
    id: crypto.randomUUID(),
    title: 'ทดสอบ',
    kind,
    amount,
    date,
    category: category ?? (kind === 'income' ? incomes[0] : kind === 'expense' ? expenses[0] : 'goal'),
  }
}
function withGoal(...entries: Entry[]): Data {
  return { ...blank(), goals: [{ id: 'goal', title: 'เงินสำรอง', target: 100000 }], entries }
}

describe('money and calendar periods', () => {
  test('uses integer satang and formats exact Thai baht', () => {
    expect(satang('1.10') + satang('0.07')).toBe(117)
    expect(satang('999999999.99')).toBe(99999999999)
    expect(money(-105020, true)).toBe('−฿1,050.20')
  })
  test('monthly income and expenses exclude transfers and carry over the available balance', () => {
    const data = withGoal(
      entry('income', 50000),
      entry('expense', 1290),
      entry('save', 10000),
      entry('withdraw', 1000),
      entry('income', 300, '2025-12-31'),
    )
    data.opening = 200
    expect(summary(data, today)).toEqual({ income: 50000, expense: 1290, available: 40210, saved: 9000 })
    expect(savings(data.entries, 'other')).toBe(0)
    expect(dataSchema.safeParse(data).success).toBe(true)
  })
  test('summarizes only the selected month and category', () => {
    const rows = [
      entry('expense', 200),
      entry('expense', 100, '2025-12-31'),
      entry('expense', 400, today, expenses[1]),
    ]
    expect(spent(byMonth(rows, today), expenses[0])).toBe(200)
    expect(spent(byMonth(rows, '2025-12-03'), expenses[0])).toBe(100)
  })
  test('daily and monthly chart series include empty periods and group dates across years', () => {
    const rows = [
      entry('income', 200),
      entry('save', 300),
      entry('expense', 100, '2025-12-31'),
      entry('expense', 5, '2025-12-03'),
    ]
    const days = series(rows, today, 7)
    expect(days).toHaveLength(7)
    expect(days[0]).toMatchObject({ date: '2025-12-26', income: 0, expense: 0 })
    expect(days[5].expense).toBe(100)
    expect(days[6]).toMatchObject({ income: 200, expense: 0 })
    const months = series(rows, today, 6)
    expect(months[4]).toMatchObject({ date: '2025-12-01', expense: 105 })
    expect(months[5].income).toBe(200)
  })
  test('dates follow the local clock, including leap days and end of month', () => {
    expect(dateKey(new Date(2024, 1, 29, 0, 1))).toBe('2024-02-29')
    expect(shift('2024-03-31', -1, 0)).toBe('2024-03-30')
    expect(shift('2024-03-31', -1, 1)).toBe('2024-03-31')
    expect(shift('2024-03-01', -1)).toBe('2024-02-29')
    expect(shift('2026-01-31', 0, 1)).toBe('2026-02-01')
  })
})

describe('validation and edits', () => {
  test('permits same-day deposits before withdrawals, rejects negative historical savings', () => {
    const deposit = entry('save', 100)
    const withdrawal = entry('withdraw', 100)
    expect(dataSchema.safeParse(withGoal(withdrawal, deposit)).success).toBe(true)
    expect(dataSchema.safeParse(withGoal(withdrawal)).success).toBe(false)
    expect(dataSchema.safeParse(withGoal(withdrawal, { ...deposit, date: '2026-01-02' })).success).toBe(false)
    expect(dataSchema.safeParse(withGoal(deposit, entry('withdraw', 101))).success).toBe(false)
  })
  test('rejects orphan transfers, duplicate ids and invalid backup records', () => {
    const data = withGoal(entry('save', 100))
    expect(dataSchema.safeParse({ ...data, goals: [] }).success).toBe(false)
    expect(dataSchema.safeParse({ ...data, entries: [...data.entries, ...data.entries] }).success).toBe(false)
    for (const invalid of [
      entry('expense', 1.5),
      entry('expense', -1),
      entry('income', 50, today, expenses[0]),
      entry('income', 5, '2026-02-29'),
    ]) {
      expect(dataSchema.safeParse(withGoal(invalid)).success).toBe(false)
    }
    expect(dataSchema.safeParse({ ...data, version: 2 }).success).toBe(false)
  })
  test('prevents double counting budgets', () => {
    const b = { id: 'one', category: expenses[1], limit: 100 }
    expect(dataSchema.safeParse({ ...blank(), budgets: [b, { ...b, id: 'two' }] }).success).toBe(false)
  })
  test('edits replace the old entry, new items come first', () => {
    const item = entry('expense', 15)
    const rows = upsert([item], { ...item, amount: 100 })
    expect(rows).toHaveLength(1)
    expect(upsert(rows, entry('income', 10)).map((x) => x.amount)).toEqual([10, 100])
  })
  test('a streak includes yesterday before today is checked, but stops on a gap', () => {
    const h = { id: 'a', title: 'อ่าน', days: ['2025-12-29', '2025-12-31'] }
    expect(streak(h, today)).toBe(1)
    expect(streak({ ...h, days: [...h.days, today] }, today)).toBe(2)
    expect(streak(h, '2026-01-02')).toBe(0)
  })
  test('demo can be saved and restored independently from personal data', () => {
    const d = demo(today)
    expect(dataSchema.parse(JSON.parse(JSON.stringify(d)))).toEqual(d)
    expect(blank().entries).toHaveLength(0)
  })
})
