// Thai QR Payment, merchant-presented PromptPay (BOT tags 29 and 30).
// Parse the payment data locally. A QR is never a URL or a bank deep link.
export type Payee = {
  type: 'phone' | 'tax' | 'wallet' | 'bill'
  number: string
  amount?: number
}
const invalid = 'QR นี้ไม่ใช่พร้อมเพย์ที่รองรับ กรุณาใช้ QR รับเงินของผู้รับ'
export function bahtToSatang(text: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return 0
  const [integer, fraction = ''] = text.split('.')
  return Number(integer) * 100 + Number(fraction.padEnd(2, '0'))
}

// CRC-16/CCITT-FALSE, including the tag and length of the last field.
export function checksum(text: string) {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff
  }
  return crc.toString(16).padStart(4, '0').toUpperCase()
}
const field = (key: string, value: string) => key + String(Array.from(value).length).padStart(2, '0') + value
function fields(text: string) {
  const tags = new Map<string, string>()
  const chars = Array.from(text)
  for (let i = 0; i < chars.length; ) {
    const header = chars.slice(i, i + 4).join('')
    const key = header.slice(0, 2),
      length = Number(header.slice(2))
    if (!/^\d{4}$/.test(header) || !length || tags.has(key) || i + 4 + length > chars.length)
      throw new Error(invalid)
    tags.set(key, chars.slice(i + 4, i + 4 + length).join(''))
    i += length + 4
  }
  return tags
}
export function parsePromptPay(text: string): Payee {
  if (text.length > 1024 || !text.startsWith('000201') || !/6304[0-9A-Fa-f]{4}$/.test(text))
    throw new Error(invalid)
  if (checksum(text.slice(0, -4)) !== text.slice(-4).toUpperCase())
    throw new Error('ข้อมูล QR ไม่ครบหรือตรวจสอบรหัสไม่ผ่าน ลองสแกนอีกครั้ง')
  const tags = fields(text)
  if (
    tags.get('58') !== 'TH' ||
    tags.get('53') !== '764' ||
    !tags.has('63') ||
    !['11', '12'].includes(tags.get('01') ?? '11')
  )
    throw new Error(invalid)
  if (['55', '56', '57'].some((k) => tags.has(k)))
    throw new Error('QR นี้มีเงื่อนไขค่าธรรมเนียมหรือทิป กรุณาตรวจสอบในแอปธนาคาร')
  const identifiers = [...tags.keys()].filter((k) => Number(k) >= 2 && Number(k) <= 51)
  if (identifiers.length !== 1 || !['29', '30'].includes(identifiers[0])) throw new Error(invalid)
  const nested = fields(tags.get(identifiers[0])!)
  const amount = tags.has('54') ? bahtToSatang(tags.get('54')!) : undefined
  if (amount === 0 || (tags.get('01') === '12' && !amount))
    throw new Error('ยอดเงินใน QR ไม่ถูกต้องหรือไม่ระบุยอดสำหรับ QR แบบใช้ครั้งเดียว')
  if (tags.has('30')) {
    const number = nested.get('01') ?? ''
    if (nested.get('00') !== 'A000000677010112' || !/^\d{15}$/.test(number) || !nested.get('02'))
      throw new Error(invalid)
    if (!amount) throw new Error('QR บิลแบบไม่มียอดเงินต้องเปิดจ่ายในแอปธนาคารโดยตรง')
    return { type: 'bill', number, amount }
  }
  if (nested.get('00') !== 'A000000677010111' || nested.size !== 2) throw new Error(invalid)
  const phone = nested.get('01') ?? '',
    tax = nested.get('02') ?? '',
    wallet = nested.get('03') ?? ''
  if (/^0066\d{9}$/.test(phone)) return { type: 'phone', number: '0' + phone.slice(4), amount }
  if (/^\d{13}$/.test(tax)) return { type: 'tax', number: tax, amount }
  if (/^\d{15}$/.test(wallet)) return { type: 'wallet', number: wallet, amount }
  throw new Error(invalid)
}
function finish(raw: string) {
  return raw + '6304' + checksum(raw + '6304')
}
export function paymentQR(source: string, satang: number) {
  if (!Number.isSafeInteger(satang) || satang < 1 || satang > 99999999999)
    throw new Error('กรุณาตรวจสอบจำนวนเงิน')
  const parsed = parsePromptPay(source)
  if (parsed.amount !== undefined) {
    if (parsed.amount !== satang) throw new Error('ยอดไม่ตรงกับ QR ของผู้รับ')
    return source
  }
  // Only add the amount to a static transfer QR. Do not rewrite bills, fixed amounts or references.
  const tags = fields(source)
  tags.delete('63')
  const body = [...tags]
    .map(([key, value]) => field(key, value) + (key === '53' ? field('54', (satang / 100).toFixed(2)) : ''))
    .join('')
  return finish(body)
}

export function payeeLabel(payee: Payee) {
  const label = { phone: 'มือถือ', tax: 'เลขประจำตัว', wallet: 'e-Wallet', bill: 'รหัสผู้รับบิล' }[payee.type]
  return label + ' •••• ' + payee.number.slice(-4)
}
