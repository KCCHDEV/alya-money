import { expect, test } from 'bun:test'
import { blank, cash, dataSchema, summary, transferBetween, updatePurse, removePurse, walletBooks, inWallet } from '../src/model'
import { phoneDemo } from '../src/demo'
import { exportBackup, importBackup } from '../src/receipts'

const today = '2026-12-27'
const start = () => updatePurse({ ...blank(), opening: 20050 }, undefined,
  { name: 'Travel', opening: 0, color: '#2d66dd' }, false)

test('one transfer has two wallet histories and zero impact on the report', async () => {
  const before = phoneDemo(today)
  const after = dataSchema.parse(transferBetween(before, 'บัญชีหลัก', 'เงินเที่ยว', 10001, today))
  expect(summary(after, today)).toEqual(summary(before, today))
  expect(after.entries.length).toBe(before.entries.length + 1)
  expect(walletBooks(after).map((w,i) => w.balance - walletBooks(before)[i].balance)).toEqual([0,-10001,10001])
  expect(inWallet(after.entries[0], 'บัญชีหลัก')).toBe(true)
  expect(inWallet(after.entries[0], 'เงินเที่ยว')).toBe(true)
  expect(inWallet(after.entries[0], cash)).toBe(false)
  expect(importBackup(await exportBackup(after)).data).toEqual(after)
})

test('transfers preserve satang, rename both directions, and retain wallet history at zero', () => {
  const a = transferBetween(start(), cash, 'Travel', 20050, today)
  const b = transferBetween(a, 'Travel', cash, 20050, today)
  const c = updatePurse(b, 'Travel', {name:'Trip', opening:0, color:'#3251dd'}, false)
  expect(walletBooks(dataSchema.parse(c)).map(w => [w.balance,w.count])).toEqual([[20050,2],[0,2]])
  expect(c.entries[0].wallet).toBe('Trip')
  expect(c.entries[1].toWallet).toBe('Trip')
  expect(() => removePurse(c, 'Trip')).toThrow()
  expect(walletBooks({ ...c, entries:c.entries.slice(1) }).map(w => w.balance)).toEqual([0,20050])
})

test('reject invalid amounts, insufficient funds, missing wallets and self transfers', () => {
  const data = start()
  for (const value of [0,-100,0.5,NaN,Infinity,20051])
    expect(() => transferBetween(data,cash,'Travel',value,today)).toThrow()
  for (const [from,to] of [[cash,cash],[cash,'Unknown'],['Unknown','Travel'],['Travel',cash]])
    expect(() => transferBetween(data,from,to,1,today)).toThrow()
  expect(data.entries).toEqual([])
  const moved = transferBetween(data,cash,'Travel',1,today)
  for (const invalid of [{toWallet:undefined},{toWallet:cash},{toWallet:'Unknown'},{wallet:'Unknown'},{wallet:undefined},{kind:'income',category:'อื่น ๆ'}])
    expect(dataSchema.safeParse({...data,entries:[{...moved.entries[0],...invalid}]}).success).toBe(false)
})

test('wallets from older entries can still receive and send after the original entry is removed', () => {
  const data = start()
  data.entries.push({ id:'old',kind:'expense',category:'เดินทาง',date:today,title:'old',amount:10,wallet:'Legacy' })
  const moved = transferBetween(data,cash,'Legacy',120,today)
  moved.entries.pop()
  expect(walletBooks(dataSchema.parse(moved)).find(w=>w.name==='Legacy')?.balance).toBe(120)
})
