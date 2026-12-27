import { readFileSync } from 'node:fs'
import {
  launch,
  handoffMessages,
  bankCapabilities,
  handoffHint,
  paymentApps,
  canShareText,
  isTrueMoneyLink,
} from '../src/device'
import { describe, expect, test } from 'bun:test'
import { bahtToSatang, checksum, parsePromptPay, paymentQR } from '../src/promptpay'
import { banks, paymentDetails, shortcutURL, type Payment } from '../src/payment'
import { blank, dataSchema } from '../src/model'
import { importBackup } from '../src/receipts'

// Synthetic QR fixtures only. No bank service is called.
describe('TrueMoney short links', () => {
  test('accepts only intact issuer short URLs', () => {
    for (const path of ['Example_42-A', 'e/Example01']) {
      const url = 'https://tmn.app.link/' + path
      expect(isTrueMoneyLink(url)).toBe(true)
      expect(() => parsePromptPay(url)).toThrow()
    }
  })
  test('rejects non-issuer URLs, embedded redirects, overrides and personal details', () => {
    for (const url of [
      'https://tmn.app.link.invalid/Code', 'https://tmn.app.link@invalid.test/Code',
      'https://tmn.app.link:8443/Code', 'http://tmn.app.link/Code', 'intent://tmn.app.link/Code',
      'https://tmn.app.link/', 'https://tmn.app.link/../Code', 'https://tmn.app.link/%2fuser',
      'https://tmn.app.link/Code?amount=1', 'https://tmn.app.link/Code#to=123',
      'https://tmn.app.link/a?redirect=https://invalid.test', 'https://tmn.app.link/Code\nnext',
      'https://tmn.app.link/' + 'x'.repeat(129), '000201010211',
    ]) expect(isTrueMoneyLink(url)).toBe(false)
  })
})

const source = '00020101021129370016A000000677010111021300000000000005802TH53037646304AB3F'
const fixed = '00020101021129370016A000000677010111021300000000000005802TH53037645406123.4563046DCC'
const wrap = (body: string) => body + '6304' + checksum(body + '6304')
const bill = wrap('00020101021230460016A00000067701011201150000000000000000203ABC5303764540550.005802TH')
const payment: Payment = {
  id: 'test',
  amount: 12345,
  category: 'เดินทาง',
  bank: 'SCB EASY',
  title: 'test',
  date: '2026-12-27',
  payload: fixed,
}

describe('merchant-presented PromptPay', () => {
  test('standard CRC check vector and fixed amount baht', () => {
    expect(checksum('123456789')).toBe('29B1')
    expect(bahtToSatang('0.01')).toBe(1)
    expect(bahtToSatang('19.2')).toBe(1920)
    for (const value of ['-1', '0', '1e3', '1.234', 'NaN', '1,000']) expect(bahtToSatang(value)).toBe(0)
  })
  test('static recipient gets an amount and fresh checksum', () => {
    expect(paymentQR(source, 12345)).toBe(fixed)
    expect(parsePromptPay(fixed)).toEqual({ type: 'tax', amount: 12345, number: '0000000000000' })
    expect(parsePromptPay(paymentQR(source, 1)).amount).toBe(1)
    expect(() => paymentQR(source, 0)).toThrow()
  })
  test('extracts the recipient and preserves it when the payer enters an amount', () => {
    const phone = wrap('00020101021129370016A000000677010111011300668000000005802TH5303764')
    expect(parsePromptPay(paymentQR(phone, 1500))).toEqual({
      type: 'phone',
      number: '0800000000',
      amount: 1500,
    })
    const wallet = wrap('00020101021129390016A00000067701011103150000000000000005802TH5303764')
    expect(parsePromptPay(paymentQR(wallet, 2050))).toEqual({
      type: 'wallet',
      number: '000000000000000',
      amount: 2050,
    })
  })
  test('never changes the original fixed transfer or bill amount', () => {
    expect(paymentQR(fixed, 12345)).toBe(fixed)
    expect(() => paymentQR(fixed, 12346)).toThrow()
    expect(parsePromptPay(bill)).toEqual({ type: 'bill', number: '000000000000000', amount: 5000 })
    expect(paymentQR(bill, 5000)).toBe(bill)
    expect(() => paymentQR(bill, 5001)).toThrow()
  })
  test('rejects invalid CRC, duplicate tags, QR links, unsupported currencies and instructions', () => {
    const body = source.slice(0, -8)
    for (const text of [
      fixed.slice(0, -1) + 'A',
      'https://example.com/',
      wrap(body + '5802TH'),
      wrap(body + '550201'),
      wrap(body.replace('764', '840')),
      wrap(body.replace('TH', 'US')),
      wrap(body.replace('2937', '2909')),
      wrap(body.replace('010211', '010212')),
      wrap(body.replace('11102', '11402')),
      wrap(body + '5404-2.5'),
    ]) {
      expect(() => parsePromptPay(text)).toThrow()
    }
  })
})

describe('payment, handoff and receipts', () => {
  test('a pending payment is separate from the ledger and locked to its QR amount', () => {
    const data = { ...blank(), pending: payment }
    expect(dataSchema.parse(data).entries).toHaveLength(0)
    expect(paymentDetails.safeParse({ ...payment, amount: 1 }).success).toBe(false)
    expect(dataSchema.safeParse({ ...data, pending: { ...payment, category: 'bad' } }).success).toBe(false)
    expect(dataSchema.safeParse({ ...data, entries: [{ ...payment, kind: 'expense' }] }).success).toBe(false)
  })
  test('uses explicit local shortcuts only, without item notes or slip data', () => {
    expect(shortcutURL('album', payment)).toBeNull()
    expect(shortcutURL('auto', payment)).toBeNull()
    const apple = new URL(shortcutURL('shortcut', payment)!)
    expect(apple.protocol).toBe('shortcuts:')
    expect(apple.searchParams.get('text')).toBe(fixed)
    expect(apple.searchParams.get('name')).toBe('ALYA SCB EASY')
    const android = new URL(shortcutURL('tasker', payment)!)
    expect(android.searchParams.get('alya_bank')).toBe('SCB EASY')
    expect(android.searchParams.get('alya_qr')).toBe(fixed)
    expect(android.hash).toContain('package=net.dinglisch.android.taskerm')
  })
  test('a receipt belongs to one expense and cannot be silently dropped during backup restore', () => {
    const receipt = {
      id: 'a'.repeat(32),
      bank: 'SCB EASY',
      payee: 'มือถือ •••• 0000',
      fingerprint: 'b'.repeat(64),
    }
    const entry = { ...payment, kind: 'expense', receipt }
    const data = { ...blank(), entries: [entry] }
    expect(dataSchema.safeParse(data).success).toBe(true)
    expect(() => importBackup(JSON.stringify(data))).toThrow()
    expect(() =>
      importBackup(JSON.stringify({ ...data, slips: { [receipt.id]: 'https://example.com' } })),
    ).toThrow()
    expect(
      dataSchema.safeParse({
        ...data,
        entries: [entry, { ...entry, id: 'other', receipt: { ...receipt, id: 'c'.repeat(32) } }],
      }).success,
    ).toBe(false)
    expect(
      dataSchema.safeParse({ ...data, entries: [{ ...entry, kind: 'income', category: 'เงินเดือน' }] }).success,
    ).toBe(false)
    expect(importBackup(JSON.stringify(blank())).data).toEqual(blank())
  })
})

describe('Android QR handoff', () => {
  test('prioritizes adjacent Krungthai NEXT and TrueMoney without offering cash in scan mode', () => {
    const web = paymentApps({}, 'พร้อมเพย์')
    expect(web.selected).toBe('Krungthai NEXT')
    expect(web.choices.slice(0, 2)).toEqual(['Krungthai NEXT', 'TrueMoney'])
    expect(web.choices).not.toContain('พร้อมเพย์')
    expect(web.choices).not.toContain('เงินสด')
    expect(new Set(web.choices).size).toBe(web.choices.length)
    const installed = { 'Krungthai NEXT': 'launch', TrueMoney: 'image' } as const
    expect(paymentApps(installed, 'พร้อมเพย์').selected).toBe('TrueMoney')
    expect(paymentApps(installed, 'Krungthai NEXT').selected).toBe('Krungthai NEXT')
    expect(handoffHint('Krungthai NEXT', 'auto', installed)).toContain('ไม่รับรูป')
    expect(handoffHint('TrueMoney', 'auto', installed)).toContain('อาจไม่เปิดหน้าจ่าย')
  })
  test('never targets a missing app, including after a saved wallet is uninstalled', () => {
    const unavailable = Object.fromEntries(banks.slice(1, -1).map((b) => [b, 'missing']))
    expect(paymentApps(unavailable, 'TrueMoney')).toEqual({ choices: ['อื่น ๆ'], selected: 'อื่น ๆ' })
    expect(paymentApps({ ...unavailable, 'Krungthai NEXT': 'image' }, 'TrueMoney').selected).toBe(
      'Krungthai NEXT',
    )
  })
  test('does not treat a QR merchant string as a verified name', () => {
    const labeled = wrap(source.slice(0, -8) + '5909FAKE SHOP')
    const recipient = parsePromptPay(paymentQR(labeled, 12345))
    expect(recipient).toEqual({ type: 'tax', number: '0000000000000', amount: 12345 })
  })
  test('TrueMoney is restored in the pending payment and in manual entries', () => {
    const data = dataSchema.parse({
      ...blank(),
      pending: { ...payment, bank: 'TrueMoney' },
      entries: [
        {
          id: 'manual',
          kind: 'expense',
          category: 'เดินทาง',
          title: 'ค่ารถ',
          amount: 1250,
          date: payment.date,
          wallet: 'TrueMoney',
        },
      ],
    })
    expect(data.pending?.bank).toBe('TrueMoney')
    expect(data.entries[0].wallet).toBe('TrueMoney')
  })
  const qr = {
    url: 'data:image/png;base64,TEST',
    file: new File([], 'ALYA-Recipient.png', { type: 'image/png' }),
  }
  test('passes only the selected bank, the recipient PNG and the mode to Android', () => {
    const calls: unknown[][] = []
    const device = {
      capability: () => 'image' as const,
      send(...args: unknown[]) {
        calls.push(args)
      },
      saveFile() {},
      clearRecipient() {},
    }
    launch(payment, 'auto', qr, () => {}, device)
    launch({ ...payment, bank: 'K PLUS' }, 'album', qr, () => {}, device)
    launch({ ...payment, bank: 'Krungthai NEXT' }, 'auto', qr, () => {}, device)
    launch({ ...payment, bank: 'TrueMoney' }, 'auto', qr, () => {}, device)
    launch({ ...payment, bank: 'พร้อมเพย์' }, 'auto', qr, () => {}, device)
    expect(calls).toEqual([
      ['SCB EASY', qr.url, true],
      ['K PLUS', qr.url, false],
      ['Krungthai NEXT', qr.url, true],
      ['TrueMoney', qr.url, true],
      ['อื่น ๆ', qr.url, true],
    ])
  })
  test('text mode is opt-in and transmits only the original payment payload to the chosen app', () => {
    const actions: unknown[][] = []
    const bridge = {
      capability: () => 'both' as const,
      acceptsText: () => true,
      sendText: (bank: string, payload: string) => actions.push([bank, payload]),
      send: (bank: string) => actions.push(['normal', bank]),
      saveFile() {},
      clearRecipient() {},
    }
    const report = (message: string) => expect(message).toBe('')
    for (const bank of ['Krungthai NEXT', 'TrueMoney'] as const) {
      expect(canShareText(bank, bridge)).toBe(true)
      launch({ ...payment, bank }, 'text', undefined, report, bridge)
    }
    launch({ ...payment, bank: 'TrueMoney' }, 'auto', qr, report, bridge)
    expect(actions).toEqual([
      ['Krungthai NEXT', fixed],
      ['TrueMoney', fixed],
      ['normal', 'TrueMoney'],
    ])
    expect(handoffHint('TrueMoney', 'text', { TrueMoney: 'text' })).toContain('ข้อความ')
  })
  test('text mode fails closed for bad QR, amount mismatch, unapproved app or missing receiver', () => {
    const actions: string[] = []
    const bridge = {
      acceptsText: () => true,
      sendText: () => actions.push('text'),
      send: () => actions.push('image'),
      saveFile() {},
      clearRecipient() {},
    }
    const p: Payment = { ...payment, bank: 'Krungthai NEXT' }
    const reports: string[] = []
    const report = (msg: string) => reports.push(msg)
    for (const bad of [
      { ...p, amount: 1 },
      { ...p, payload: 'https://example.org' },
      payment,
      { ...p, bank: 'อื่น ๆ' as const },
    ])
      launch(bad, 'text', qr, report, bridge)
    for (const acceptsText of [
      undefined,
      () => false,
      () => {
        throw new Error('disabled')
      },
    ])
      launch(p, 'text', qr, report, { ...bridge, acceptsText })
    expect(reports).toEqual(Array(7).fill(handoffMessages.textUnavailable))
    expect(actions).toEqual([])
  })
  test('direct open sends one QR to the chosen package and never falls back to an open chooser', () => {
    const actions: unknown[][] = []
    const bridge = {
      send: () => actions.push(['unexpected share']),
      capability: () => 'both' as const,
      viewImage: (bank: string, data: string) => actions.push([bank, data]),
      saveFile() {},
      clearRecipient() {},
    }
    const reports: string[] = []
    const report = (message: string) => reports.push(message)
    for (const bank of ['TrueMoney', 'Krungthai NEXT', 'อื่น ๆ', 'พร้อมเพย์'] as const)
      launch({ ...payment, bank }, 'view', qr, report, bridge)
    launch(payment, 'view', qr, report, { ...bridge, viewImage: undefined })
    expect(actions).toEqual([
      ['TrueMoney', qr.url],
      ['Krungthai NEXT', qr.url],
    ])
    expect(reports.filter(Boolean)).toEqual(Array(3).fill(handoffMessages.unavailable))
    expect(handoffMessages.accessed).not.toBe(handoffMessages.sent)
    expect(handoffMessages.unconfirmed).toContain('ยังยืนยันไม่ได้')
  })
  test('offers direct routing when both image actions are supported', () => {
    const available = { 'Krungthai NEXT': 'launch', TrueMoney: 'both' } as const
    expect(paymentApps(available, 'พร้อมเพย์').selected).toBe('TrueMoney')
    expect(handoffHint('TrueMoney', 'view', available)).toContain('เปิดรูป QR')
    expect(handoffHint('TrueMoney', 'auto', available)).toContain('ส่ง QR พร้อมยอด')
  })
  test('checks image handling only for known apps and distinguishes it from opening the bank', () => {
    const seen: string[] = []
    const available = bankCapabilities({
      capability(bank) {
        seen.push(bank)
        if (bank === 'K PLUS') return 'image'
        if (bank === 'SCB EASY') return 'launch'
        if (bank === 'MyMo') throw new Error('Cannot query')
        return 'missing'
      },
      send() {},
      saveFile() {},
      clearRecipient() {},
    })
    expect(seen).toEqual(banks.slice(1, -1))
    expect(available.MyMo).toBe('unknown')
    expect(handoffHint('SCB EASY', 'auto', available)).toContain('ไม่รับรูป')
    expect(handoffHint('K PLUS', 'auto', available)).toContain('ส่ง QR พร้อมยอด')
    expect(handoffHint('K PLUS', 'album', available)).toContain('อัลบั้ม')
    expect(handoffHint('Bangkok Bank', 'auto', available)).toContain('ไม่พบแอป')
  })
  test('reports failed launches without losing the pending record', () => {
    let status = ''
    launch(
      payment,
      'auto',
      qr,
      (message) => {
        status = message
      },
      {
        send() {
          throw new Error('Unavailable')
        },
        saveFile() {},
        clearRecipient() {},
      },
    )
    expect(status).toContain('รายการยังอยู่')
    expect(paymentDetails.safeParse(payment).success).toBe(true)
  })
  test('TrueMoney direct fails closed when support changes, the check fails or the amount is stale', () => {
    const attempts: string[] = []
    const reports: string[] = []
    const bridge = {
      send() { attempts.push('image') },
      viewImage() { attempts.push('view') },
      clearRecipient() {},
      saveFile() { attempts.push('file') },
    }
    const p = { ...payment, bank: 'TrueMoney' as const }
    const report = (msg: string) => reports.push(msg)
    for (const mode of ['unknown', 'text', 'launch', 'missing'] as const)
      launch(p, 'auto', qr, report, { ...bridge, capability: () => mode })
    launch(p, 'auto', qr, report, bridge)
    launch(p, 'auto', qr, report, { ...bridge, capability: () => { throw Error() } })
    launch(p, 'view', qr, report, { ...bridge, capability: () => 'image' })
    launch({ ...p, amount: p.amount + 1 }, 'auto', qr, report, { ...bridge, capability: () => 'both' })
    expect(attempts).toEqual([])
    expect(reports).toEqual(Array(8).fill(handoffMessages.unavailable))
  })
  test('keeps Android package visibility and callbacks in sync without Internet or storage permissions', () => {
    const source = (path: string) => readFileSync(new URL('../android/' + path, import.meta.url), 'utf8')
    const ids = [...source('src/BankApps.java').matchAll(/case "([^"]+)": return "([^"]+)"/g)]
    expect(ids.find((row) => row[1] === 'Krungthai NEXT')?.[2]).toBe('ktbcs.netbank')
    expect(ids.find((row) => row[1] === 'TrueMoney')?.[2]).toBe('th.co.truemoney.wallet')
    const manifest = source('AndroidManifest.xml')
    expect(ids.map((row) => row[1])).toEqual(banks.slice(1, -1))
    expect(ids.map((row) => row[2]).sort()).toEqual(
      [...manifest.matchAll(/<package android:name="([^"]+)"/g)].map((row) => row[1]).sort(),
    )
    expect([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map((row) => row[1])).toEqual([
      'android.permission.CAMERA',
    ])
    const codes = [...source('src/MainActivity.java').matchAll(/report\("([^"]+)"\)/g)].map((row) => row[1])
    expect([...new Set(codes)].sort()).toEqual(Object.keys(handoffMessages).sort())
  })
})
