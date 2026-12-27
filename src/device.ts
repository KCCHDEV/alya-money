import { banks, paymentDetails, shortcutURL, type Bank, type Method, type Payment } from './payment'
import type { renderQR } from './qrMedia'

type Capability = 'image' | 'viewOnly' | 'both' | 'text' | 'launch' | 'missing' | 'unknown'

declare global {
  interface Window {
    AlyaAndroid?: {
      capability?(bank: Bank): Capability
      openTrueMoneyLink?(url: string): void
      send(bank: Bank, qrImage: string, direct: boolean): void
      viewImage?(bank: Bank, qrImage: string): void
      acceptsText?(bank: Bank): boolean
      sendText?(bank: Bank, payload: string): void
      clearRecipient(): void
      saveFile(contents: string, kind: 'json' | 'png' | 'jpeg'): void
    }
  }
}

type AndroidBridge = NonNullable<Window['AlyaAndroid']>
export const android = typeof window === 'undefined' ? undefined : window.AlyaAndroid

// Only accept issuer-created short links. Never append a QR, amount, return
// address or account, or infer the recipient from a URL.
export function isTrueMoneyLink(raw: string) {
  return /^https:\/\/tmn\.app\.link\/(?:e\/)?[A-Za-z0-9_-]{1,128}$/.test(raw)
}

export function saveImage(evt: { preventDefault: () => void }, url: string, kind: 'png' | 'jpeg') {
  if (!android) return
  evt.preventDefault()
  android.saveFile(url.split(',')[1], kind)
}

export type Capabilities = Partial<Record<Bank, Capability>>
export const acceptsImage = (mode?: Capability) => mode === 'image' || mode === 'viewOnly' || mode === 'both'

export function trueMoneyBlocked(bank: Bank, method: Method, available: Capabilities) {
  if (bank !== 'TrueMoney' || method === 'album' || method === 'text') return false
  return method === 'view'
    ? available.TrueMoney !== 'both' && available.TrueMoney !== 'viewOnly'
    : !acceptsImage(available.TrueMoney)
}
export function canShareText(bank: Bank, bridge: AndroidBridge | undefined = android) {
  if ((bank !== 'Krungthai NEXT' && bank !== 'TrueMoney') || !bridge?.sendText) return false
  try {
    return bridge.acceptsText?.(bank) === true
  } catch {
    return false
  }
}
export function bankCapabilities(bridge: AndroidBridge | undefined = android) {
  const result: Capabilities = {}
  if (bridge?.capability) {
    for (const bank of banks) {
      if (bank === 'พร้อมเพย์' || bank === 'อื่น ๆ') continue
      try {
        result[bank] = bridge.capability(bank)
      } catch {
        result[bank] = 'unknown'
      }
    }
  }
  return result
}

// On a first payment, put the two preferred apps together. Respect the last choice
// if it is still installed. Manual entries can use any wallet, even offline.
export function paymentApps(available: Capabilities, last: Bank) {
  const first: Bank[] = ['Krungthai NEXT', 'TrueMoney']
  const choices = [...first, ...banks.filter((b) => b !== 'พร้อมเพย์' && !first.includes(b))].filter(
    (b) => available[b] !== 'missing',
  )
  const selected = choices.includes(last)
    ? last
    : (choices.find((b) => acceptsImage(available[b])) ?? choices[0])
  return { choices, selected }
}

export function handoffHint(bank: Bank, method: Method, available: Capabilities) {
  if (bank === 'พร้อมเพย์') return 'เลือกแอปที่ใช้จ่าย'
  if (bank === 'อื่น ๆ') return 'ส่ง QR ผ่านเมนูแชร์ของ Android'
  if (available[bank] === 'missing') return 'ไม่พบแอปนี้ เลือกกระเป๋าอื่น'
  if (method === 'text') return 'ส่งรหัส QR ทั้งชุดเป็นข้อความให้ ' + bank + ' แอปอาจไม่เปิดหน้าจ่าย'
  if (method === 'album') return bank === 'TrueMoney'
    ? 'ใน TrueMoney แตะ สแกนจ่าย → รูปภาพ → เลือก QR ล่าสุดในอัลบั้ม ALYA'
    : 'ใน ' + bank + ' แตะสแกนจ่าย แล้วเลือกรูป QR จากอัลบั้ม ALYA'
  if (trueMoneyBlocked(bank, method, available))
    return !available[bank] || available[bank] === 'unknown'
      ? 'ยังตรวจสอบ TrueMoney ไม่ได้ ลองตรวจอีกครั้งในตั้งค่ากระเป๋า'
      : 'TrueMoney ไม่รับรูป QR โดยตรง เลือกวิธีอื่นในตั้งค่ากระเป๋าหรือเปลี่ยนแอป'
  if (method === 'view' || available[bank] === 'viewOnly') return 'เปิดรูป QR พร้อมยอดใน ' + bank + ' โดยตรง แอปอาจไม่เปิดหน้าจ่าย'
  if (acceptsImage(available[bank])) return 'ส่ง QR พร้อมยอดให้ ' + bank + ' ได้ แต่อาจไม่เปิดหน้าจ่าย'
  if (available[bank] === 'text') return 'แอปไม่รับรูปโดยตรง · เลือกวิธีส่งที่ “ตั้งค่ากระเป๋า”'
  if (available[bank] === 'launch')
    return bank === 'Krungthai NEXT' || bank === 'TrueMoney'
      ? bank + ' ไม่รับรูปหรือข้อความจาก ALYA เปิดได้เฉพาะตัวแอป'
      : bank + ' ไม่รับรูปจาก ALYA เปิดได้เฉพาะตัวแอป'
  return 'ลองส่ง QR พร้อมยอดไปที่ ' + bank
}

export const handoffMessages: Record<string, string> = {
  textUnavailable: 'ส่งข้อความ QR ไม่ได้ ยังไม่ได้ส่งรูปหรือเปิดแอปแทน',
  textDispatched: 'ส่งคำขอแชร์ข้อความ QR แล้ว ยังไม่ทราบว่าแอปอ่านเป็นรายการจ่ายได้หรือไม่',
  sent: 'ส่งคำขอเปิด QR แล้ว ยังไม่ทราบว่าแอปเปิดไฟล์หรือไม่',
  accessed: 'แอปที่เลือกเปิดไฟล์ QR แล้ว ตรวจชื่อผู้รับ ยอด และผลการโอนในแอปนั้น',
  unconfirmed: 'ยังยืนยันไม่ได้ว่าแอปเปิดไฟล์ QR โปรดตรวจประวัติการโอนก่อนลองอีกครั้ง',
  chooser: 'เลือกแอปธนาคารที่รับรูป QR ได้ แล้วตรวจชื่อผู้รับและยอดก่อนโอน',
  album: 'เก็บ QR พร้อมยอดในอัลบั้ม ALYA แล้ว หากจ่ายแล้วให้แนบสลิปด้านล่าง',
  unavailable: 'ยังไม่ได้ส่ง QR กลับมาที่รายการนี้แล้วลองอีกครั้ง',
  missing: 'เปิดแอปนี้ไม่ได้ ตรวจสอบว่าได้ติดตั้งแล้วหรือเลือกแอปอื่นด้านล่าง',
  failed: 'เตรียมรูป QR ไม่สำเร็จ ตรวจสอบพื้นที่ว่างแล้วลองอีกครั้ง',
}

export function launch(
  p: Payment,
  method: Method,
  qr: ReturnType<typeof renderQR> | undefined,
  report: (message: string) => void,
  bridge: AndroidBridge | undefined = android,
) {
  if (method === 'text') {
    if (!bridge?.sendText || !canShareText(p.bank, bridge) || !paymentDetails.safeParse(p).success) {
      report(handoffMessages.textUnavailable)
      return
    }
    try {
      report('')
      bridge.sendText(p.bank, p.payload)
    } catch {
      report(handoffMessages.textUnavailable)
    }
    return
  }
  if (bridge && p.bank === 'TrueMoney' && method !== 'album') {
    // An app can be updated or disabled while a payment is pending. Never
    // substitute a launcher, album write or text message for a direct request.
    try {
      if (trueMoneyBlocked(p.bank, method, { TrueMoney: bridge.capability?.(p.bank) }) ||
          !paymentDetails.safeParse(p).success) {
        report(handoffMessages.unavailable)
        return
      }
    } catch {
      report(handoffMessages.unavailable)
      return
    }
  }
  if (!qr) {
    report(handoffMessages.unavailable)
    return
  }
  try {
    sendRecipient(p, method, qr, report, bridge)
  } catch {
    report('เรียกแอปไม่ได้ รายการยังอยู่ที่นี่ บันทึกรูปผู้รับแล้วเลือกจากเมนูสแกนจ่ายของธนาคาร')
  }
}
function sendRecipient(
  p: Payment,
  method: Method,
  qr: ReturnType<typeof renderQR>,
  report: (message: string) => void,
  bridge?: AndroidBridge,
) {
  report('')
  const { file, url } = qr
  if (method === 'view') {
    if (!bridge?.viewImage || p.bank === 'พร้อมเพย์' || p.bank === 'อื่น ๆ') {
      report(handoffMessages.unavailable)
      return
    }
    bridge.viewImage(p.bank, url)
    return
  }
  if (bridge) {
    bridge.send(p.bank === 'พร้อมเพย์' ? 'อื่น ๆ' : p.bank, url, method !== 'album')
    return
  }
  const shortcut = shortcutURL(method, p)
  if (shortcut) {
    window.location.assign(shortcut)
    return
  }
  if (method === 'album') {
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    report('เปิดแอปธนาคารของคุณ แล้วเลือกรูป QR ผู้รับจากเมนูสแกนจ่าย')
    return
  }
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).catch(() => {
      report('ยังไม่ได้ส่งรูป เลือกส่งอีกครั้ง หรือเก็บรูปเพื่อเปิดจากเมนูสแกนในแอปธนาคาร')
    })
  } else
    report(
      'อุปกรณ์นี้ส่งรูปเข้าแอปโดยตรงไม่ได้ ให้บันทึกรูปผู้รับ แล้วเปิดเมนูสแกนจ่ายในแอปธนาคารและเลือกรูปนี้',
    )
}
