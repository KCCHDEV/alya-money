import { expect, test } from 'bun:test'
import { handoffHint, paymentApps, trueMoneyBlocked } from '../src/device'
import { manualWallet, preferredBank, scanWallet, walletKeys, walletMethod } from '../src/walletSettings'

const read = (values: Record<string, string>) => (key: string) => values[key] ?? null

test('TrueMoney tries VIEW first when both routes exist and respects deliberate per-app choices', () => {
  const both = { TrueMoney: 'both' } as const
  const get = read({ 'alya:android-transfer:v2': 'album' })
  expect(walletMethod('TrueMoney', both, true, true, get)).toBe('view')
  expect(walletMethod('TrueMoney', both, true, false, get)).toBe('auto')
  expect(walletMethod('TrueMoney', both, true, true, get, 'auto')).toBe('auto')
  expect(walletMethod('TrueMoney', both, true, true, get, 'album')).toBe('album')
  for (const capability of ['image', 'viewOnly'] as const) {
    const available = { TrueMoney: capability }
    expect(walletMethod('TrueMoney', available, true, false, get)).toBe('auto')
    expect(trueMoneyBlocked('TrueMoney', 'auto', available)).toBe(false)
    expect(paymentApps(available, 'พร้อมเพย์').selected).toBe('TrueMoney')
  }
})

test('unavailable direct route never selects album or text automatically', () => {
  for (const capability of ['launch', 'text', 'unknown', 'missing', undefined] as const) {
    const available = { TrueMoney: capability }
    const method = walletMethod('TrueMoney', available, true, true, read({}))
    expect(method).toBe('auto')
    expect(trueMoneyBlocked('TrueMoney', method, available)).toBe(true)
    expect(trueMoneyBlocked('TrueMoney', 'album', available)).toBe(false)
    expect(handoffHint('TrueMoney', method, available)).not.toContain('ส่ง QR พร้อมยอด')
  }
  expect(walletMethod('อื่น ๆ', {}, true, true, read({}))).toBe('auto')
  expect(walletMethod('K PLUS', { 'K PLUS': 'launch' }, true, true, read({}))).toBe('album')
})

test('bank settings are independent on repeat scans and ignore invalid stored values', () => {
  const available = { 'Krungthai NEXT': 'both', TrueMoney: 'image' } as const
  const get = read({
    [walletKeys.handoff('Krungthai NEXT', true)]: 'view',
    [walletKeys.handoff('TrueMoney', true)]: 'album',
    [walletKeys.handoff('TrueMoney', false)]: 'shortcut',
    [walletKeys.handoff('K PLUS', true)]: 'text',
  })
  expect(walletMethod('Krungthai NEXT', available, true, true, get)).toBe('view')
  expect(walletMethod('TrueMoney', available, true, true, get)).toBe('album')
  expect(walletMethod('TrueMoney', available, false, false, get)).toBe('shortcut')
  expect(walletMethod('K PLUS', available, true, true, get)).toBe('auto')
  expect(walletMethod('K PLUS', available, true, true, read({'alya:android-transfer:v2':'album'}))).toBe('album')
})

test('scan and manual defaults are separate and a missing wallet can still be used in the ledger', () => {
  const get = read({ [walletKeys.scan]: 'TrueMoney', [walletKeys.last]: 'K PLUS', [walletKeys.manual]: 'เงินสด' })
  expect(scanWallet(get)).toBe('TrueMoney')
  expect(manualWallet(get)).toBe('เงินสด')
  const options = paymentApps({ TrueMoney: 'missing', 'K PLUS': 'image' }, scanWallet(get))
  expect(options.selected).toBe('K PLUS')
  expect(options.choices).not.toContain('TrueMoney')
  const last = read({ [walletKeys.scan]: 'invalid', [walletKeys.last]: 'K PLUS', [walletKeys.manual]: 'TrueMoney' })
  expect(preferredBank(last)).toBe('พร้อมเพย์')
  expect(scanWallet(last)).toBe('K PLUS')
  expect(manualWallet(last)).toBe('TrueMoney')
})
