import { banks, methods, type Bank, type Method } from './payment'
import { acceptsImage, type Capabilities } from './device'
import { read } from './store'

export const walletKeys = {
  last: 'alya:bank',
  scan: 'alya:default-scan',
  manual: 'alya:default-manual',
  handoff: (bank: Bank, native: boolean) => 'alya:wallet-method:' + (native ? 'android:' : 'web:') + bank,
}
export const manualWallets = ['เงินสด', ...banks.filter((b) => b !== 'พร้อมเพย์')] as const

export function preferredBank(get = read): Bank {
  const selected = get(walletKeys.scan)
  return banks.find(b => b !== 'พร้อมเพย์' && b === selected) ?? 'พร้อมเพย์'
}
export function scanWallet(get = read): Bank {
  const preferred = preferredBank(get)
  const last = get(walletKeys.last)
  return preferred === 'พร้อมเพย์' ? banks.find(b => b === last) ?? preferred : preferred
}
export function manualWallet(get = read) {
  const selected = get(walletKeys.manual)
  return manualWallets.find(b => b === selected) ?? 'เงินสด'
}

export function noImageRoute(bank: Bank, available: Capabilities) {
  const capability = available[bank]
  return capability === 'launch' || capability === 'text' ||
    (bank === 'TrueMoney' && !acceptsImage(capability))
}

// Only retain durable routes. Sending raw QR text always needs a fresh opt-in.
export function walletMethod(
  bank: Bank,
  available: Capabilities,
  native: boolean,
  viewSupported: boolean,
  get = read,
  override?: Method,
): Method {
  const saved = override ?? get(walletKeys.handoff(bank, native))
  if (!native) {
    const key = saved ?? get('alya:handoff')
    return key && Object.prototype.hasOwnProperty.call(methods, key) ? key as keyof typeof methods : 'auto'
  }
  if (bank === 'อื่น ๆ' || bank === 'พร้อมเพย์') return 'auto'
  const capability = available[bank]
  // A global album default from a previous build is not consent to publish
  // this QR. Preserve only explicit per-wallet choices for TrueMoney.
  if (bank === 'TrueMoney') {
    if (saved === 'album') return 'album'
    if (capability === 'both' && viewSupported && saved !== 'auto') return 'view'
    return 'auto'
  }
  if (noImageRoute(bank, available)) return 'album'
  // Older builds stored a single album preference and a per-app VIEW flag.
  const legacy = get('alya:android-transfer:v2') === 'album' ? 'album' : get('alya:open-qr:' + bank)
  const choice = saved ?? legacy
  if (choice === 'album') return 'album'
  if (choice === 'view' && capability === 'both' && viewSupported) return 'view'
  return 'auto'
}

export function rememberMethod(bank: Bank, method: Method, native: boolean) {
  if (method !== 'text') localStorage.setItem(walletKeys.handoff(bank, native), method)
}
