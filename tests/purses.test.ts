import { expect, test } from 'bun:test'
import { blank, cash, dataSchema, money, removePurse, savingPlan, summary, updatePurse, walletBooks, type Data, type Entry } from '../src/model'
import { phoneDemo } from '../src/demo'
import { importBackup } from '../src/receipts'

const day = '2026-12-27'
const demoWallet = { name: 'บัญชีหลัก', opening: 10000, color: '#1947bf' }
const start = () => updatePurse(blank(), undefined, demoWallet, true)
function row(kind: Entry['kind'], amount: number, category: string, wallet?: string): Entry {
  return { id:kind, kind, amount, category, date:day, title:kind, wallet }
}
function verifyTotals(data: Data) {
  const parsed = dataSchema.parse(data)
  const total = walletBooks(parsed).reduce((n,w) => n + w.balance, 0)
  expect(total).toBe(summary(parsed, day).available)
}

test('opening balance is counted once and personal and legacy wallets still balance', () => {
  const data = start()
  data.opening = 5000
  data.entries = [row('expense', 1575, 'อื่น ๆ'), row('income', 4200, 'งานเสริม', 'TrueMoney')]
  expect(walletBooks(data).map(w => [w.name,w.balance])).toEqual([[cash,3425],['บัญชีหลัก',10000],['TrueMoney',4200]])
  const changed = updatePurse(data, cash, { ...demoWallet, name:cash, opening:7000 }, true)
  expect(summary(changed, day).available).toBe(19625)
  verifyTotals(changed)
  verifyTotals(phoneDemo(day))
  verifyTotals(blank())
})

test('rename updates history and main wallet, blocks duplicates and unsafe removal', () => {
  const data = start()
  data.entries = [row('expense', 500, 'เดินทาง', demoWallet.name)]
  const edited = updatePurse(data, demoWallet.name, { ...demoWallet, name:' Travel ' }, true)
  expect(edited.mainWallet).toBe('Travel')
  expect(edited.entries[0].wallet).toBe('Travel')
  expect(() => updatePurse(edited, undefined, { ...demoWallet, name:'travel' }, false)).toThrow()
  expect(() => removePurse(edited, 'Travel')).toThrow()
  expect(() => removePurse(edited, cash)).toThrow()
  expect(() => removePurse(start(), demoWallet.name)).toThrow()
  const empty = updatePurse(blank(), undefined, { ...demoWallet, opening:0 }, true)
  expect(removePurse(empty, demoWallet.name).mainWallet).toBe(cash)
  expect(importBackup(JSON.stringify(edited)).data).toEqual(edited)
  verifyTotals(edited)
})

test('saving and withdrawing affect only the chosen wallet and goal', () => {
  const data = start()
  data.goals = [{ id:'trip', title:'Trip', target:20000, deadline:'2026-12-29' }]
  data.entries = [row('save',8100,'trip',demoWallet.name),row('withdraw',3100,'trip',cash)]
  expect(summary(data,day)).toEqual({ available:5000, saved:5000, income:0, expense:0 })
  verifyTotals(data)
  expect(walletBooks(data).map(w => w.balance)).toEqual([3100,1900])
  data.entries[1].amount = 8101
  expect(dataSchema.safeParse(data).success).toBe(false)
})

test('saving plan includes today, rounds up to satang and handles expired and completed goals', () => {
  const g = { id:'trip', title:'Trip', target:10000, deadline:'2026-12-29' }
  expect(savingPlan(g,0,day)).toEqual({ left:10000,days:3,daily:3334 })
  expect(money(savingPlan(g,0,day).daily!)).toBe('฿33.34')
  expect(savingPlan(g,2000,g.deadline).daily).toBe(8000)
  expect(savingPlan(g,2000,'2026-12-30').daily).toBeUndefined()
  expect(savingPlan(g,11000,day).left).toBe(0)
  expect(savingPlan({ ...g,deadline:undefined },0,day).daily).toBeUndefined()
})
